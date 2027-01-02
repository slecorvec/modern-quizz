import { createHash, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http'
import { isIPv6 } from 'node:net'
import { extname, join } from 'node:path'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import { Ajv } from 'ajv'
import fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import { WebSocketServer, type WebSocket } from 'ws'
import { mediumOf } from '../shared/media.ts'
import type { ClientMessage, ErrorCode, ServerMessage } from '../shared/messages.ts'
import { pictureHosts, posterHost } from '../shared/pictures.ts'
import { filmed, type Question, type Settings } from '../shared/types.ts'
import { Ballots, type Seat } from './ballots.ts'
import type { Config } from './config.ts'
import { drawingOf } from './flags.ts'
import { Game } from './game.ts'
import { groupOf as nameOfGroup } from './groups.ts'
import { Journal } from './journal.ts'
import type { Library } from './library.ts'
import { clientMessage, gameSettings, trackNames } from './protocol.ts'
import { makeCode } from './random.ts'
import type { Store } from './store.ts'
import { StarPictures, starsOf } from './star.ts'
import { Posters } from './tmdb.ts'

interface Client {
  socket: WebSocket
  address: string
  game: Game | null
  /** In the votes of a tier list, instead of a game. */
  seat: Seat | null
  /** Set once the phone has joined. */
  player: string | null
  host: boolean
  /** Its page is on screen. A player can have several. */
  visible: boolean
  misses: number
  /** What it has said for the journal only. */
  notices: number
  alive: boolean
}

const ajv = new Ajv()
const validMessage = ajv.compile<ClientMessage>(clientMessage)
const validSettings = ajv.compile<Settings>(gameSettings)
const validTracks = ajv.compile<{ paths: string[] }>(trackNames)

/** Those that a browser may play: docs/pack-format.md. */
const soundTypes: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
}
const videoTypes: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
}
const pictureTypes: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}
/** The page that asks Deezer where an excerpt is. It runs apart: it sees nothing of the game. */
const deezerScript = `
  onmessage = ({ data }) => {
    const script = document.createElement('script')
    const answer = (url) => parent.postMessage({ track: data, url }, '*')
    // One name per track: a late answer is not taken for that of the next one.
    const name = 'found' + Number(data)
    window[name] = (track) => answer(typeof track?.preview === 'string' ? track.preview : '')
    script.onerror = () => answer('')
    script.src = 'https://api.deezer.com/track/' + Number(data) + '?output=jsonp&callback=' + name
    document.head.append(script)
  }
  parent.postMessage({ ready: true }, '*')
`
const deezerHash = createHash('sha256').update(deezerScript).digest('base64')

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

/** The main screen of a game, as web/src/App.svelte finds it. */
const mainScreen = /^\/host\/[a-z]{4}\/*(?:\?|$)/i
/** Videos need the script of YouTube, a frame, and to say which site shows them. */
const youtube = 'https://www.youtube.com'

/** From one connection: a long evening has some two hundred questions. */
const mostNotices = 1000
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
  const journal = new Journal(config.dataFolder, config.logLevel)

  // --- Games -----------------------------------------------------------------------------

  const send = (client: Client, message: ServerMessage) => {
    if (client.socket.readyState === client.socket.OPEN) {
      client.socket.send(JSON.stringify(message))
    }
  }

  const ballots = new Ballots<Client>(
    config.rules,
    (client, ballot) => send(client, { type: 'ballot', ballot }),
    ({ socket }) => socket.close(),
  )

  /** Several changes in the same instant are sent once. */
  const pending = new Map<string, 'all' | Set<string>>()
  /** `to`: everybody, or the main screens and these players only. */
  const publish = (code: string, to: 'all' | string[]) => {
    const known = pending.get(code)
    if (!known) queueMicrotask(() => flush(code))
    if (to === 'all' || known === 'all') pending.set(code, 'all')
    else pending.set(code, new Set([...(known ?? []), ...to]))
  }
  const flush = (code: string) => {
    const to = pending.get(code)!
    pending.delete(code)
    const game = games.get(code)
    if (!game) return
    const views = game.views()
    for (const client of clients.get(code) ?? []) {
      if (client.host) send(client, { type: 'view', view: views.host() })
      else if (client.player && (to === 'all' || to.has(client.player))) {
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
      progressed: (players) => publish(code, players),
      told: (players) => {
        const views = game.views()
        for (const client of clients.get(code) ?? []) {
          const view = client.player && players.includes(client.player) && views.player(client.player)
          if (view) send(client, { type: 'view', view })
        }
      },
      prepare: (question) => {
        for (const client of clients.get(code) ?? []) {
          if (client.player) send(client, { type: 'prepare', question })
        }
      },
      save: () => store.save(state),
      flagged: (key, reason, row, answer) => store.flag(key, reason, row, answer),
      asked: (key, answered, right) => store.asked(key, answered, right),
      log: journal.open(state),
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
    games.get(replaced.code)!.log('deleted')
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
  journal.purge(config.keepDays)
  const purge = setInterval(() => {
    store.purge(config.keepDays)
    journal.purge(config.keepDays)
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
  await http.register(rateLimit, { global: false })

  const posters = config.tmdbKey ? new Posters(config.tmdbKey, config.tmdbService) : null
  const stars = new StarPictures()
  const pictures = [...pictureHosts, ...(posters ? [posterHost] : [])]
    .map((host) => `https://${host}`)
    .join(' ')
  http.addHook('onSend', async (request, reply) => {
    // The page of Deezer has its own.
    if (reply.hasHeader('content-security-policy')) return
    const videos = mainScreen.test(request.url)
    reply.header('x-content-type-options', 'nosniff')
    reply.header('referrer-policy', videos ? 'strict-origin-when-cross-origin' : 'no-referrer')
    reply.header(
      'content-security-policy',
      `default-src 'self'; ${videos ? `script-src 'self' ${youtube}; frame-src 'self' ${youtube}; ` : ''}` +
        `style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${pictures}; ` +
        "connect-src 'self' ws: wss:; media-src 'self' blob: https://*.dzcdn.net; frame-ancestors 'none'; base-uri 'none'",
    )
  })

  /** The tier list was called a debate. */
  http.get('/debate', (_request, reply) => reply.redirect('/tier-list', 301))

  http.get('/healthz', () => ({ ok: true }))

  /** What every screen needs to speak: labels and values, no question. */
  http.get('/api/public', () => ({
    publicUrl: config.publicUrl,
    themes: library.themes,
    rules: config.rules,
    // TMDB asks for a sentence on the page.
    posters: posters !== null || library.packs.some((pack) => pack.posters),
  }))

  /** What the setup screen needs: never the questions themselves. */
  http.get('/api/setup', () => {
    // The groups of `pair`, by number: a round plays a single one, whatever the packs it comes from.
    const groups = new Map<string, number>()
    const groupOf = (question: Question) => {
      if (question.type !== 'pair') return ''
      const name = nameOfGroup(question)
      if (!groups.has(name)) groups.set(name, groups.size)
      return groups.get(name)!
    }
    const packs = library.packs.map((pack) => ({
      name: pack.name,
      title: pack.title,
      author: pack.author,
      licence: pack.licence,
      attribution: pack.attribution,
      extracted: pack.extracted,
      // The languages in which it has a picture for the mystery star.
      stars: Object.keys(pack.questions).filter((lang) => starsOf(pack, lang).length > 0),
      // The types of question for which the main screen contacts YouTube.
      youtube: [
        ...new Set(
          Object.values(pack.questions)
            .flat()
            .flatMap((one) => (filmed(one) && one.media === undefined ? one.type : [])),
        ),
      ],
      counts: Object.entries(pack.questions).flatMap(([lang, list]) => {
        const counts = new Map<string, number>()
        for (const question of list) {
          const { type, theme, difficulty } = question
          const sub = library.subOf(lang, question) ?? ''
          const key = `${type}|${theme}|${difficulty}|${sub}|${groupOf(question)}|${mediumOf(question) ?? ''}`
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        return [...counts].map(([key, count]) => {
          const [type, theme, difficulty, sub, group, medium] = key.split('|')
          return {
            ...{ lang, type, theme, ...(sub && { sub }), difficulty: Number(difficulty), count },
            ...(group && { group: Number(group) }),
            ...(medium && { medium }),
          }
        })
      }),
    }))
    return { packs, folders: config.folders }
  })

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
    journal.purge(config.keepDays)
    const game = open(Game.create(code, settings))
    game.log('created', { settings })
    const { state } = game
    store.save(state)
    creators.set(code, address)
    return { code, key: state.adminKey }
  })

  /** The game of a request that has its key: only its main screen does. */
  const owned = ({ params, headers }: { params: unknown; headers: IncomingHttpHeaders }) => {
    const game = games.get((params as { code: string }).code)
    return game && same(String(headers['x-quiz-key'] ?? ''), game.state.adminKey) ? game : null
  }

  /** Blind test: what the folder of the admin holds. The files stay where they are. */
  http.post('/api/games/:code/tracks', { bodyLimit: 512 * 1024 }, async (request, reply) => {
    const game = owned(request)
    if (!game) return reply.code(403).send({ error: 'not-admin' })
    if (!validTracks(request.body)) return reply.code(400).send({ error: 'bad-tracks' })
    const found = game.setTracks(request.body.paths)
    return found ?? reply.code(409).send({ error: 'too-late' })
  })

  /** Blind test and clips: the file of the question to come, for the main screen only. */
  const filesPerMinute = {
    max: limits.filesPerMinute,
    timeWindow: minute,
    keyGenerator: ({ raw }: FastifyRequest) => addressOf(raw, config.proxies),
  }
  const track = { config: { rateLimit: filesPerMinute } }
  http.get('/api/games/:code/track/:question', track, async (request, reply) => {
    const game = owned(request)
    if (!game) return reply.code(403).send({ error: 'not-admin' })
    const file = game.trackFile(Number((request.params as { question: string }).question))
    if (!file || !existsSync(file)) return reply.code(404).send({ error: 'not-found' })
    return reply
      .header('cache-control', 'no-store')
      .type({ ...soundTypes, ...videoTypes }[extname(file).toLowerCase()] ?? 'application/octet-stream')
      .send(createReadStream(file))
  })

  /** Hidden picture: the file of a question, or the address of its poster, for the main screen only. */
  http.get('/api/games/:code/picture/:question', track, async (request, reply) => {
    const game = owned(request)
    if (!game) return reply.code(403).send({ error: 'not-admin' })
    const source = game.pictureSource(Number((request.params as { question: string }).question))
    reply.header('cache-control', 'no-store')
    if (source?.tmdb !== undefined) {
      const url = await posters?.get(source.tmdb, source.lang)
      return url ? { url } : reply.code(404).send({ error: 'not-found' })
    }
    if (!source?.file || !existsSync(source.file)) return reply.code(404).send({ error: 'not-found' })
    return reply
      .type(pictureTypes[extname(source.file).toLowerCase()] ?? 'application/octet-stream')
      .send(createReadStream(source.file))
  })

  /** Mystery star: the bytes of its picture, for the main screen only. Neither the address nor the type says a thing. */
  http.get('/api/games/:code/star/:number', track, async (request, reply) => {
    const game = owned(request)
    if (!game) return reply.code(403).send({ error: 'not-admin' })
    const number = Number((request.params as { number: string }).number)
    const source = game.starSource(number)
    const picture =
      source && ('url' in source ? await stars.get(source.url) : await readFile(source.file).catch(() => null))
    if (!picture) {
      if (source) game.starLost(number)
      return reply.code(404).send({ error: 'not-found' })
    }
    return reply.header('cache-control', 'no-store').type('application/octet-stream').send(picture)
  })

  /** A flag of a question: `shown`, `colours` once it is revealed, or the number of a choice. */
  http.get('/api/games/:code/flag/:question/:place', (request, reply) => {
    const { code, question, place } = request.params as Record<string, string>
    const flag = games.get(code!)?.flagAt(Number(question), place!)
    if (!flag) return reply.code(404).send({ error: 'not-found' })
    return reply
      .header('cache-control', 'private, max-age=3600')
      .type('image/svg+xml')
      .send(drawingOf(flag.code, flag.grey))
  })

  http.get('/deezer', (_request, reply) =>
    reply
      .header('x-content-type-options', 'nosniff')
      .header('referrer-policy', 'no-referrer')
      .header(
        'content-security-policy',
        `default-src 'none'; script-src 'sha256-${deezerHash}' https://api.deezer.com; ` +
          "frame-ancestors 'self'; sandbox allow-scripts",
      )
      .type('text/html')
      .send(`<!doctype html><title>Deezer</title><script>${deezerScript}</script>`),
  )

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
      seat: null,
      player: null,
      host: false,
      visible: true,
      misses: 0,
      notices: 0,
      alive: true,
    }
    connected.add(client)
    const silent = setTimeout(() => client.game ?? client.seat ?? socket.terminate(), limits.hello * 1000)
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
        client.game?.log('invalid', client.game.who(client.player), 'debug')
        return socket.close(1003)
      }
      if (!validMessage(message)) {
        // Neither its text nor its type: it could hold a key.
        client.game?.log('invalid', client.game.who(client.player), 'debug')
        return socket.close(1003)
      }
      receive(client, message)
    })
  }

  const leave = (client: Client) => {
    if (client.seat) ballots.leave(client)
    if (!client.game) return
    clients.get(client.game.state.code)?.delete(client)
    const { game, player } = client
    game.log('disconnected', { host: client.host, ...game.who(player) }, 'debug')
    if (!player) return
    const others = pagesOf(game, player)
    if (others.length === 0) game.gone(player)
    else if (!others.some(({ visible }) => visible)) game.seen(player, false)
  }

  const pagesOf = (game: Game, player: string) =>
    [...(clients.get(game.state.code) ?? [])].filter((client) => client.player === player)

  const fail = (client: Client, code: ErrorCode) => send(client, { type: 'error', code })

  type Request = Extract<ClientMessage, { type: 'join' | 'team' | 'duel' | 'token' | 'star' | 'action' | 'lifeline' | 'admin' }>
  /** None of these messages holds a key. */
  const refuse = (client: Client, asked: Request, error: ErrorCode) => {
    const game = client.game!
    game.log('refused', { host: client.host, ...game.who(client.player), asked, error })
    fail(client, error)
  }

  /** Codes and keys cannot be guessed one after the other on a connection. */
  const missed = (client: Client, code: ErrorCode) => {
    client.game?.log('refused', { error: code })
    fail(client, code)
    if (++client.misses >= 10) client.socket.close(1008)
  }

  const enter = (client: Client, player: string) => {
    const game = client.game!
    client.player = player
    game.log('connected', game.who(player), 'debug')
    game.seen(player, true)
    const view = game.views().player(player)
    if (view) send(client, { type: 'view', view })
    const next = game.questionView()
    if (next) send(client, { type: 'prepare', question: next })
    publish(game.state.code, [])
  }

  const receive = (client: Client, message: ClientMessage) => {
    if (message.type === 'ping') {
      if (client.player) client.game?.seen(client.player)
      return send(client, { type: 'pong', at: message.at, now: Date.now() })
    }
    if (message.type === 'hello') {
      if (client.game || client.seat) return
      if (message.role === 'main' || message.role === 'voter') {
        const problem = ballots.enter(client, message)
        if (problem) missed(client, problem)
        return
      }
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
        game.log('connected', { host: true }, 'debug')
        game.forgetTrack()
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

    if (message.type === 'poll') return ballots.propose(client, message.poll)
    if (message.type === 'decide') return ballots.decide(client, message.poll, message.choice)
    if (message.type === 'choose') return ballots.choose(client, message.poll, message.choice)
    const { game, player } = client
    if (!game) return
    if (message.type === 'admin') {
      if (!client.host) return
      const problem = game.admin(message.action)
      if (problem) refuse(client, message, problem)
      return
    }
    if (message.type === 'track') {
      if (client.host) game.markTrack(message.question, message.ok, message.start)
      return
    }
    if (message.type === 'join') {
      if (player || client.host) return
      const joined = game.join(message.nick)
      if (typeof joined === 'string') return refuse(client, message, joined)
      send(client, { type: 'joined', key: joined.key })
      return enter(client, joined.id)
    }
    if (message.type === 'recover') {
      if (player || client.host) return
      const found = game.byRecovery(message.recovery)
      if (!found) return missed(client, 'bad-recovery')
      send(client, { type: 'joined', key: found.key })
      game.log('recovered', game.who(found.id))
      return enter(client, found.id)
    }
    if (!player) return
    switch (message.type) {
      case 'visible':
        client.visible = message.visible
        game.log('visible', { ...game.who(player), visible: message.visible }, 'debug')
        return game.seen(player, pagesOf(game, player).some(({ visible }) => visible))
      case 'device':
      case 'notice': {
        // Nothing but the journal: a page that would say it without end fills nothing.
        if (++client.notices > mostNotices) return
        const { type, ...said } = message
        return game.log(type, { ...game.who(player), question: game.state.current?.id, ...said })
      }
      case 'ready':
        return game.markReady(player, message.question)
      case 'go':
        return game.setReady(player, message.page, message.on)
      case 'vote':
        return game.vote(player, message.question, message.word, message.ok)
      case 'voted':
        return game.endVote(player, message.question)
      case 'progress':
        return game.markProgress(player, message.question, message.done)
      case 'theme':
        return game.chooseTheme(player, message.theme)
      case 'round':
        return game.chooseRound(player, message.kind)
      case 'duel': {
        if (message.do === 'theme') return game.chooseDuelTheme(player, message.theme)
        const problem = game.challenge(player, message.target)
        if (problem) refuse(client, message, problem)
        return
      }
      case 'star': {
        const problem = game.nameStar(player, message.text)
        if (problem) refuse(client, message, problem)
        return
      }
      case 'token': {
        const problem = game.placeToken(player, message.on)
        if (problem) refuse(client, message, problem)
        return
      }
      case 'team': {
        const problem =
          message.do === 'create'
            ? game.createTeam(player, message.name)
            : game.moveTo(player, message.do === 'join' ? message.team : null)
        if (problem) refuse(client, message, problem)
        return
      }
      case 'flag':
        return game.flag(player, message.reason)
      case 'action': {
        const problem = game.buy(player, message)
        if (problem) refuse(client, message, problem)
        return
      }
      case 'lifeline': {
        const problem = game.useLifeline(player, message.question, message)
        if (problem) refuse(client, message, problem)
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
      ballots.dispose()
      for (const socket of sockets.clients) socket.terminate()
      sockets.close()
      await http.close()
      store.close()
    },
  }
}

