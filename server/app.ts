import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { isIPv6 } from 'node:net'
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
  address: string
  game: Game | null
  /** Set once the phone has joined. */
  player: string | null
  host: boolean
  /** Its page is on screen. A player can have several. */
  visible: boolean
  misses: number
  alive: boolean
}

const ajv = new Ajv()
const validMessage = ajv.compile<ClientMessage>(clientMessage)
const validSettings = ajv.compile<Settings>(gameSettings)

const same = (a: string, b: string) => {
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(digest(a), digest(b))
}

/** Each proxy adds the address it sees at the end: what comes before is the word of the visitor. */
const addressOf = ({ headers, socket }: IncomingMessage, proxies: number) => {
  const given = String(headers['x-forwarded-for'] ?? '').split(',')
  const address = (proxies > 0 && given.at(-proxies)?.trim()) || socket.remoteAddress || ''
  if (!isIPv6(address) || address.startsWith('::ffff:')) return address
  // One subscriber has at least a whole /64: the first four groups, "::" written out.
  const [head = '', tail] = address.split('::')
  const first = head.split(':')
  const last = tail === undefined ? [] : tail.split(':')
  const zeros = Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0')
  const groups = [...first, ...zeros, ...last].slice(0, 4)
  return groups.map((group) => parseInt(group || '0', 16).toString(16)).join(':')
}

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

export interface App {
  http: FastifyInstance
  close(): Promise<void>
}

export async function createApp(config: Config, library: Library, store: Store): Promise<App> {
  const { limits } = config.rules
  const games = new Map<string, Game>()
  /** The connections of each game, then all of them. */
  const clients = new Map<string, Set<Client>>()
  const connected = new Set<Client>()
  /** The address that created each game, in memory only. */
  const creators = new Map<string, string>()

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
      creators.delete(code)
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
      flagged: (key, reason, row) => store.flag(key, reason, row),
      claimed: (key, text) => store.claim(key, text),
      asked: (key, answered, right) => store.asked(key, answered, right),
    })
    games.set(code, game)
    return game
  }

  const forget = (code: string) => {
    games.get(code)?.dispose()
    games.delete(code)
    creators.delete(code)
    for (const client of clients.get(code) ?? []) client.socket.close()
    clients.delete(code)
  }

  /** Anyone can create a game: those nobody is connected to give up their place. */
  const makeRoom = (among: Game[], places: number) => {
    if (among.length < places) return true
    const left = among
      .map(({ state }) => state)
      // The main screen of a new game takes a moment to connect.
      .filter(({ code, createdAt }) => !clients.get(code)?.size && createdAt < Date.now() - minute)
      .sort((a, b) => a.createdAt - b.createdAt)
    const replaced =
      left.find(({ players }) => players.length === 0) ??
      left.find(({ createdAt }) => createdAt < Date.now() - day)
    if (!replaced) return false
    forget(replaced.code)
    store.delete(replaced.code)
    return true
  }

  /** When each address created its games of the last hour. */
  const created = new Map<string, number[]>()
  const lately = (address: string) => {
    const hourAgo = Date.now() - hour
    for (const [key, times] of created) if (times.at(-1)! < hourAgo) created.delete(key)
    return (created.get(address) ?? []).filter((at) => at > hourAgo)
  }

  store.purge(config.keepDays)
  const purge = setInterval(() => {
    store.purge(config.keepDays)
    for (const code of games.keys()) if (!store.has(code)) forget(code)
  }, day)
  purge.unref()
  for (const state of store.load()) {
    if (state.phase === 'closed') continue
    try {
      if (!state.adminKey) throw new Error('saved by an older version, nobody could be its admin')
      const game = open(state)
      game.restore()
      // Reads the whole game: what is damaged shows here, not in front of the players.
      game.views().host()
    } catch (error) {
      // One damaged game must not keep the others from coming back.
      console.error(`Game ${state.code} left out: ${(error as Error).message}`)
      games.get(state.code)?.dispose()
      games.delete(state.code)
    }
  }

  // --- Pages and creation of a game -------------------------------------------------------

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

  /** What the setup screen needs: never the questions themselves. */
  http.get('/api/setup', () => ({
    packs: library.packs.map((pack) => ({
      name: pack.name,
      title: pack.title,
      author: pack.author,
      licence: pack.licence,
      attribution: pack.attribution,
      extracted: pack.extracted,
      counts: Object.entries(pack.questions).flatMap(([lang, list]) => {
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
  }))

  /** Whoever creates a game gets its key, and is its admin. */
  http.post('/api/games', async (request, reply) => {
    const settings = request.body
    if (!validSettings(settings)) return reply.code(400).send({ error: 'bad-settings' })
    const address = addressOf(request.raw, config.proxies)
    const times = lately(address)
    const own = [...games.values()].filter(({ state }) => creators.get(state.code) === address)
    if (times.length >= limits.gamesPerHour || !makeRoom(own, limits.gamesPerAddress)) {
      return reply.code(429).send({ error: 'slow-down' })
    }
    if (!makeRoom([...games.values()], limits.games)) {
      return reply.code(503).send({ error: 'too-many-games' })
    }
    created.set(address, [...times, Date.now()])
    let code = makeCode()
    while (games.has(code) || store.has(code)) code = makeCode()
    const { state } = open(Game.create(code, settings))
    store.save(state)
    creators.set(code, address)
    return { code, key: state.adminKey }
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
    const address = addressOf(request, config.proxies)
    const neighbours = [...connected].filter((client) => client.address === address).length
    if (connected.size >= limits.connections || neighbours >= limits.connectionsPerAddress) {
      // It can be gone already, or never close its side: neither may cost anything to the others.
      socket.on('error', () => {})
      const refusal = 'HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n'
      return socket.end(refusal, () => socket.destroy())
    }
    sockets.handleUpgrade(request, socket, head, (ws) => connect(ws, address))
  })

  const connect = (socket: WebSocket, address: string) => {
    const client: Client = {
      socket,
      address,
      game: null,
      player: null,
      host: false,
      visible: true,
      misses: 0,
      alive: true,
    }
    connected.add(client)
    const silent = setTimeout(() => client.game ?? socket.terminate(), limits.hello * 1000)
    socket.on('pong', () => (client.alive = true))
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(silent)
      connected.delete(client)
      leave(client)
    })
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
    const { game, player } = client
    if (!player) return
    const others = pagesOf(game, player)
    if (others.length === 0) game.gone(player)
    else if (!others.some(({ visible }) => visible)) game.seen(player, false)
  }

  const pagesOf = (game: Game, player: string) =>
    [...(clients.get(game.state.code) ?? [])].filter((client) => client.player === player)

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
      if (message.role === 'host' && !same(message.key, game.state.adminKey)) {
        return missed(client, 'not-admin')
      }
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
      return send(client, {
        type: 'welcome',
        code,
        started: phase !== 'lobby',
        options: game.options(),
      })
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
        client.visible = message.visible
        return game.seen(player, pagesOf(game, player).some(({ visible }) => visible))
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
      case 'flag':
        return game.flag(player, message.reason)
      case 'action': {
        const problem = game.buy(player, message)
        if (problem) fail(client, problem)
        return
      }
      case 'lifeline': {
        const problem = game.useLifeline(player, message.question, message)
        if (problem) fail(client, problem)
        return
      }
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
    for (const client of connected) {
      if (!client.alive) client.socket.terminate()
      else {
        client.alive = false
        client.socket.ping()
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

