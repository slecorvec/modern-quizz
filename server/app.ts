import { createHmac, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import { Ajv } from 'ajv'
import fastify, { type FastifyInstance } from 'fastify'
import { WebSocketServer, type WebSocket } from 'ws'
import type { ClientMessage, ErrorCode, ServerMessage } from '../shared/messages.ts'
import type { Settings } from '../shared/types.ts'
import type { Config } from './config.ts'
import { Game } from './game.ts'
import type { Library } from './library.ts'
import { clientMessage, gameSettings } from './protocol.ts'
import { makeCode } from './random.ts'
import type { Store } from './store.ts'

interface Client {
  socket: WebSocket
  game: Game | null
  /** Set once the phone has joined. */
  player: string | null
  host: boolean
  misses: number
  alive: boolean
}

const ajv = new Ajv()
const validMessage = ajv.compile<ClientMessage>(clientMessage)
const validSettings = ajv.compile<Settings>(gameSettings)

export interface App {
  http: FastifyInstance
  close(): Promise<void>
}

export async function createApp(config: Config, library: Library, store: Store): Promise<App> {
  const token = createHmac('sha256', config.adminSecret).update('admin').digest('base64url')
  const games = new Map<string, Game>()
  const clients = new Map<string, Set<Client>>()

  // --- Games -----------------------------------------------------------------------------

  const send = (client: Client, message: ServerMessage) => {
    if (client.socket.readyState === client.socket.OPEN) {
      client.socket.send(JSON.stringify(message))
    }
  }

  /** Several changes in the same instant are sent once. */
  const pending = new Map<string, 'all' | 'hosts'>()
  const publish = (code: string, to: 'all' | 'hosts') => {
    if (!pending.has(code)) queueMicrotask(() => flush(code))
    if (to === 'all' || !pending.has(code)) pending.set(code, to)
  }
  const flush = (code: string) => {
    const to = pending.get(code)
    pending.delete(code)
    const game = games.get(code)
    if (!game) return
    const views = game.views()
    for (const client of clients.get(code) ?? []) {
      if (client.host) send(client, { type: 'view', view: views.host() })
      else if (client.player && to === 'all') {
        const view = views.player(client.player)
        if (view) send(client, { type: 'view', view })
        else {
          client.player = null
          send(client, { type: 'error', code: 'removed' })
        }
      }
    }
    if (game.state.phase === 'closed') {
      game.dispose()
      games.delete(code)
      clients.delete(code)
    }
  }

  const open = (state: ConstructorParameters<typeof Game>[0]) => {
    const { code } = state
    const game = new Game(state, library, config.rules, {
      changed: () => publish(code, 'all'),
      progressed: () => publish(code, 'hosts'),
      prepare: (question) => {
        for (const client of clients.get(code) ?? []) {
          if (client.player) send(client, { type: 'prepare', question })
        }
      },
      save: () => store.save(state),
      flagged: (key, reason, again) => store.flag(key, reason as never, again),
      accepted: (key, text) => store.accept(key, text),
      asked: (key, answered, right) => store.asked(key, answered, right),
    })
    games.set(code, game)
    return game
  }

  store.purge(config.keepDays)
  const purge = setInterval(() => {
    store.purge(config.keepDays)
    for (const [code, game] of games) {
      if (store.has(code)) continue
      game.dispose()
      games.delete(code)
      for (const client of clients.get(code) ?? []) client.socket.close()
      clients.delete(code)
    }
  }, 86_400_000)
  purge.unref()
  for (const state of store.load()) {
    if (state.phase === 'closed') continue
    try {
      open(state).restore()
    } catch (error) {
      // One damaged game must not keep the others from coming back.
      console.error(`Game ${state.code} left out: ${(error as Error).message}`)
      games.get(state.code)?.dispose()
      games.delete(state.code)
    }
  }

  // --- Admin access ----------------------------------------------------------------------

  const same = (a: string, b: string) => {
    const digest = (text: string) => createHmac('sha256', token).update(text).digest()
    return timingSafeEqual(digest(a), digest(b))
  }
  const isAdmin = (given: string | undefined) => given !== undefined && same(given, token)
  /** One wrong secret per second and per address: enough for people, not for a script. */
  const loginBlocked = new Map<string, number>()

  const http = fastify({ bodyLimit: 16 * 1024, forceCloseConnections: true })

  http.addHook('onSend', async (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff')
    reply.header('referrer-policy', 'no-referrer')
    reply.header(
      'content-security-policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
        "connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'",
    )
  })

  http.get('/healthz', () => ({ ok: true }))

  /** What every screen needs to speak: labels and values, no question. */
  http.get('/api/public', () => ({
    publicUrl: config.publicUrl,
    themes: library.themes,
    rules: config.rules,
  }))

  http.post<{ Body: { secret?: unknown } }>('/api/login', async (request, reply) => {
    // The last address is the one added by the reverse proxy, the only one to believe.
    const proxied = String(request.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim()
    const address = proxied || request.ip
    if (Date.now() < (loginBlocked.get(address) ?? 0)) return reply.code(429).send({ error: 'slow-down' })
    const secret = request.body?.secret
    if (typeof secret !== 'string' || !same(secret, config.adminSecret)) {
      if (loginBlocked.size > 1000) loginBlocked.clear()
      loginBlocked.set(address, Date.now() + 1000)
      return reply.code(401).send({ error: 'bad-secret' })
    }
    return { token }
  })

  await http.register(async (admin) => {
    admin.addHook('onRequest', async (request, reply) => {
      const given = request.headers.authorization?.replace(/^Bearer /, '')
      if (!isAdmin(given)) return reply.code(401).send({ error: 'bad-token' })
      return
    })

    /** What the setup screen needs: never the questions themselves. */
    admin.get('/api/setup', () => ({
      packs: library.packs.map(({ name, title, author, licence, attribution, questions }) => ({
        name,
        title,
        author,
        licence,
        attribution,
        counts: Object.entries(questions).flatMap(([lang, list]) => {
          const counts = new Map<string, number>()
          for (const { type, theme, difficulty } of list) {
            const key = `${type}|${theme}|${difficulty}`
            counts.set(key, (counts.get(key) ?? 0) + 1)
          }
          return [...counts].map(([key, count]) => {
            const [type, theme, difficulty] = key.split('|')
            return { lang, type, theme, difficulty: Number(difficulty), count }
          })
        }),
      })),
      games: [...games.values()].map(({ state }) => ({
        code: state.code,
        phase: state.phase,
        players: state.players.length,
        createdAt: state.createdAt,
      })),
    }))

    admin.post('/api/games', async (request, reply) => {
      const settings = request.body
      if (!validSettings(settings)) return reply.code(400).send({ error: 'bad-settings' })
      if (games.size >= 50) return reply.code(409).send({ error: 'too-many-games' })
      let code = makeCode()
      while (games.has(code) || store.has(code)) code = makeCode()
      const game = open(Game.create(code, settings))
      store.save(game.state)
      return { code }
    })

    admin.get('/api/review', async (_request, reply) => {
      reply.header('content-disposition', 'attachment; filename="review.json"')
      return store.review()
    })
  })

  if (existsSync(config.webFolder)) {
    await http.register(fastifyStatic, {
      root: config.webFolder,
      setHeaders: (reply, path) => {
        const hashed = path.startsWith(join(config.webFolder, 'assets'))
        reply.header('cache-control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache')
      },
    })
    // Every address is a screen of the same page.
    http.setNotFoundHandler((request, reply) => {
      if (request.method !== 'GET' || request.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'not-found' })
      }
      return reply.sendFile('index.html')
    })
  }

  // --- Live connections ------------------------------------------------------------------

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 })
  http.server.on('upgrade', (request, socket, head) => {
    if (request.url?.split('?')[0] !== '/ws') return socket.destroy()
    sockets.handleUpgrade(request, socket, head, (ws) => connect(ws))
  })

  const connect = (socket: WebSocket) => {
    const client: Client = {
      socket,
      game: null,
      player: null,
      host: false,
      misses: 0,
      alive: true,
    }
    socket.on('pong', () => (client.alive = true))
    socket.on('error', () => socket.terminate())
    socket.on('close', () => leave(client))
    socket.on('message', (data) => {
      let message: unknown
      try {
        message = JSON.parse(String(data))
      } catch {
        return socket.close(1003)
      }
      if (!validMessage(message)) return socket.close(1003)
      receive(client, message)
    })
  }

  const leave = (client: Client) => {
    if (!client.game) return
    clients.get(client.game.state.code)?.delete(client)
    if (client.player && !isConnected(client.game, client.player)) client.game.gone(client.player)
  }

  const isConnected = (game: Game, player: string) =>
    [...(clients.get(game.state.code) ?? [])].some((client) => client.player === player)

  const fail = (client: Client, code: ErrorCode) => send(client, { type: 'error', code })

  /** Codes and keys cannot be guessed one after the other on a connection. */
  const missed = (client: Client, code: ErrorCode) => {
    fail(client, code)
    if (++client.misses >= 10) client.socket.close(1008)
  }

  const enter = (client: Client, player: string) => {
    const game = client.game!
    client.player = player
    game.seen(player, true)
    const view = game.views().player(player)
    if (view) send(client, { type: 'view', view })
    const next = game.questionView()
    if (next) send(client, { type: 'prepare', question: next })
    publish(game.state.code, 'hosts')
  }

  const receive = (client: Client, message: ClientMessage) => {
    if (message.type === 'ping') {
      if (client.player) client.game?.seen(client.player)
      return send(client, { type: 'pong', at: message.at, now: Date.now() })
    }
    if (message.type === 'hello') {
      if (client.game) return
      const game = games.get(message.code.toUpperCase())
      if (!game) return missed(client, 'no-game')
      if (message.role === 'host' && !isAdmin(message.token)) return missed(client, 'bad-token')
      client.game = game
      const { code, phase } = game.state
      if (!clients.has(code)) clients.set(code, new Set())
      clients.get(code)!.add(client)
      if (message.role === 'host') {
        client.host = true
        return send(client, { type: 'view', view: game.views().host() })
      }
      const player = message.key ? game.byKey(message.key) : undefined
      if (player) return enter(client, player.id)
      if (message.key) fail(client, 'bad-key')
      return send(client, { type: 'welcome', code, started: phase !== 'lobby' })
    }

    const { game, player } = client
    if (!game) return
    if (message.type === 'admin') {
      if (!client.host) return
      const problem = game.admin(message.action)
      if (problem) fail(client, problem)
      return
    }
    if (message.type === 'join') {
      if (player || client.host) return
      const joined = game.join(message.nick)
      if (typeof joined === 'string') return fail(client, joined)
      send(client, { type: 'joined', key: joined.key })
      return enter(client, joined.id)
    }
    if (message.type === 'recover') {
      if (player || client.host) return
      const found = game.byRecovery(message.recovery)
      if (!found) return missed(client, 'bad-recovery')
      send(client, { type: 'joined', key: found.key })
      return enter(client, found.id)
    }
    if (!player) return
    switch (message.type) {
      case 'visible':
        return game.seen(player, message.visible)
      case 'ready':
        return game.markReady(player, message.question)
      case 'theme':
        return game.chooseTheme(player, message.theme)
      case 'team': {
        const problem =
          message.do === 'create'
            ? game.createTeam(player, message.name)
            : game.moveTo(player, message.do === 'join' ? message.team : null)
        if (problem) fail(client, problem)
        return
      }
      case 'claim':
        return game.claim(player)
      case 'answer': {
        game.seen(player)
        game.answer(player, message.question, message.answer, message.seconds)
        const view = game.views().player(player)
        if (view) send(client, { type: 'view', view })
        return
      }
    }
  }

  /** A connection cut without a word (dead battery, tunnel) is closed after two silences. */
  const sweep = setInterval(() => {
    for (const set of clients.values()) {
      for (const client of set) {
        if (!client.alive) client.socket.terminate()
        else {
          client.alive = false
          client.socket.ping()
        }
      }
    }
  }, 10_000)
  sweep.unref()

  return {
    http,
    async close() {
      clearInterval(sweep)
      clearInterval(purge)
      for (const game of games.values()) game.dispose()
      for (const socket of sockets.clients) socket.terminate()
      sockets.close()
      await http.close()
      store.close()
    },
  }
}

