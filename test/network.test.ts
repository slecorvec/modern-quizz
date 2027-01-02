import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { connect, createServer, type AddressInfo, type Socket as Connection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createApp, type App } from '../server/app.ts'
import type { Config } from '../server/config.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import { Posters } from '../server/tmdb.ts'
import { QuizClient, type Socket } from '../shared/client.ts'
import type {
  AdminAction,
  ClientMessage,
  HostView,
  PlayerView,
  QuestionView,
  ServerMessage,
} from '../shared/messages.ts'
import { miniGames, slotsOf } from '../shared/minigames.ts'
import { sizesFor } from '../shared/plan.ts'
import { defaultRules, mergeRules, type Rules } from '../shared/rules.ts'
import { solve } from '../shared/sudoku.ts'
import { kinds, type Answer, type Settings } from '../shared/types.ts'
import { links, settings, testLibrary } from './helpers.ts'
import { rightAnswers } from './solvers.ts'

/** Real server, real sockets, real time, with short phases and a simulated network. */

vi.setConfig({ maxConcurrency: 10, testTimeout: 40_000 })

/** What a phone's clock is ahead by: everything the client starts in there reads that clock. */
const clock = new AsyncLocalStorage<number>()
const rightTime = Date.now
Date.now = () => rightTime() + (clock.getStore() ?? 0)
afterAll(() => {
  Date.now = rightTime
})

interface Network {
  /** One way, in milliseconds. */
  delay: number
  /** Share of the messages that need a retransmission, hence much later. */
  loss?: number
  /** Says which messages never arrive. */
  drops?: (way: 'up' | 'down', message: ClientMessage | ServerMessage) => boolean
  /** What a reverse proxy would say of the phone. */
  address?: string
}

class SlowSocket implements Socket {
  onopen: Socket['onopen'] = null
  onmessage: Socket['onmessage'] = null
  onclose: Socket['onclose'] = null
  private readonly inner: WebSocket
  private readonly network: Network
  private readonly due = { up: 0, down: 0 }
  private readonly queue = { up: [] as (() => void)[], down: [] as (() => void)[] }

  constructor(url: string, network: Network) {
    this.network = network
    const { address } = network
    this.inner = new WebSocket(url, address ? { headers: { 'x-forwarded-for': address } } : {})
    this.inner.on('open', () => this.later('down', () => this.onopen?.(null as never)))
    this.inner.on('message', (data) => {
      if (this.dropped('down', String(data))) return
      this.later('down', () => this.onmessage?.({ data: String(data) }))
    })
    this.inner.on('close', () => this.onclose?.(null as never))
    this.inner.on('error', () => {})
  }
  private dropped(way: 'up' | 'down', data: string) {
    return this.network.drops?.(way, JSON.parse(data)) ?? false
  }
  /** TCP keeps the order: a late message holds the following ones. */
  private later(way: 'up' | 'down', action: () => void) {
    const lost = Math.random() < (this.network.loss ?? 0)
    const at = performance.now() + this.network.delay * (lost ? 4 : 1)
    this.due[way] = Math.max(this.due[way], at)
    // Two timers due together may run in any order: each one takes the oldest message.
    this.queue[way].push(action)
    setTimeout(() => this.queue[way].shift()!(), Math.max(0, this.due[way] - performance.now()))
  }
  send(data: string) {
    if (this.dropped('up', data)) return
    this.later('up', () => {
      if (this.inner.readyState === WebSocket.OPEN) this.inner.send(data)
    })
  }
  close() {
    this.inner.terminate()
  }
}

const cleanups: (() => unknown)[] = []
afterAll(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(test: () => boolean, what: string, ms = 15_000) {
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) throw new Error(`Never happened: ${what}`)
    await wait(10)
  }
}

/** Without the flags: nothing that a phone receives says which answer is right (FLAG-06, FLAG-07). */
const everyKind = kinds.filter((kind) => kind !== 'flags')

const quick = mergeRules({
  phases: { plan: 0, intro: 0.3, reading: 1, vote: 1, reveal: 0.4, ranking: 0.4, resume: 0.2 },
  network: { readyWait: 2 },
  kinds: {
    risk: { questions: 2, limit: 4 },
    truefalse: { questions: 2, limit: 4 },
    hints: { questions: 1, limit: 4, margin: 0.3 },
    estimate: { questions: 1, limit: 4 },
    timeline: { questions: 1, limit: 4 },
    music: { questions: 1, limit: 4 },
    film: { questions: 1, limit: 4 },
    videogame: { questions: 1, limit: 4 },
    year: { questions: 1, limit: 4 },
    witness: { questions: 1, limit: 4 },
    list: { questions: 1, limit: 4 },
    pair: { questions: 1, limit: 4 },
    chain: { limit: 1, each: 0.2 },
    picture: { questions: 1, limit: 4 },
    flags: { questions: 1, limit: 4 },
    sudoku: { questions: 1, limit: 4 },
    letters: { questions: 1, limit: 4 },
    ladder: { questions: 3, limit: 4, extra: 3 },
  },
})

const temporary = () => mkdtempSync(join(tmpdir(), 'quiz-'))

interface Setup {
  proxies?: number
  tmdb?: { key: string; service: string }
  logLevel?: Config['logLevel']
  library?: ReturnType<typeof testLibrary>
}

async function serve(rules: Rules = quick, folder = temporary(), port = 0, setup: Setup = {}) {
  const { proxies = 1, library = testLibrary(), tmdb, logLevel = 'off' } = setup
  const config: Config = {
    publicUrl: null,
    port,
    host: '127.0.0.1',
    dataFolder: folder,
    packFolders: [],
    ...{ musicFolder: '', videosFolder: '', picturesFolder: '', folders: {}, problems: [] },
    webFolder: join(folder, 'none'),
    rules,
    keepDays: 30,
    logLevel,
    proxies,
    ...(tmdb && { tmdbKey: tmdb.key, tmdbService: tmdb.service }),
  }
  const app = await createApp(config, library, new Store(join(folder, 'quiz.sqlite')))
  await app.http.listen({ port, host: '127.0.0.1' })
  let closed = false
  const close = async () => {
    if (!closed) await app.close()
    closed = true
  }
  cleanups.push(close)
  const used = (app.http.server.address() as AddressInfo).port
  /** Same data, same address: the phones find it again by themselves. */
  const restart = async () => {
    await close()
    return serve(rules, folder, used, setup)
  }
  return { app, folder, close, restart, port: used }
}

async function create(app: App, over: Partial<Settings> = {}) {
  const reply = await app.http.inject({ method: 'POST', url: '/api/games', payload: settings(over) })
  expect(reply.statusCode).toBe(200)
  return reply.json<{ code: string; key: string }>()
}

class Screen {
  readonly client: QuizClient
  key: string | null = null
  readonly errors: string[] = []
  /** Every raw message received, to look for leaks. */
  readonly heard: string[] = []
  onChange: () => void = () => {}
  private readonly sockets: Socket[] = []
  offline = false

  constructor(port: number, code: string, network: Network, admin?: string, ahead = 0) {
    this.client = clock.run(
      ahead,
      () =>
        new QuizClient({
          open: () => {
            const url = this.offline ? 'ws://127.0.0.1:1/ws' : `ws://127.0.0.1:${port}/ws`
            const socket = new SlowSocket(url, network)
            const { heard } = this
            const wrapped: Socket = {
              send: (data) => socket.send(data),
              close: () => socket.close(),
              set onopen(f: Socket['onopen']) {
                socket.onopen = f
              },
              set onmessage(f: Socket['onmessage']) {
                socket.onmessage = (event) => {
                  heard.push(String(event.data))
                  f?.(event)
                }
              },
              set onclose(f: Socket['onclose']) {
                socket.onclose = f
              },
            } as Socket
            this.sockets.push(socket)
            return wrapped
          },
          hello: () =>
            admin
              ? { type: 'hello', role: 'host', code, key: admin }
              : { type: 'hello', role: 'player', code, ...(this.key && { key: this.key }) },
          onChange: () => this.onChange(),
          onError: (error) => this.errors.push(error),
          onKey: (key) => (this.key = key),
        }),
    )
    cleanups.push(() => this.client.stop())
  }
  get player() {
    return this.client.view as PlayerView | null
  }
  get host() {
    return this.client.view as HostView | null
  }
  admin(action: AdminAction) {
    this.client.send({ type: 'admin', action })
  }
  async join(nick: string) {
    await until(() => this.client.welcome !== null, `${nick} is welcome`)
    this.client.send({ type: 'join', nick })
    await until(() => this.player?.me.nick === nick, `${nick} has joined`)
  }
  cut() {
    this.offline = true
    this.sockets.at(-1)?.close()
  }
  async mainScreen() {
    await until(() => this.host !== null, 'the main screen is there')
    return this
  }
  phase(phase: string, ms?: number) {
    return until(() => this.client.view?.phase === phase, phase, ms)
  }
  /** The answers of the running question are open on this phone. */
  opened() {
    return until(() => this.client.open, 'answers open')
  }
  messages() {
    return this.heard.map((text) => JSON.parse(text) as ServerMessage)
  }
  /** Judges no word of "categories", and says it until the server knows: the vote has no limit. */
  leavesVotes() {
    const timer = setInterval(() => {
      const { client, player } = this
      if (player?.vote?.done === false) client.send({ type: 'voted', question: player.question!.id })
    }, 300)
    cleanups.push(() => clearInterval(timer))
  }
  /** Answers each question some time after its answers open on this screen. */
  autoplay(answer: (view: PlayerView) => Answer | null, after: () => number) {
    let planned = 0
    this.onChange = () => {
      const { client, player } = this
      const id = player?.question?.id
      if (!client.open || !id || planned === id) return
      planned = id
      setTimeout(() => {
        const given = answer(this.player!)
        if (given) client.answer(given)
      }, after())
    }
  }
}

const good = (view: PlayerView, play?: (view: PlayerView) => number[]): Answer => {
  const { question } = view
  if (question?.puzzle && play) return { mode: 'mini', play: play(view) }
  if (question?.kind === 'truefalse') return { mode: 'bool', value: true }
  if (question?.kind === 'hints') return { mode: 'typed', text: 'napoleon' }
  if (question?.kind === 'picture') return { mode: 'typed', text: 'eiffel' }
  if (question?.kind === 'estimate') return { mode: 'number', value: 200 }
  if (question?.items) {
    // In alphabetical order.
    const order = question.items.map((_, i) => i)
    const { items } = question
    return { mode: 'order', order: order.sort((a, b) => (items[a]! < items[b]! ? -1 : 1)) }
  }
  if (question?.kind === 'list') {
    const right = question.choices!.flatMap((label, i) => (label === 'Rock' ? [] : [i]))
    return { mode: 'picks', picks: right }
  }
  if (question?.steps) return { mode: 'chain', texts: links.slice(0, question.steps.length) }
  // The text of the question says which answer it is.
  if (question?.kind === 'pair') {
    return { mode: 'four', choice: Number(/\d+/.exec(question.text)![0]) % 3 }
  }
  if (question?.givens) return { mode: 'grid', cells: solve(question.givens)[0]! }
  // The same words for everybody, that no list knows.
  if (question?.letter) return { mode: 'words', words: Array(5).fill(`${question.letter}ooooo`) }
  // The text of the question says which song it is.
  if (question?.kind === 'music') {
    const [theme, n] = question.text.replace('?', '').split(' ')
    const artist = `Band ${'abcdefghijklmnopqrstuvwxyz'[Number(n) % 26]!.repeat(4)}`
    return { mode: 'song', artist, title: `Song ${n} ${theme}` }
  }
  if (question?.kind === 'film') {
    const [theme, n] = question.text.replace('?', '').split(' ')
    return { mode: 'typed', text: `Film ${n} ${theme}` }
  }
  if (question?.kind === 'videogame') {
    const [theme, n] = question.text.replace('?', '').split(' ')
    return { mode: 'typed', text: `Game ${n} ${theme}` }
  }
  if (question?.kind === 'year') return { mode: 'number', value: 1984 }
  const right = question?.kind === 'witness' ? 'Red' : 'Danube'
  return { mode: 'four', choice: question!.choices!.indexOf(right) }
}

/** A game, its main screen and its phones, in the lobby. */
async function gather<const T extends readonly string[]>(
  nicks: T,
  over: Partial<Settings> = {},
  rules = quick,
  setup: Setup = {},
) {
  const server = await serve(rules, undefined, undefined, setup)
  const { code, key } = await create(server.app, { rounds: 1, ...over })
  const host = await new Screen(server.port, code, { delay: 0 }, key).mainScreen()
  const phones: Screen[] = []
  for (const nick of nicks) {
    const phone = new Screen(server.port, code, { delay: 5 })
    await phone.join(nick)
    phones.push(phone)
  }
  await until(() => host.host!.players === nicks.length, 'everybody is on the main screen')
  return { ...server, code, key, host, phones: phones as { -readonly [K in keyof T]: Screen } }
}

async function team(name: string, first: Screen, ...others: Screen[]) {
  first.client.send({ type: 'team', do: 'create', name })
  await until(() => first.player!.me.team !== null, `${name} exists`)
  const { id } = first.player!.me.team!
  for (const phone of others) {
    phone.client.send({ type: 'team', do: 'join', team: id })
    await until(() => phone.player!.me.team?.id === id, `one more in ${name}`)
  }
  return id
}

/** A connection that says anything. */
async function stranger(port: number) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`)
  const heard: ServerMessage[] = []
  const state = { closed: null as number | null }
  socket.on('message', (data) => heard.push(JSON.parse(String(data)) as ServerMessage))
  socket.on('close', (code) => (state.closed = code))
  socket.on('error', () => {})
  await until(() => socket.readyState === WebSocket.OPEN, 'connected')
  const say = (message: object) => socket.send(JSON.stringify(message))
  const pongs = () => heard.filter(({ type }) => type === 'pong').length
  /** The server has dealt with everything said before. */
  const settled = async () => {
    const before = pongs()
    say({ type: 'ping', at: 0 })
    await until(() => pongs() > before, 'an answer to the ping')
  }
  cleanups.push(() => socket.terminate())
  return { socket, heard, state, say, settled }
}

/** A connection that says which addresses it went through. */
async function dial(port: number, forwarded: string, options = {}) {
  const headers = { 'x-forwarded-for': forwarded }
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers, ...options })
  cleanups.push(() => socket.terminate())
  const heard: ServerMessage[] = []
  const state = { closed: false, status: 0 }
  socket.on('message', (data) => heard.push(JSON.parse(String(data)) as ServerMessage))
  socket.on('close', () => (state.closed = true))
  socket.on('error', () => {})
  socket.on('unexpected-response', (_, { statusCode }) => {
    state.status = statusCode!
    socket.terminate()
  })
  await until(() => socket.readyState === WebSocket.OPEN || state.status > 0, 'an answer')
  const say = (message: object) => socket.send(JSON.stringify(message))
  return { socket, heard, state, say }
}

/** Asks for a game, some time from now; `chain` is the header of the proxies. */
async function ask(app: App, { chain = '', from = '127.0.0.1', ahead = 0, over = {} } = {}) {
  const headers = chain ? { 'x-forwarded-for': chain } : {}
  const request = { method: 'POST', url: '/api/games', payload: settings(over) } as const
  // Awaited in there: nothing is sent before.
  const reply = await clock.run(ahead, async () => {
    return await app.http.inject({ ...request, headers, remoteAddress: from })
  })
  return { status: reply.statusCode, ...reply.json<{ code: string; key: string }>() }
}

/** A way to the server that can stop carrying anything, without a word to either side. */
async function tunnel(port: number) {
  const state = { silent: false, droppedByServer: 0 }
  const links: { cut: boolean }[] = []
  const all: Connection[] = []
  const entrance = createServer((phone) => {
    const link = { cut: state.silent }
    const server = link.cut ? null : connect(port, '127.0.0.1')
    links.push(link)
    for (const [from, to] of [[phone, server], [server, phone]]) {
      if (!from) continue
      all.push(from)
      from.on('data', (data) => link.cut || to?.write(data))
      from.on('error', () => {})
      from.on('close', () => {
        if (!link.cut) to?.destroy()
        else if (from === server) state.droppedByServer++
      })
    }
  }).listen(0, '127.0.0.1')
  await until(() => entrance.listening, 'the tunnel is open')
  cleanups.push(() => {
    for (const socket of all) socket.destroy()
    entrance.close()
  })
  const vanish = () => {
    state.silent = true
    for (const link of links) link.cut = true
  }
  return { state, vanish, port: (entrance.address() as AddressInfo).port }
}

/** What the owner of the server reads in the database: docs/install.md. */
function review(folder: string) {
  const store = new Store(join(folder, 'quiz.sqlite'))
  try {
    return store.review()
  } finally {
    store.close()
  }
}

const scoresOf = (screen: Screen) =>
  Object.fromEntries(screen.host!.standings.map(({ name, score }) => [name, score]))
const total = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

describe.concurrent('lobby', () => {
  it('[SETUP-08] two games on the same server never mix', async ({ expect }) => {
    const { app, port } = await serve()
    const open = async (over: Partial<Settings>, nicks: string[]) => {
      const { code, key } = await create(app, { rounds: 1, ...over })
      const host = await new Screen(port, code, { delay: 0 }, key).mainScreen()
      const phones = nicks.map(() => new Screen(port, code, { delay: 5 }))
      await Promise.all(phones.map((phone, i) => phone.join(nicks[i]!)))
      return { code, host, phones }
    }
    const [one, two] = await Promise.all([
      open({ kinds: ['risk'], themes: ['one'] }, ['Ana', 'Bob']),
      open({ kinds: ['truefalse'], themes: ['two'] }, ['Ana', 'Cleo', 'Dan']),
    ])
    expect(one.code).toMatch(/^[A-Z]{4}$/)
    expect(two.code).toMatch(/^[A-Z]{4}$/)
    expect(one.code).not.toBe(two.code)

    for (const phone of one.phones) phone.autoplay(good, () => 50)
    for (const phone of two.phones) phone.autoplay(() => ({ mode: 'bool', value: false }), () => 80)
    one.host.admin({ do: 'start' })
    two.host.admin({ do: 'start' })
    await Promise.all([one.host.phase('podium'), two.host.phase('podium')])
    // Right within two seconds: 150 a question. Always wrong: never below zero.
    expect(scoresOf(one.host)).toEqual({ Ana: 300, Bob: 300 })
    expect(scoresOf(two.host)).toEqual({ Ana: 0, Cleo: 0, Dan: 0 })
    for (const [game, theme, kind] of [
      [one, 'one', 'risk'],
      [two, 'two', 'truefalse'],
    ] as const) {
      for (const message of [game.host, ...game.phones].flatMap((screen) => screen.messages())) {
        if (message.type === 'view') expect(message.view.code).toBe(game.code)
        const question =
          message.type === 'prepare'
            ? message.question
            : message.type === 'view'
              ? message.view.question
              : null
        if (question) expect(question).toMatchObject({ theme, kind })
      }
    }
  })

  it('[LOBBY-05] the same nickname, or the last place of a team, goes to one phone', async ({
    expect,
  }) => {
    const { port, code, host, phones } = await gather(['Ana', 'Bob', 'Cleo', 'Dan'], { teams: true })
    const id = await team('Reds', ...phones)
    const twins = [1, 2].map(() => new Screen(port, code, { delay: 5 }))
    await until(() => twins.every(({ client }) => client.welcome), 'both welcome')
    for (const { client } of twins) client.send({ type: 'join', nick: 'Zoe' })
    await until(() => twins.every((twin) => twin.player ?? twin.errors.length > 0), 'both answered')
    const loser = twins.find(({ player }) => !player)!
    expect(twins.filter(({ player }) => player?.me.nick === 'Zoe')).toHaveLength(1)
    expect(loser.errors).toEqual(['nick-taken'])
    expect(host.host!.people.filter(({ nick }) => nick === 'Zoe')).toHaveLength(1)
    expect(host.host!.players).toBe(5)

    loser.errors.length = 0
    await loser.join('Yan')
    for (const { client } of twins) client.send({ type: 'team', do: 'join', team: id })
    await until(
      () => twins.every(({ player, errors }) => player!.me.team ?? errors.length > 0),
      'both answered',
    )
    await wait(100)
    expect(twins.filter(({ player }) => player!.me.team)).toHaveLength(1)
    expect(twins.flatMap(({ errors }) => errors)).toEqual(['team-full'])
    expect(host.host!.teams).toHaveLength(1)
    expect(host.host!.teams![0]!.members).toHaveLength(5)
  })

  it('[LOBBY-06] refuses an unknown game, a closed one and a wrong recovery code', async ({
    expect,
  }) => {
    const { app, port, code, host, phones } = await gather(['Ana'])
    const ended = await create(app)
    const last = await new Screen(port, ended.code, { delay: 0 }, ended.key).mainScreen()
    last.admin({ do: 'close' })
    await last.phase('closed')

    const unknown = ['AAAA', 'BBBB', 'CCCC'].find((c) => c !== code && c !== ended.code)!
    for (const wrong of [unknown, ended.code]) {
      const phone = new Screen(port, wrong, { delay: 0 })
      await until(() => phone.errors.length > 0, 'refused')
      expect(phone.errors).toEqual(['no-game'])
      expect({ welcome: phone.client.welcome, player: phone.player }).toEqual({
        welcome: null,
        player: null,
      })
    }

    const before = structuredClone(host.host!.people)
    const phone = new Screen(port, code, { delay: 0 })
    await until(() => phone.client.welcome !== null, 'welcome')
    const recovery = phones[0].player!.me.recovery === 'ABCDEF' ? 'FEDCBA' : 'ABCDEF'
    phone.client.send({ type: 'recover', recovery })
    await until(() => phone.errors.length > 0, 'refused')
    await wait(50)
    expect(phone.errors).toEqual(['bad-recovery'])
    expect({ key: phone.key, player: phone.player }).toEqual({ key: null, player: null })
    expect(host.host!.people).toEqual(before)
  })
})

describe.concurrent('setup', () => {
  it('[SETUP-10] a game has 20 rounds at most', async ({ expect }) => {
    const { app } = await serve()
    expect((await ask(app, { over: { rounds: 20 } })).status).toBe(200)
    expect((await ask(app, { over: { rounds: 21 } })).status).toBe(400)
  })

  it('[SETUP-24] a break lasts from 5 seconds to 5 minutes', async ({ expect }) => {
    const { app } = await serve()
    const status = async (breaks?: object) => (await ask(app, { over: { breaks } })).status
    for (const reveal of [5, 300]) expect(await status({ reveal })).toBe(200)
    expect(await status({ reveal: 10, ranking: 45 })).toBe(200)
    for (const ranking of [4, 301, 7.5, '60']) expect(await status({ ranking })).toBe(400)
    expect(await status()).toBe(200)
  })

  it('[SETUP-18] a round has 1 to 20 questions, and a ladder its own', async ({ expect }) => {
    const { app } = await serve()
    const status = async (questions?: object) =>
      (await ask(app, { over: { ...(questions && { questions }) } })).status
    for (const count of [1, 20]) expect(await status({ truefalse: count })).toBe(200)
    for (const count of [0, 21, 1.5]) expect(await status({ truefalse: count })).toBe(400)
    expect(await status({ ladder: 15 })).toBe(400)
    expect(await status()).toBe(200)
  })

  it('[MEDIA-20] the supports that are on, and the other rounds', async ({ expect }) => {
    const { app } = await serve()
    const status = async (over: object) => (await ask(app, { over })).status
    for (const media of [['sound', 'picture', 'video'], ['video'], []]) {
      for (const own of [{}, { guests: true }, { guests: false }]) expect(await status({ media, ...own })).toBe(200)
    }
    for (const over of [{ media: ['smell'] }, { media: ['sound', 'sound'] }, { guests: 1 }]) expect(await status(over)).toBe(400)
  })

  it('[PAIR-04] a group has 12 questions at most', async ({ expect }) => {
    const { app } = await serve()
    const status = async (pair: number) =>
      (await ask(app, { over: { questions: { pair } } })).status
    expect([await status(12), await status(13)]).toEqual([200, 400])
  })

  it('[CHAIN-11] a round is one chain', async ({ expect }) => {
    for (const length of ['short', 'long'] as const) {
      const questions = sizesFor(defaultRules, length)
      expect(questions).not.toHaveProperty('chain')
      const { host } = await gather(['Ana'], { kinds: ['chain'], questions })
      host.admin({ do: 'start' })
      await host.phase('intro')
      expect(host.host!.progress).toEqual({ index: 0, total: 1 })
    }
    const { app } = await serve()
    expect((await ask(app, { over: { questions: { chain: 2 } } })).status).toBe(400)
  })
})

describe.concurrent('time', () => {
  it('[TIME-01] gives the same points for the same tap time at 20 and 800 ms of delay', async ({
    expect,
  }) => {
    const rules = mergeRules({ kinds: { risk: { limit: 6 } } }, quick)
    const { host, port, code } = await gather([], {}, rules)
    // There and back.
    const near = new Screen(port, code, { delay: 10 })
    const far = new Screen(port, code, { delay: 400 })
    await Promise.all([near.join('Near'), far.join('Far')])
    // Past the two full seconds, where each tenth of a second counts. A busy machine may tap a
    // little later than asked: the server's clock is this one, so the real time is known.
    const taps = [near, far].map((screen) => {
      const tap = { points: 0 }
      screen.autoplay(
        (view) => {
          const seconds = (rightTime() - view.openAt!) / 1000
          tap.points = 150 - (50 * (seconds - 2)) / 4
          return good(view)
        },
        () => 3000,
      )
      return tap
    })
    await wait(3000) // the time for the clock measures of the slow phone
    host.admin({ do: 'start' })
    await host.phase('reveal')
    const { Near, Far } = scoresOf(host) as { Near: number; Far: number }
    const [first, second] = taps as [{ points: number }, { points: number }]
    expect(first.points).toBeGreaterThan(100)
    expect(first.points).toBeLessThan(138)
    expect(Math.abs(Near - Far - (first.points - second.points))).toBeLessThanOrEqual(2)
  })

  it('[TIME-02] a phone whose clock is wrong plays like the others', async ({ expect }) => {
    const rules = mergeRules({ kinds: { risk: { limit: 10 } } }, quick)
    const { host, port, code } = await gather([], {}, rules)
    const minutes = [0, 7, -7]
    const unlocked: number[] = []
    const phones = await Promise.all(
      minutes.map(async (ahead) => {
        const phone = new Screen(port, code, { delay: 10 }, undefined, ahead * 60_000)
        await phone.join(`P${ahead}`)
        phone.autoplay(good, () => {
          unlocked.push(rightTime() - phone.player!.openAt!)
          return 3000
        })
        return phone
      }),
    )
    // The clock measured by the phone makes up for the error: it really had one.
    await until(
      () => phones.every(({ client }, i) => {
        return Math.abs(client.now() + minutes[i]! * 60_000 - rightTime()) < 100
      }),
      'clocks measured',
    )
    host.admin({ do: 'start' })
    await host.phase('reveal')
    expect(unlocked).toHaveLength(3)
    for (const late of unlocked) expect(Math.abs(late)).toBeLessThan(300)
    expect(Math.max(...unlocked) - Math.min(...unlocked)).toBeLessThan(300)
    const scores = Object.values(scoresOf(host))
    // 3 s out of 10, for 100 points: 143.75.
    for (const score of scores) expect(Math.abs(score - 143.75)).toBeLessThanOrEqual(2)
  })

  it('[TIME-07] an answer is sent again until acknowledged, and counted once', async ({ expect }) => {
    const rules = mergeRules({ kinds: { risk: { questions: 1, limit: 15 } } }, quick)
    const { folder, host, port, code, phones } = await gather(['Dan'], {}, rules)
    const sent = { lost: 0, unheard: 0 }
    let acknowledged = 0
    const lost = new Screen(port, code, {
      delay: 5,
      drops: (way, message) => way === 'up' && message.type === 'answer' && ++sent.lost <= 2,
    })
    const unheard = new Screen(port, code, {
      delay: 5,
      drops: (way, message) => {
        if (way === 'up' && message.type === 'answer') sent.unheard++
        const acknowledges =
          message.type === 'view' && message.view.role === 'player' && message.view.answer !== null
        return acknowledges && ++acknowledged <= 2
      },
    })
    const cut = new Screen(port, code, { delay: 50 })
    const three = [lost, unheard, cut]
    await Promise.all(three.map((screen, i) => screen.join(`P${i}`)))
    host.admin({ do: 'start' })
    await Promise.all(three.map((screen) => screen.opened()))
    for (const { client, player } of three) client.answer(good(player!))
    cut.cut()
    await wait(300)
    expect(host.host!.answered).toBe(1)
    expect(three.map(({ player }) => player!.answer)).toEqual([null, null, null])
    await wait(1700)
    cut.offline = false
    await until(() => three.every(({ player }) => player!.answer !== null), 'acknowledged')
    expect(host.host!.phase).toBe('question')
    expect(host.host!.answered).toBe(3)
    expect(sent.lost).toBeGreaterThanOrEqual(3)
    expect(sent.unheard).toBeGreaterThanOrEqual(3)
    const before = { ...sent }
    await wait(1200)
    expect(sent).toEqual(before)

    phones[0].client.answer(good(phones[0].player!))
    await host.phase('reveal')
    const { choices } = host.host!.spread!
    expect(choices.map(({ count }) => count).sort()).toEqual([0, 0, 0, 4])
    // The time of the tap counts, not the one of the delivery.
    expect(scoresOf(host)).toMatchObject({ P0: 150, P1: 150, P2: 150 })
    expect(review(folder).stats).toMatchObject([{ answered: 4, right: 4 }])
    await host.phase('podium')
    expect(scoresOf(host)).toMatchObject({ P0: 150, P1: 150, P2: 150 })
  })
})

describe.concurrent('during the game', () => {
  it('[FLOW-06] who joins during a question plays from the next one, alone', async ({ expect }) => {
    const { host, port, code, phones } = await gather(['Ana', 'Bob'], { teams: true })
    const [ana, bob] = phones
    await team('Reds', ana, bob)
    host.admin({ do: 'start' })
    await Promise.all([ana.opened(), bob.opened()])
    const dan = new Screen(port, code, { delay: 5 })
    await until(() => dan.client.welcome !== null, 'welcome')
    expect(dan.client.welcome!.started).toBe(true)
    await dan.join('Dan')
    expect(dan.player).toMatchObject({ phase: 'question', playing: false, teams: null })
    expect(dan.player!.me).toMatchObject({ team: null, score: 0 })
    expect(dan.client.open).toBe(false)

    // Not even by insisting.
    const { id } = ana.player!.question!
    dan.client.send({ type: 'answer', question: id, answer: good(ana.player!), seconds: 0 })
    dan.client.send({ type: 'team', do: 'join', team: ana.player!.me.team!.id })
    dan.client.send({ type: 'team', do: 'create', name: 'Blues' })
    await wait(100)
    expect(host.host).toMatchObject({ phase: 'question', answered: 0, expected: 2 })
    expect(host.host!.teams!.map(({ members }) => members)).toEqual([['Ana', 'Bob']])
    for (const phone of [ana, bob]) phone.client.answer(good(phone.player!))
    await dan.phase('reveal')
    expect(dan.player!.result).toMatchObject({ verdict: 'none', points: 0 })
    expect(dan.player!.me.score).toBe(0)

    await Promise.all([ana, bob, dan].map((phone) => phone.opened()))
    expect(dan.player).toMatchObject({ playing: true, teams: null })
    for (const phone of [ana, bob, dan]) phone.client.answer(good(phone.player!))
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Reds: 300, Dan: 150 })
    expect(host.host!.standings.find(({ name }) => name === 'Dan')!.team).toBeNull()
  })

  it('[SCREEN-04] the game goes on without its main screen', async ({ expect }) => {
    const rules = mergeRules({ phases: { reveal: 3 } }, quick)
    const { host, port, code, key, phones } = await gather(['Ana', 'Bob'], {}, rules)
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    await host.phase('question')
    host.client.stop()
    await wait(200)
    for (const phone of phones) phone.client.answer(good(phone.player!))
    await Promise.all(phones.map((phone) => phone.phase('reveal')))
    const again = await new Screen(port, code, { delay: 0 }, key).mainScreen()
    expect(again.host).toMatchObject({
      phase: 'reveal',
      paused: null,
      players: 2,
      progress: { index: 0, total: 2 },
      solution: { answer: 'Danube' },
    })
    expect(again.host!.question!.text).toBe(phones[0].player!.question!.text)
    expect(scoresOf(again)).toEqual({ Ana: 150, Bob: 150 })
    await again.phase('question')
    expect(again.host!.progress!.index).toBe(1)
  })
})

describe.concurrent('coming back', () => {
  it.for(['connects', 'was hidden'])(
    '[BACK-04] a phone that %s 10 s after the unlock counts from there',
    async (late, { expect }) => {
      const rules = mergeRules({ kinds: { risk: { questions: 1, limit: 25 } } }, quick)
      const { host, port, code, phones } = await gather(['Bob'], {}, rules)
      const [bob] = phones
      const claimed: number[] = []
      const ana = new Screen(port, code, {
        delay: 5,
        drops: (_, message) => {
          if (message.type === 'answer') claimed.push(message.seconds)
          return false
        },
      })
      await ana.join('Ana')
      if (late === 'connects') ana.cut()
      // As the page does when it is hidden, then shown again.
      else ana.client.hide()
      await wait(100)
      host.admin({ do: 'start' })
      await bob.opened()
      const openAt = bob.player!.openAt!
      const sinceUnlock = () => (rightTime() - openAt) / 1000
      await until(() => sinceUnlock() >= 10, 'ten seconds')
      ana.offline = false
      ana.client.wake()
      await ana.opened()
      const shown = sinceUnlock()
      await until(() => sinceUnlock() >= 12.8, 'nearly three seconds more')
      const tapped = sinceUnlock()
      ana.client.answer(good(ana.player!))
      await until(() => host.host!.answered === 1, 'answered')
      bob.client.answer({ mode: 'pass' })
      await host.phase('reveal')
      expect(Math.abs(claimed[0]! - (tapped - shown))).toBeLessThan(0.3)
      // About ten seconds: three less than the time on the server's clock.
      const expected = 150 - (50 * (tapped - 3 - 2)) / 23
      expect(Math.abs(scoresOf(host)['Ana']! - expected)).toBeLessThanOrEqual(1)
    },
  )

  it('[BACK-09] a network that vanishes without a word is noticed on both sides', async ({
    expect,
  }) => {
    const rules = mergeRules({ kinds: { risk: { limit: 25 } } }, quick)
    const { host, port, code, phones } = await gather(['Bob'], {}, rules)
    const [bob] = phones
    const way = await tunnel(port)
    const ana = new Screen(way.port, code, { delay: 5 })
    await ana.join('Ana')
    const { id } = ana.player!.me
    host.admin({ do: 'start' })
    await Promise.all([ana.opened(), bob.opened()])
    way.vanish()
    const from = performance.now()
    const seconds = () => (performance.now() - from) / 1000
    bob.client.answer(good(bob.player!))
    const noticed = until(() => !ana.client.online, 'the phone notices').then(seconds)
    const revealed = host.phase('reveal').then(seconds)
    expect(await noticed).toBeLessThan(10)
    // Five seconds of silence, then three of grace: far from the limit of the question.
    expect(await revealed).toBeLessThan(12)
    expect(scoresOf(host)).toEqual({ Bob: 150, Ana: 0 })
    expect(host.host!.people.find(({ nick }) => nick === 'Ana')!.here).toBe(false)

    way.state.silent = false
    await until(() => ana.client.online, 'the phone is back')
    expect(ana.player!.me).toMatchObject({ id, nick: 'Ana', score: 0 })
    await Promise.all([ana.opened(), bob.opened()])
    for (const phone of [ana, bob]) phone.client.answer(good(phone.player!))
    await host.phase('podium')
    expect(scoresOf(host)['Bob']).toBe(300)
    expect(scoresOf(host)['Ana']).toBeGreaterThanOrEqual(100)
    // The old connection is still open for the server, until its pings stay without an answer.
    await until(() => way.state.droppedByServer === 1, 'dropped', 25_000 - seconds() * 1000)
    expect(ana.client.online).toBe(true)
  })

  // 5 s instead of 30: past the longest wait between two attempts of the phone (2 s) and the
  // time after which the server stops waiting for it, so nothing new happens later.
  it('[BACK-02] a member of a team comes back after a cut', async ({ expect }) => {
    const rules = mergeRules(
      { network: { droppedAfter: 3, grace: 1 }, kinds: { risk: { questions: 4, limit: 15 } } },
      quick,
    )
    const { host, phones } = await gather(['Ana', 'Bob', 'Cleo'], { teams: true }, rules)
    const [ana, bob, cleo] = phones
    await team('Reds', ana, bob)
    const { id } = bob.player!.me
    // Two questions without Bob, then Ana waits for him.
    const missed: unknown[] = []
    ana.autoplay((view) => (view.progress!.index < 2 ? good(view) : null), () => 50)
    cleo.autoplay(() => ({ mode: 'pass' }), () => 50)
    host.admin({ do: 'start' })
    await bob.opened()
    bob.cut()
    const left = performance.now()
    for (const index of [0, 1]) {
      await until(
        () => ana.player!.phase === 'reveal' && ana.player!.progress!.index === index,
        `reveal ${index}`,
      )
      missed.push(ana.player!.result!.mates)
    }
    expect(missed).toEqual(Array(2).fill([{ nick: 'Bob', verdict: 'none' }]))
    await until(() => performance.now() - left > 5000, 'five seconds')
    expect(bob.client.online).toBe(false)
    expect(host.host!.people.find(({ nick }) => nick === 'Bob')!.here).toBe(false)

    bob.offline = false
    await until(() => bob.client.online, 'back')
    expect(bob.player!.me).toMatchObject({ id, nick: 'Bob', team: { name: 'Reds' }, score: 300 })
    expect(bob.player!.me.team!.members).toEqual(['Ana', 'Bob'])
    expect(scoresOf(host)).toEqual({ Reds: 300, Cleo: 0 })
    await bob.opened()
    bob.client.answer(good(bob.player!))
    ana.client.answer({ mode: 'pass' })
    await ana.phase('reveal')
    expect(ana.player!.result!.mates).toEqual([{ nick: 'Bob', verdict: 'right' }])
    expect(ana.player!.me.score).toBeGreaterThan(300)
  })

  it('gives a player to another phone with the recovery code', async ({ expect }) => {
    const { host, port, code, phones } = await gather(['Ana'])
    const { id, recovery } = phones[0].player!.me
    host.admin({ do: 'adjust', id, by: 70 })
    const other = new Screen(port, code, { delay: 5 })
    await until(() => other.client.welcome !== null, 'welcome')
    other.client.send({ type: 'recover', recovery: recovery.toLowerCase() })
    await until(() => other.player?.me.score === 70, 'recovered')
    expect(other.key).toBe(phones[0].key)
  })

  it('[BACK-06] a restart in the lobby loses nobody', async ({ expect }) => {
    const { host, phones, restart } = await gather(['Ana', 'Bob', 'Cleo'], { teams: true })
    const [ana, bob, cleo] = phones
    await team('Reds', ana, bob)
    const complete = ({ client }: Screen) => client.view!.teams![0]?.members.length === 2
    await until(() => [host, ...phones].every(complete), 'every screen shows the team')
    const { people, teams } = structuredClone(host.host!)
    const known = phones.map(({ player }) => structuredClone(player!.me))
    const server = await restart()
    const all = [host, ...phones]
    await until(() => all.every(({ client }) => !client.online), 'server gone')
    await until(() => all.every(({ client }) => client.online), 'all back')
    await until(() => host.host!.people.every(({ here }) => here), 'all here')
    expect(host.host).toMatchObject({ phase: 'lobby', people, teams })
    expect(phones.map(({ player }) => player!.me)).toEqual(known)

    for (const phone of phones) phone.autoplay(good, () => 50)
    host.admin({ do: 'start' })
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Reds: 300, Cleo: 300 })
    expect(cleo.player!.me.team).toBeNull()
    await server.close()
  })

  it('[BACK-07] a restart during a question cancels it and waits for the admin', async ({ expect }) => {
    const rules = mergeRules({ kinds: { risk: { questions: 3, limit: 15 } } }, quick)
    const { host, phones, restart } = await gather(['Ana', 'Bob'], {}, rules)
    const [ana, bob] = phones
    const both = async (answer: (view: PlayerView) => Answer) => {
      await Promise.all(phones.map((phone) => phone.opened()))
      ana.client.answer(good(ana.player!))
      bob.client.answer(answer(bob.player!))
    }
    host.admin({ do: 'start' })
    await both(() => ({ mode: 'pass' }))
    await until(() => ana.player!.progress!.index === 1, 'second question')
    await ana.opened()
    const { text } = ana.player!.question!
    ana.client.answer(good(ana.player!))
    await until(() => host.host!.answered === 1, 'answered by one')
    expect(host.host!.phase).toBe('question')

    await restart()
    const all = [host, ...phones]
    await until(() => all.every(({ client }) => !client.online), 'server gone')
    await until(() => all.every(({ client }) => client.online), 'all back')
    expect(host.host!.paused).toEqual({ resumeAt: null, auto: false })
    expect(scoresOf(host)).toEqual({ Ana: 150, Bob: 0 })
    expect(ana.player!.me).toMatchObject({ nick: 'Ana', score: 150 })
    const { phase } = host.host!
    // Longer than each phase that could end by itself.
    await wait(2500)
    expect(host.host).toMatchObject({ phase, paused: { resumeAt: null } })

    for (const { heard } of all) heard.length = 0
    host.admin({ do: 'resume' })
    await both(good)
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Ana: 300, Bob: 150 })
    const asked = all.flatMap((screen) => screen.messages()).flatMap((message) => {
      return message.type === 'view' && message.view.question ? [message.view.question.text] : []
    })
    expect(asked.length).toBeGreaterThan(0)
    expect(asked).not.toContain(text)
  })

  it('[BACK-08] a restart during a reveal keeps points, corrections and flags', async ({ expect }) => {
    const rules = mergeRules({ phases: { reveal: 3 } }, quick)
    const { host, folder, phones, restart } = await gather(['Ana', 'Bob'], {}, rules)
    const [ana, bob] = phones
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    ana.client.answer(good(ana.player!))
    bob.client.answer({ mode: 'pass' })
    await host.phase('reveal')
    host.admin({ do: 'adjust', id: bob.player!.me.id, by: 70 })
    host.admin({ do: 'flag', reason: 'ambiguous' })
    await until(() => host.host!.flag!.done && scoresOf(host)['Bob'] === 70, 'corrected')
    const { text } = host.host!.question!

    await restart()
    const all = [host, ...phones]
    await until(() => all.every(({ client }) => !client.online), 'server gone')
    await until(() => all.every(({ client }) => client.online), 'all back')
    expect(host.host).toMatchObject({ phase: 'reveal', question: { text }, flag: { text, done: true } })
    expect(host.host!.paused).not.toBeNull()
    expect(scoresOf(host)).toEqual({ Ana: 150, Bob: 70 })
    expect(ana.player!.result).toMatchObject({ verdict: 'right', points: 150 })
    expect(review(folder).flags).toMatchObject([{ reason: 'ambiguous' }])

    host.admin({ do: 'resume' })
    await Promise.all(phones.map((phone) => phone.opened()))
    for (const phone of phones) phone.client.answer({ mode: 'pass' })
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Ana: 150, Bob: 70 })
  })
})

describe.concurrent('the summary of the game', () => {
  it('[RECAP-15] each phone only receives what concerns it, the game once closed too', async ({
    expect,
  }) => {
    const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay'] as const
    // The time to buy, before the next question.
    const rules = mergeRules({ phases: { reveal: 3 } }, quick)
    const over: Partial<Settings> = { teams: true, actions: true, kinds: ['risk'] }
    const { host, phones } = await gather(nicks, over, rules)
    const [ana, bob, cleo, dan, eve, fay] = phones
    await team('Reds', ana, bob)
    await team('Blues', cleo, dan)
    host.admin({ do: 'start' })
    const answer = async (right: Screen[]) => {
      await Promise.all(phones.map((phone) => phone.opened()))
      for (const phone of phones) {
        const given: Answer = right.includes(phone) ? good(phone.player!) : { mode: 'pass' }
        phone.client.answer(given)
      }
      await host.phase('reveal')
    }
    await answer([ana, bob, cleo, eve])
    await until(() => ana.player!.offer !== null, 'the offer')
    ana.client.send({ type: 'action', do: 'double' })
    await until(() => bob.player!.bought !== null, 'bought')
    eve.client.send({ type: 'action', do: 'double' })
    await until(() => eve.player!.bought !== null, 'bought by a lone player')
    await answer([bob, cleo, eve])
    await Promise.all(phones.map((phone) => phone.phase('podium')))

    const reds = ana.player!.recap!.team!
    expect(bob.player!.recap!.team).toEqual(reds)
    expect(reds.mates.map(({ nick, right }) => [nick, right])).toEqual([['Ana', 1], ['Bob', 2]])
    const bought = (phone: Screen) => phone.player!.recap!.actions.map(({ team }) => team.name)
    expect(phones.map(bought)).toEqual([['Reds'], ['Reds'], [], [], ['Eve'], []])
    const blues = cleo.player!.recap!.team!
    expect(dan.player!.recap!.team).toEqual(blues)
    expect(blues.mates.map(({ nick }) => nick)).toEqual(['Cleo', 'Dan'])
    for (const alone of [eve, fay]) expect(alone.player!.recap!.team).toBeNull()

    host.admin({ do: 'close' })
    await Promise.all(phones.map((phone) => phone.phase('closed')))
    await host.phase('closed')
    expect(host.host!.recap).toMatchObject({ questions: 2, answers: 7 })
    expect(ana.player!.recap!.team).toEqual(reds)
    // Every message, and not only the last one.
    for (const phone of phones) {
      for (const message of phone.messages()) {
        if (message.type !== 'view' || message.view.role !== 'player') continue
        const { phase, recap, me } = message.view
        if (phase !== 'podium' && phase !== 'closed') expect(recap).toBeNull()
        else {
          const mates = recap!.team?.mates.map(({ nick }) => nick)
          expect(mates).toEqual(me.team?.members)
        }
      }
    }
  })
})

describe.concurrent('bad network', () => {
  it('[NET-01] [SEC-01] plays a full game with 20 players, some of them on a bad network', async ({
    expect,
  }) => {
    const over = { rounds: everyKind.length, kinds: everyKind } satisfies Partial<Settings>
    const { folder, host, port, code } = await gather([], over)
    const players = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        // 150 ms each way.
        const bad = i % 3 === 0
        const screen = new Screen(port, code, bad ? { delay: 150, loss: 0.05 } : { delay: 10 })
        await screen.join(`P${i}`)
        screen.autoplay(
          (view) => (i % 5 === 4 ? { mode: 'pass' } : good(view)),
          () => 100 + Math.random() * 800,
        )
        screen.leavesVotes()
        return screen
      }),
    )
    // The main screen says that it has the music and the pictures.
    host.onChange = () => {
      const { track, picture, phase } = host.host!
      const waited = track ?? picture
      if (waited && phase === 'loading') host.client.send({ type: 'track', question: waited.id, ok: true })
    }
    host.admin({ do: 'start' })
    // Twenty-one questions: about 65 s when nothing is late.
    await host.phase('podium', 120_000)
    await Promise.all(players.map((player) => player.phase('podium')))

    const { standings } = host.host!
    expect(standings.map(({ rank }) => rank)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    const name = ({ kind, text }: QuestionView) => `${kind} ${text}`
    for (const [i, screen] of players.entries()) {
      const { score, rank } = screen.player!.me
      const mine = standings.find((standing) => standing.name === `P${i}`)!
      expect({ score, rank }).toEqual({ score: mine.score, rank: mine.rank })
      const acknowledged = new Set<string>()
      const points = new Map<string, number>()
      for (const message of screen.messages()) {
        if (message.type !== 'view' || message.view.role !== 'player') continue
        const { phase, question, answer, result } = message.view
        if (!question || !answer) continue
        acknowledged.add(name(question))
        if (phase !== 'reveal') continue
        points.set(name(question), result!.points)
        expect(result!.verdict).toBe(i % 5 === 4 ? 'none' : 'right')
      }
      // Two, two, three for the ladder, then one of each other kind: all counted, none twice.
      expect(acknowledged.size).toBe(21)
      expect([...points.keys()].sort()).toEqual([...acknowledged].sort())
      expect(total([...points.values()])).toBe(score)
      if (i % 5 === 4) expect(score).toBe(0)
      else expect(score).toBeGreaterThan(350)
    }
    const { stats } = review(folder)
    // Without the sudoku nor the letters.
    expect(stats).toHaveLength(19)
    expect(total(stats.map(({ right }) => Number(right)))).toBe(16 * 19)

    // What the phones and the main screen were told before each reveal. "Why" is the explanation, whole:
    // three letters alone are sometimes found in the random key of a player.
    const known = ['id', 'kind', 'theme', 'text', 'limit', 'choices', 'two', 'typed', 'hints']
    known.push('unit', 'clue', 'items', 'direction', 'givens', 'letter', 'categories', 'song', 'steps', 'each', 'shows')
    const harmless = (question: QuestionView | null) => {
      for (const key of Object.keys(question ?? {})) expect(known).toContain(key)
      if (question?.items) expect(question.items).not.toEqual(question.items.toSorted())
      if (question?.givens) expect(question.givens.filter((n) => n === 0)).toHaveLength(10)
    }
    const kinds = new Set<string>()
    for (const [i, text] of players.flatMap(({ heard }) => heard).entries()) {
      const message = JSON.parse(text) as ServerMessage
      if (message.type === 'prepare') harmless(message.question)
      if (message.type === 'view') {
        const { view } = message
        if (view.phase === 'reveal') continue
        harmless(view.question)
        if (view.question) kinds.add(view.question.kind)
        expect(view.solution, `message ${i}`).toBeNull()
        expect((view as PlayerView).result).toBeNull()
      }
      expect(text).not.toMatch(/Duna"|Napoléon|Eiffel|wikimedia|CC BY|"Why"|explanation|accept|wrong|kilos|solution":\{/)
      expect(text).not.toMatch(/tolerance|sudoku\/|youtube|"track"/)
      // The intruder of a list, an answer of a chain: but for what this phone has typed itself.
      const { answer: _, ...others } = message.type === 'view' ? (message.view as PlayerView) : {}
      const told = message.type === 'view' ? others : message
      expect(JSON.stringify(told)).not.toMatch(/intruder|fits|Monday|Paris/)
    }
    expect([...kinds].sort()).toEqual([...everyKind].sort())
    let risky = 0
    for (const text of host.heard) {
      const message = JSON.parse(text) as ServerMessage
      if (message.type !== 'view' || message.view.phase === 'reveal') continue
      const view = message.view as HostView
      harmless(view.question)
      expect(view.solution).toBeNull()
      expect(view.spread).toBeNull()
      if (view.question?.kind === 'risk') {
        risky++
        expect(view.question.choices).toBeUndefined()
        expect(view.question.two).toBeUndefined()
      }
      // Everybody sees the four choices of the ladder.
      const shown = view.question?.kind === 'ladder' ? text.replace(/"choices":\[.*?\]/, '') : text
      expect(shown).not.toMatch(/Danube|Duna|Rhin|Elbe|Oder|Napoléon|Eiffel|CC BY|"Why"|kilos|sudoku\//)
    }
    expect(risky).toBeGreaterThan(0)

    const secrets = players.map(({ key, player }) => [key!, player!.me.recovery])
    for (const [i, { heard }] of players.entries()) {
      const all = heard.join()
      for (const secret of secrets[i]!) expect(all.includes(secret)).toBe(true)
      const others = secrets.flatMap((pair, j) => (j === i ? [] : pair))
      expect(others.filter((secret) => all.includes(secret))).toEqual([])
    }
  }, 150_000)

  it('[MINI-18] mini-games: nothing leaks, and only the main screen follows them', async ({ expect }) => {
    const rules = mergeRules(
      {
        phases: { intro: 0.1, reading: 0.3, reveal: 0.3, ranking: 0.1 },
        kinds: { truefalse: { questions: 2, limit: 10 } },
        minigames: { limits: Object.fromEntries(miniGames.map((game) => [game, 20])) },
      },
      quick,
    )
    const over = { rounds: 11, kinds: ['truefalse'], games: true, teams: true } satisfies Partial<Settings>
    const { host, phones } = await gather(['Ana', 'Abe', 'Bob'], over, rules)
    const [ana, abe, bob] = phones
    await team('Reds', ana, abe)
    const play = (view: PlayerView): number[] => view.question!.puzzle!.flatMap(rightAnswers)
    for (const phone of phones) {
      phone.autoplay(
        (view) => (view.interlude ? null : good(view)),
        () => 0,
      )
    }
    host.admin({ do: 'start' })
    const seen: string[] = []
    const done = (name: string) => host.host!.race?.sides.find((side) => side.name === name)?.done
    while (seen.length < miniGames.length) {
      await until(
        () => host.host!.phase === 'question' && !!host.host!.interlude && !seen.includes(host.host!.interlude.game),
        `mini-game ${seen.length + 1}`,
      )
      const { game } = host.host!.interlude!
      seen.push(game)
      await Promise.all(phones.map((phone) => phone.opened()))
      const { id, puzzle, givens } = ana.player!.question!
      const total = givens
        ? givens.filter((n) => n === 0).length
        : puzzle!.reduce((sum, item) => sum + slotsOf(item), 0)
      expect(host.host!.race!.total).toBe(total)
      const say = (phone: Screen, count: number) =>
        phone.client.send({ type: 'progress', question: id, done: count })
      say(ana, 1)
      await until(() => done('Reds') === 1, `${game}: one answer`)
      say(abe, 2)
      await until(() => done('Reds') === 2, `${game}: the most advanced speaks`)
      say(bob, 1000)
      await until(() => done('Bob') === total, `${game}: never more than there are`)
      for (const { points } of host.host!.race!.sides) expect(points).toBeNull()
      ana.client.answer(good(ana.player!, play))
      abe.client.answer({ mode: 'pass' })
      bob.client.answer({ mode: 'pass' })
      await until(() => host.host!.phase === 'reveal', `${game}: reveal`)
      const { race, solution } = host.host!
      expect(race!.sides.map(({ name, done }) => [name, done])).toEqual([
        ['Reds', total],
        ['Bob', 0],
      ])
      expect(race!.sides[0]!.points).toBeGreaterThanOrEqual(100)
      expect(solution!.play ?? solution!.grid).toBeTruthy()
    }
    expect(seen.sort()).toEqual([...miniGames].sort())

    let shown = 0
    for (const text of phones.flatMap(({ heard }) => heard)) {
      expect(text).not.toMatch(/mini\/|sudoku\/|seed|"race"/)
      const message = JSON.parse(text) as ServerMessage
      const question = message.type === 'prepare' ? message.question : null
      if (question?.puzzle) {
        shown++
        const known = ['id', 'kind', 'theme', 'text', 'limit', 'puzzle']
        for (const key of Object.keys(question)) expect(known).toContain(key)
        expect(JSON.stringify(question)).not.toMatch(/"right"|"play"|answer|solution/)
      }
      if (message.type === 'view' && message.view.phase !== 'reveal') expect(message.view.solution).toBeNull()
    }
    expect(shown).toBeGreaterThanOrEqual(27)
    for (const text of host.heard) expect(text).not.toMatch(/mini\/\w+\/|sudoku\//)
  }, 90_000)

  it('[DUEL-22] a duel: nothing leaks, and only the main screen knows who has answered', async ({ expect }) => {
    // The admin goes on: nothing depends on how fast the computer is.
    const rules = mergeRules(
      {
        phases: { intro: 0.1, reveal: 30, ranking: 30 },
        kinds: { truefalse: { questions: 1 }, risk: { limit: 30 } },
        duel: { choice: 30, shown: 0.1 },
      },
      quick,
    )
    const over = { rounds: 2, kinds: ['truefalse'], duels: true } satisfies Partial<Settings>
    const { host, phones } = await gather(['Ana', 'Bob', 'Cleo'], over, rules)
    const [ana, bob, cleo] = phones
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    ana.client.answer({ mode: 'bool', value: false })
    for (const phone of [bob, cleo]) phone.client.answer({ mode: 'bool', value: true })
    await host.phase('reveal')
    host.admin({ do: 'next' })
    await until(() => !!ana.player!.rivals, 'the last one can ask for a duel')
    const side = (phone: Screen) => phone.player!.me.side
    bob.client.send({ type: 'duel', do: 'ask', target: side(ana) })
    await until(() => bob.errors.length > 0, 'the refusal')
    expect(bob.errors).toEqual(['duel-refused'])
    ana.client.send({ type: 'duel', do: 'ask', target: side(bob) })
    await until(() => [host, ...phones].every(({ client }) => client.view!.duel), 'the duel is everywhere')
    host.admin({ do: 'next' })
    await until(() => (ana.player!.duel?.options.length ?? 0) > 1, 'the themes')
    const [first, second] = ana.player!.duel!.options
    // The messages of a phone arrive in their order: the next one shows that these changed nothing.
    bob.client.send({ type: 'duel', do: 'theme', theme: first! })
    bob.client.send({ type: 'duel', do: 'ask', target: side(cleo) })
    await until(() => bob.errors.length > 1, 'the second refusal')
    expect(host.host!.duel).toMatchObject({ theme: null, opponent: { name: 'Bob' } })
    ana.client.send({ type: 'duel', do: 'theme', theme: second! })
    await until(() => host.host!.duel!.theme === second, 'the theme')
    await Promise.all(phones.map((phone) => phone.opened()))
    const answered = () => host.host!.duel?.answered
    expect(answered()).toEqual({ challenger: false, opponent: false })
    const wrong = ana.player!.question!.choices!.indexOf('Rhin')
    ana.client.answer({ mode: 'four', choice: wrong })
    await until(() => answered()?.challenger === true, 'the first one has answered')
    expect(answered()).toEqual({ challenger: true, opponent: false })
    bob.client.answer(good(bob.player!))
    await until(() => answered()?.opponent === true, 'the second one has answered')
    cleo.client.answer({ mode: 'pass' })
    const done = ({ client }: Screen) => client.view!.phase === 'reveal' && client.view!.duel !== null
    await until(() => [host, ...phones].every(done), 'the reveal is everywhere')
    for (const { client } of [host, ...phones]) expect(client.view!.duel!.winner).toBe('opponent')

    let questions = 0
    for (const phone of phones) {
      for (const message of phone.messages()) {
        if (message.type === 'prepare' && message.question?.kind === 'duel') {
          questions++
          const { id, kind, theme, text, limit, choices, ...others } = message.question
          expect(choices).toHaveLength(4)
          expect(others).toEqual({})
        }
        if (message.type !== 'view' || message.view.phase === 'reveal' || !message.view.duel) continue
        expect(message.view.solution).toBeNull()
        expect(JSON.stringify(message.view.duel)).not.toMatch(/answered|winner/)
      }
    }
    expect(questions).toBeGreaterThanOrEqual(3)
    for (const message of host.messages()) {
      if (message.type !== 'view' || message.view.phase === 'reveal' || !message.view.duel) continue
      expect(message.view.solution).toBeNull()
      expect(JSON.stringify(message.view)).not.toMatch(/winner|verdict/)
    }
  })

  it('[FLOW-32] only the last one chooses the next round, among those offered', async ({ expect }) => {
    const rules = mergeRules({ phases: { intro: 30, ranking: 30 } }, quick)
    // A single theme: there is a round to choose, whatever the order.
    const over = { rounds: 3, kinds: ['truefalse', 'flags', 'estimate'], themes: ['one'] } satisfies Partial<Settings>
    const { host, phones } = await gather(['Ana', 'Bob', 'Cleo'], over, rules)
    host.admin({ do: 'start' })
    await host.phase('intro')
    while (host.host!.phase !== 'ranking') {
      const { phase } = host.host!
      host.admin({ do: 'next' })
      await until(() => host.host!.phase !== phase, 'the next phase')
    }
    await until(() => phones.every((phone) => phone.player!.roundChoice), 'the rounds to choose')
    const { chooser, options } = host.host!.roundChoice!
    const last = phones.find((phone) => phone.player!.me.side === chooser)!
    const other = phones.find((phone) => phone !== last)!
    const plan = host.host!.plan
    other.client.send({ type: 'round', kind: options[1]! })
    last.client.send({ type: 'round', kind: host.host!.round!.kind })
    last.client.send({ type: 'theme', theme: 'one' })
    // The messages of a phone arrive in their order: this one shows that the others changed nothing.
    for (const phone of [other, last]) {
      phone.client.send({ type: 'go', page: host.host!.ready!.page, on: true })
      await until(() => host.host!.people.find(({ id }) => id === phone.player!.me.id)!.ready, 'ready')
    }
    // What fits no message closes the connection, which comes back.
    last.client.send({ type: 'round', kind: 'nothing' } as unknown as ClientMessage)
    await until(() => !last.client.online, 'the refusal')
    await until(() => last.client.online && last.player!.phase === 'ranking', 'its return')
    expect(host.host).toMatchObject({ plan, roundChoice: { options, chosen: null }, themeChoice: null })
    last.client.send({ type: 'round', kind: options[1]! })
    await until(() => [host, ...phones].every(({ client }) => client.view!.roundChoice!.chosen === options[1]), 'the round')
    expect(host.host!.nextKind).toBe(options[1])
    expect(last.errors).toEqual([])
  })

  it('[TOKEN-13] a token is placed by a phone, during an intro only', async ({ expect }) => {
    const rules = mergeRules({ phases: { intro: 30 }, kinds: { truefalse: { limit: 30 } } }, quick)
    const { host, phones } = await gather(['Ana', 'Bob'], { kinds: ['truefalse'], tokens: true }, rules)
    const [ana, bob] = phones
    host.admin({ do: 'start' })
    await until(() => !!ana.player!.token?.open, 'the intro')
    for (const on of ['yes', undefined]) ana.client.send({ type: 'token', on } as never)
    host.client.send({ type: 'token', on: true })
    ana.client.send({ type: 'token', on: true })
    await until(() => ana.player!.token!.by === 'Ana', 'the token')
    expect(ana.player!.token).toMatchObject({ left: 2, own: true })
    host.admin({ do: 'next' })
    await bob.opened()
    bob.client.send({ type: 'token', on: true })
    await until(() => bob.errors.length > 0, 'the refusal')
    expect(bob.errors).toEqual(['token-refused'])
    expect(bob.player!.token).toMatchObject({ left: 3, by: null })
    for (const screen of [host, bob]) {
      for (const message of screen.messages()) {
        if (message.type !== 'view') continue
        expect(JSON.stringify(message.view)).not.toContain('"by":"Ana"')
        expect(message.view).toMatchObject(message.view.role === 'host' ? { tokens: [] } : { token: {} })
      }
    }
  })

  it('[SEC-01] the place of the right answer says nothing', async ({ expect }) => {
    const rules = mergeRules({ kinds: { risk: { questions: 40 } } }, quick)
    const library = testLibrary(40)
    const { host, phones } = await gather(['Ana'], { rounds: 3 }, rules, { library })
    host.onChange = () => {
      if (host.host!.phase !== 'podium') host.admin({ do: 'next' })
    }
    host.admin({ do: 'start' })
    await phones[0].phase('podium')
    const asked = new Map<number, { choices: string[]; two: number[] }>()
    for (const message of phones[0].messages()) {
      if (message.type !== 'prepare' && message.type !== 'view') continue
      const question = message.type === 'prepare' ? message.question : message.view.question
      if (!question?.two) continue
      const { id, choices, two } = question as Required<QuestionView>
      expect(asked.get(id) ?? { choices, two }).toEqual({ choices, two })
      asked.set(id, { choices, two })
    }
    const all = [...asked.values()]
    expect(all).toHaveLength(120)
    const places = (list: number[]) => [...new Set(list)].sort()
    expect(places(all.map(({ choices }) => choices.indexOf('Danube')))).toEqual([0, 1, 2, 3])
    const inTwo = all.map(({ choices, two }) => two.indexOf(choices.indexOf('Danube')))
    expect(places(inTwo)).toEqual([0, 1])
  })

  it('[BAC-17] nobody is told whose words these are, nor which ones are known', async ({ expect }) => {
    const over = { kinds: ['letters'] } satisfies Partial<Settings>
    const rules = mergeRules({ kinds: { letters: { questions: 1 } } }, quick)
    const { host, phones } = await gather(['Ana', 'Bob', 'Cleo'], over, rules)
    // For each phone, words that nobody else writes.
    const list = (view: PlayerView, i: number) =>
      Array.from({ length: 5 }, (_, n) => `${view.question!.letter}oo${'xyz'[i]!.repeat(3)}${'abcde'[n]!.repeat(3)}`)
    const written = phones.map(() => [] as string[])
    phones.forEach((phone, i) => {
      phone.autoplay((view) => {
        written[i] = list(view, i)
        return { mode: 'words', words: written[i]! }
      }, () => 50 * i)
    })
    host.admin({ do: 'start' })
    await host.phase('vote')
    for (const [i, phone] of phones.entries()) {
      await phone.phase('vote')
      const { vote, question, answer } = phone.player!
      expect(vote!.own.map(({ text }) => text).toSorted()).toEqual(written[i]!.toSorted())
      expect(answer).toEqual({ mode: 'words', words: written[i] })
      // All those of the two others.
      expect(vote!.words).toHaveLength(10)
      expect(vote!.words.map(({ text }) => text).toSorted()).toEqual(
        written.filter((_, other) => other !== i).flat().toSorted(),
      )
      for (const word of vote!.words) {
        expect(Object.keys(word).toSorted()).toEqual(['category', 'id', 'said', 'text'])
        phone.client.send({ type: 'vote', question: question!.id, word: word.id, ok: i > 0 })
      }
    }
    await host.phase('reveal')
    // Ana finds nothing valid, but the other voter does: a tie.
    expect(host.host!.found!.flatMap(({ refused }) => refused)).toEqual([])
    await host.phase('podium')
    for (const [i, screen] of [...phones, host].entries()) {
      for (const message of screen.messages()) {
        if (message.type !== 'view' || message.view.phase === 'reveal') continue
        const { view } = message
        if (view.phase !== 'vote') {
          const others = written.filter((_, other) => other !== i).flat()
          for (const word of others) expect(JSON.stringify(view)).not.toContain(word)
          continue
        }
        const { question, ...rest } = view
        const told = view.role === 'host' ? view.doubts : view.vote
        for (const nick of ['Ana', 'Bob', 'Cleo']) expect(JSON.stringify(told)).not.toContain(nick)
        expect(JSON.stringify(rest)).not.toMatch(/"(?:by|state|known|doubtful|ballots)"/)
        expect(Object.keys(question!).toSorted()).toEqual(
          ['categories', 'id', 'kind', 'letter', 'limit', 'text', 'theme'],
        )
      }
    }
  })

  it('[NET-02] an answer on its way when the admin pauses is kept', async ({ expect }) => {
    const { host, port, code } = await gather([])
    const phone = new Screen(port, code, { delay: 400 })
    await phone.join('Ana')
    host.admin({ do: 'start' })
    await phone.opened()
    phone.client.answer(good(phone.player!))
    host.admin({ do: 'pause' })
    await until(() => host.host!.paused !== null, 'paused')
    expect(host.host).toMatchObject({ phase: 'question', answered: 0 })
    await until(() => host.host!.answered === 1, 'answer received')
    expect(host.host!.paused).toEqual({ resumeAt: null, auto: false })
    await until(() => phone.player!.paused !== null && phone.player!.answer !== null, 'kept')
    host.admin({ do: 'resume' })
    await host.phase('reveal')
    expect(scoresOf(host)).toEqual({ Ana: 150 })
  })
})

describe.concurrent('rising ladder', () => {
  const ladder = { kinds: ['ladder'] } satisfies Partial<Settings>

  it('[LADDER-13] nobody is told of a lifeline', async ({ expect }) => {
    const { host, phones } = await gather(['Ana', 'Bob'], ladder)
    const [ana, bob] = phones
    host.admin({ do: 'start' })
    await ana.opened()
    const { id } = ana.player!.question!
    const target = bob.player!.me.side
    ana.client.send({ type: 'lifeline', question: id, do: 'peek', target })
    await until(() => ana.player!.climb!.peek !== null, 'Ana peeks')
    ana.client.send({ type: 'lifeline', question: id, do: 'room' })
    ana.client.send({ type: 'lifeline', question: id, do: 'fifty' })
    await until(() => ana.player!.climb!.two !== null, 'Ana uses the others')
    bob.client.answer(good(bob.player!))
    await until(() => typeof ana.player!.climb!.peek!.saw === 'number', 'Ana sees it')
    ana.client.answer(good(ana.player!))
    for (const phone of phones) phone.autoplay(good, () => 20)
    await host.phase('podium')
    await bob.phase('podium')

    const told = /"used":true|"peek":\{|"room":\{|"two":\[|"targets":\[\{.*"Bob"/
    expect(ana.heard.join('\n')).toMatch(told)
    for (const text of [...bob.heard, ...host.heard]) expect(text).not.toMatch(told)
    for (const message of bob.messages()) {
      if (message.type !== 'view') continue
      const { climb, question } = message.view as PlayerView
      expect(climb?.lifelines.filter(({ used }) => used) ?? []).toEqual([])
      expect(question?.limit ?? 4).toBe(4)
    }
    for (const message of host.messages()) {
      if (message.type === 'view') expect(JSON.stringify(message.view)).not.toMatch(/lifeline|"used"/)
    }
  })

  it('[LADDER-32] a lifeline tapped just before the limit', async ({ expect }) => {
    const { host, port, code, phones } = await gather(['Bob'], ladder)
    const ana = new Screen(port, code, { delay: 500 })
    await ana.join('Ana')
    host.admin({ do: 'start' })
    await ana.opened()
    const { id } = ana.player!.question!
    phones[0].client.answer(good(phones[0].player!))
    // Accepted at 3.75 s; the phone gives up at 4 s, just before it is told, at 4.25 s.
    await wait(3250)
    ana.client.send({ type: 'lifeline', question: id, do: 'peek', target: phones[0].player!.me.side })
    await until(() => ana.client.pending !== null, 'the phone has given up')
    await until(() => ana.player!.climb!.peek !== null, 'the lifeline is there')
    expect(ana.player!.question!.limit).toBe(7)
    await until(() => ana.client.open, 'answers open again')
    await wait(800)
    expect(host.host!.phase).toBe('question')
    ana.client.answer(good(ana.player!))
    await host.phase('reveal')
    await ana.phase('reveal')
    expect(ana.player!.climb).toMatchObject({ left: null, now: 50 })
  })
})

describe.concurrent('a removed choice', () => {
  it('[LADDER-36] is not kept by the phone', async ({ expect }) => {
    const { host, port, code } = await gather(['Bob'], { kinds: ['ladder'] })
    const ana = new Screen(port, code, { delay: 300 })
    await ana.join('Ana')
    host.admin({ do: 'start' })
    await ana.opened()
    const { id, choices } = ana.player!.question!
    ana.client.send({ type: 'lifeline', question: id, do: 'fifty' })
    ana.client.answer({ mode: 'four', choice: choices!.indexOf('Elbe') })
    expect(ana.client.answered).not.toBeNull()
    await until(() => ana.player!.climb!.two !== null, 'the choices are removed')
    expect(ana.client.answered).toBeNull()
    ana.client.answer(good(ana.player!))
    await ana.phase('reveal')
    expect(ana.player!.climb).toMatchObject({ left: null, now: 50 })
  })
})

describe.concurrent('what the team has answered', () => {
  it('[TEAM-20] an answer is sent to the team-mates who have answered, to nobody else', async ({ expect }) => {
    const rules = mergeRules({ kinds: { risk: { questions: 1, limit: 15 } } }, quick)
    const nicks = ['Ana', 'Bob', 'Cleo', 'Eve', 'Fay', 'Gus'] as const
    const { host, phones } = await gather(nicks, { teams: true }, rules)
    const [ana, bob, cleo, eve, fay, gus] = phones
    await team('Reds', ana, bob, cleo)
    await team('Blues', eve, fay)
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    for (const phone of [ana, eve, gus]) phone.client.answer({ mode: 'pass' })
    await until(() => host.host!.answered === 3, 'three answers')
    await until(() => [ana, eve, gus].every(({ player }) => player!.answer), 'acknowledged')
    await wait(100)
    const marks = phones.map(({ heard }) => heard.length)
    const views = () =>
      phones.map((phone, i) =>
        phone.messages().slice(marks[i]!).filter(({ type }) => type === 'view').length,
      )
    expect(ana.player!.mates).toEqual([
      { nick: 'Bob', did: 'waiting', answer: null },
      { nick: 'Cleo', did: 'waiting', answer: null },
    ])

    const answer: Answer = { mode: 'typed', text: 'Volga' }
    bob.client.answer(answer)
    await until(() => ana.player!.mates![0]!.did === 'answered', 'Ana sees it')
    await until(() => host.host!.answered === 4, 'the main screen counts it')
    await wait(200)
    expect(ana.player!.mates![0]).toEqual({ nick: 'Bob', did: 'answered', answer })
    expect(bob.player!.mates![0]).toEqual({ nick: 'Ana', did: 'passed', answer: null })
    expect(views()).toEqual([1, 1, 0, 0, 0, 0])
    for (const screen of [host, cleo, eve, fay, gus]) {
      expect(screen.heard.join()).not.toContain('Volga')
    }
    expect(cleo.player!.mates).toBeNull()
  })
})

describe.concurrent('the votes of a team', () => {
  it('[VOTE-12] a phone reloaded after its vote, and another one before', async ({ expect }) => {
    const rules = mergeRules({ kinds: { truefalse: { questions: 1, limit: 15 } } }, quick)
    const settings = { kinds: ['truefalse'], teams: true } satisfies Partial<Settings>
    const { host, port, code, phones } = await gather(['Ana', 'Bob', 'Cleo'], settings, rules)
    const [ana, bob, cleo] = phones
    await team('Reds', ana, bob, cleo)
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    const vote = (value: boolean): Answer => ({ mode: 'bool', value })
    ana.client.answer(vote(false))
    bob.client.answer(vote(true))
    await until(() => ana.player!.mates?.[0]?.did === 'answered', 'Ana sees the vote of Bob')

    const reload = async (phone: Screen) => {
      phone.client.stop()
      const again = new Screen(port, code, { delay: 5 })
      again.key = phone.key
      await until(() => again.player?.phase === 'question', 'back in the question')
      return again
    }
    const [first, second] = [await reload(ana), await reload(cleo)]
    expect(first.player!.answer).toEqual(vote(false))
    expect(first.player!.mates).toMatchObject([
      { nick: 'Bob', did: 'answered', answer: vote(true) },
      { nick: 'Cleo', did: 'waiting' },
    ])
    first.client.answer(vote(true))
    first.client.send({ type: 'answer', question: first.player!.question!.id, answer: vote(true), seconds: 1 })
    expect(second.player).toMatchObject({ answer: null, mates: null })
    expect(second.heard.join()).not.toMatch(/"value":(true|false)/)
    await until(() => second.client.open, 'Cleo can vote')
    second.client.answer(vote(false))
    await host.phase('reveal')
    await second.phase('reveal')
    expect(second.player!.result!.decided).toEqual(vote(false))
    expect(host.host!.spread!.choices.map(({ count }) => count)).toEqual([1, 2])
  })
})

describe.concurrent('actions', () => {
  const nicks = ['Ana', 'Abe', 'Bob', 'Bea', 'Gus', 'Gil'] as const

  /** Reds, Blues and Greens at 300, 200 and 100, at the reveal of the first question. */
  async function three(questions: number) {
    const rules = mergeRules({ phases: { reveal: 2.5 }, kinds: { risk: { questions } } }, quick)
    const game = await gather(nicks, { teams: true, actions: true }, rules)
    const { host, phones } = game
    const [ana, abe, bob, bea, gus, gil] = phones
    const ids = {
      Reds: await team('Reds', ana, abe),
      Blues: await team('Blues', bob, bea),
      Greens: await team('Greens', gus, gil),
    }
    const pass = (): Answer => ({ mode: 'pass' })
    for (const phone of phones) phone.autoplay(pass, () => 20)
    host.admin({ do: 'start' })
    await host.phase('reveal')
    host.admin({ do: 'adjust', id: ids.Reds, by: 300 })
    host.admin({ do: 'adjust', id: ids.Blues, by: 200 })
    host.admin({ do: 'adjust', id: ids.Greens, by: 100 })
    const wanted = [300, 300, 200, 200, 100, 100]
    const ready = () => phones.every(({ player }, i) => player!.me.score === wanted[i])
    await until(ready, 'the scores are everywhere')
    return { ...game, ids }
  }
  const reveal = (host: Screen, question: number) =>
    until(() => {
      const { phase, progress } = host.host!
      return phase === 'reveal' && progress!.index === question
    }, `reveal of question ${question}`)

  it('[ACTION-17] nobody else is told of an action before the reveal', async ({ expect }) => {
    const { host, phones, ids } = await three(2)
    const [ana, abe, bob, bea, gus, gil] = phones
    const others = [host, ana, abe, gus, gil]
    const first = host.host!.progress!.index
    await until(() => host.host!.standings.at(-1)!.score === 100, 'the main screen is up to date')
    for (const phone of [ana, bob, gus]) phone.autoplay(good, () => 20)
    const marks = [host, ...phones].map(({ heard }) => heard.length)
    const known = others.map((screen) => structuredClone(screen.client.view!))

    bob.client.send({ type: 'action', do: 'steal', target: ids.Reds })
    const blues = () => [bob.player!.bought, bea.player!.bought]
    await until(() => blues().every(Boolean), 'both Blues see it')
    const reds = { id: ids.Reds, name: 'Reds', members: ['Ana', 'Abe'] }
    const seen = { do: 'steal', target: reds, by: 'Bob' }
    expect(blues()).toMatchObject([seen, seen])
    await bea.opened()
    expect(blues()).toMatchObject([seen, seen])
    await reveal(host, first + 1)
    const done = () => phones.every(({ player }) => (player!.actions?.length ?? 0) > 0)
    await until(done, 'the reveal is everywhere')

    /** Everything received since the tap, up to the reveal of its question. */
    const since = (screen: Screen) => {
      const messages = screen.messages().slice(marks[[host, ...phones].indexOf(screen)]!)
      const end = messages.findIndex((message) => {
        if (message.type !== 'view') return false
        const { phase, progress } = message.view
        return phase === 'reveal' && progress!.index === first + 1
      })
      expect(end).toBeGreaterThan(0)
      return messages.slice(0, end)
    }
    const viewsOf = (screen: Screen) =>
      since(screen).flatMap((message) => (message.type === 'view' ? [message.view] : []))
    for (const [i, screen] of others.entries()) {
      expect(JSON.stringify(since(screen))).not.toMatch(/"do":|"steal"|"by":/)
      const views = viewsOf(screen)
      expect(views.map(({ phase }) => phase)).toContain('question')
      for (const received of views) {
        // During the same reveal, nothing at all has changed on the other screens.
        if (received.phase === 'reveal') expect(received).toEqual(known[i])
        expect(received.actions ?? []).toEqual([])
        if (received.role === 'player') {
          const { me, bought, freeAction } = received
          expect({ bought, freeAction }).toEqual({ bought: null, freeAction: false })
          expect(me.score).toBe((known[i] as PlayerView).me.score)
        } else {
          const lines = received.standings.map(({ name, score }) => [name, score])
          expect(lines).toEqual([['Reds', 300], ['Blues', 200], ['Greens', 100]])
        }
      }
    }
    // The score of the Blues does not go down before the reveal either.
    for (const phone of [bob, bea]) {
      for (const received of viewsOf(phone)) expect((received as PlayerView).me.score).toBe(200)
    }

    // The three teams were right within two seconds: 150 points each.
    expect(scoresOf(host)).toEqual({ Reds: 375, Blues: 425, Greens: 250 })
    for (const { view } of [host, ...phones].map(({ client }) => client)) {
      expect(view!.actions).toMatchObject([
        { do: 'steal', team: { name: 'Blues' }, target: { name: 'Reds' }, points: 75 },
      ])
    }
  })

  it('[ACTION-33] taps at the same instant use one action, and one attack per target', async ({
    expect,
  }) => {
    const { host, phones, ids } = await three(3)
    const [, , bob, bea, gus, gil] = phones
    const first = host.host!.progress!.index
    bob.client.send({ type: 'action', do: 'steal', target: ids.Reds })
    bea.client.send({ type: 'action', do: 'double' })
    await until(() => [bob, bea].every(({ player }) => player!.bought), 'bought')
    await wait(100)
    const { bought } = bob.player!
    expect([['Bob', 'steal'], ['Bea', 'double']]).toContainEqual([bought!.by, bought!.do])
    expect(bea.player!.bought).toEqual(bought)
    await reveal(host, first + 1)
    // Nobody answers: nothing moves.
    expect(host.host!.actions).toHaveLength(1)
    expect(scoresOf(host)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
    await until(() => phones.every(({ player }) => player!.offer !== null), 'the offers')

    expect(phones.flatMap(({ errors }) => errors)).toEqual([])
    // Whoever was first in the team, this one has not been used.
    bob.client.send({ type: 'action', do: 'block', target: ids.Reds })
    gus.client.send({ type: 'action', do: 'block', target: ids.Reds })
    const answered = ({ player, errors }: Screen) => player!.bought !== null || errors.length > 0
    await until(() => [bob, gus].every(answered), 'both answered')
    await wait(100)
    const [winner, loser] = bob.player!.bought ? [bob, gus] : [gus, bob]
    expect(winner.player!.bought).toMatchObject({ target: { name: 'Reds' } })
    expect(winner.errors).toEqual([])
    expect(loser.player!.bought).toBeNull()
    expect(loser.errors).toEqual(['target-taken'])
    expect([bea, gil].map(({ player }) => player!.bought !== null)).toEqual([
      winner === bob,
      winner === gus,
    ])
    await reveal(host, first + 2)
    expect(host.host!.actions).toHaveLength(1)
    expect(scoresOf(host)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
  })
})

describe.concurrent('access', () => {
  it('[SEC-02] nothing of the admin works without the key of the game', async ({ expect }) => {
    const rules = mergeRules(
      {
        phases: { reveal: 30 },
        network: { readyWait: 0.1, droppedAfter: 60 },
        kinds: { risk: { limit: 30 } },
      },
      quick,
    )
    const game = await gather(['Ana', 'Bob'], { teams: true }, rules)
    const { app, folder, port, code, key, host, phones } = game
    const [ana, bob] = phones
    await team('Reds', ana, bob)
    const eve = await stranger(port)
    eve.say({ type: 'hello', role: 'player', code })
    eve.say({ type: 'join', nick: 'Eve' })
    await until(() => host.host!.players === 3, 'Eve plays')
    const own = eve.heard.flatMap((message) => (message.type === 'joined' ? [message.key] : []))[0]!
    const other = await create(app)

    const intruders = [eve]
    for (const wrong of ['wrong key', '', own, other.key, `${key}x`]) {
      const intruder = await stranger(port)
      intruder.say({ type: 'hello', role: 'host', code, key: wrong })
      await intruder.settled()
      expect(intruder.heard[0]).toEqual({ type: 'error', code: 'not-admin' })
      intruders.push(intruder)
    }
    const keyless = await stranger(port)
    keyless.say({ type: 'hello', role: 'host', code })
    await until(() => keyless.state.closed !== null, 'no key at all')
    const attack = async () => {
      const before = structuredClone(host.host!)
      const { id } = ana.player!.me
      const commands: AdminAction[] = [
        ...(['pause', 'resume', 'start', 'next', 'skip', 'stop', 'close'] as const).map((it) => ({
          do: it,
        })),
        { do: 'flag', reason: 'wrong' },
        { do: 'adjust', id: ana.player!.me.side, by: 500 },
        { do: 'rename', id, name: 'Hacked' },
        { do: 'move', player: id, team: null },
        { do: 'remove', player: id },
      ]
      for (const { say, settled, state } of intruders) {
        for (const action of commands) say({ type: 'admin', action })
        await settled()
        expect(state.closed).toBeNull()
      }
      await wait(50)
      expect(host.host).toEqual(before)
    }

    await attack()
    host.admin({ do: 'start' })
    await ana.opened()
    await host.phase('question')
    await attack()
    ana.client.answer({ mode: 'typed', text: 'Volga' })
    await until(() => host.host!.answered === 1, 'answered')
    host.admin({ do: 'pause' })
    await until(() => host.host!.paused !== null, 'paused')
    await attack()
    host.admin({ do: 'next' })
    await ana.phase('reveal')
    await attack()
    host.admin({ do: 'stop' })
    await host.phase('podium')
    await attack()

    expect(review(folder)).toMatchObject({ flags: [], claims: [] })
  })

  it('[MUSIC-13] the music of the server is for the main screen alone', async ({ expect }) => {
    const [packs, folder] = [temporary(), temporary()]
    writeFileSync(join(packs, 'themes.json'), '[{"id":"screen","fr":"S","en":"S"}]')
    mkdirSync(join(folder, 'films'))
    for (const name of ['Rocky', 'Alien', 'Vertigo', 'Heat']) {
      writeFileSync(join(folder, `films/${name}.mp3`), `sound of ${name}`)
    }
    const { library } = loadLibrary([packs], folder)
    const over: Partial<Settings> = {
      kinds: ['music'],
      themes: ['screen'],
      packs: ['my-music'],
      ownMusic: true,
    }
    const { app, code, key, host, phones } = await gather(['Ana'], over, quick, { library })
    const ask = async (question: number | string, admin?: string) => {
      const url = `/api/games/${code}/track/${question}`
      const headers = admin ? { 'x-quiz-key': admin } : {}
      const { statusCode, body, headers: about } = await app.http.inject({ url, headers })
      return { statusCode, body, type: about['content-type'] }
    }
    const folderOf = async (paths: unknown, admin = key) => {
      const reply = await app.http.inject({
        method: 'POST',
        url: `/api/games/${code}/tracks`,
        headers: { 'x-quiz-key': admin },
        payload: { paths } as object,
      })
      return reply.statusCode
    }
    expect(await folderOf(['Queen - Flash.mp3'], 'wrong')).toBe(403)
    expect(await folderOf(['Queen - Flash.mp3'])).toBe(200)
    expect(await folderOf(Array(501).fill('Queen - Flash.mp3'))).toBe(400)
    expect(await folderOf([12])).toBe(400)
    expect(await folderOf('Queen - Flash.mp3')).toBe(400)

    host.admin({ do: 'start' })
    await until(() => host.host!.track !== null, 'the track is known')
    const { id, from } = host.host!.track!
    expect(from).toBe('server')
    expect(await folderOf(['Queen - Flash.mp3'])).toBe(409)
    const sound = await ask(id, key)
    expect(sound).toMatchObject({ statusCode: 200, type: 'audio/mpeg' })
    expect(sound.body).toMatch(/^sound of \w+$/)
    for (const admin of ['wrong', phones[0].key!, undefined]) {
      expect((await ask(id, admin)).statusCode).toBe(403)
    }
    for (const other of [id + 1, id - 1, 'x', '../track']) {
      expect((await ask(other, key)).statusCode).toBe(404)
    }
    // A phone cannot speak of the music in the place of the main screen.
    phones[0].client.send({ type: 'track', question: id, ok: true } as never)
    await host.phase('loading')
    await wait(200)
    expect(host.host!.phase).toBe('loading')
    host.client.send({ type: 'track', question: id, ok: true })
    await host.phase('reading')
    for (const text of phones[0].heard) expect(text).not.toMatch(/"track"|\.mp3/)
  })

  it('[OWN-08] a video of the server is for the main screen alone', async ({ expect }) => {
    const [packs, videos] = [temporary(), temporary()]
    writeFileSync(join(packs, 'themes.json'), '[{"id":"screen","fr":"S","en":"S"}]')
    mkdirSync(join(packs, 'p'))
    writeFileSync(join(packs, 'p', 'pack.json'), '{"title":"P","author":"A","licence":"0BSD"}')
    const questions = ['Rocky', 'Alien', 'Vertigo', 'Heat', 'Jaws'].map((answer, i) => ({
      ...{ id: `q${i}`, type: 'clip', theme: 'screen', difficulty: 1, text: 'What?', answer, status: 'checked' },
      youtube: `video-0000${i}`,
    }))
    writeFileSync(join(packs, 'p', 'questions.fr.json'), JSON.stringify({ questions }))
    for (const { id, answer } of questions.slice(0, 4)) writeFileSync(join(videos, `${id}.mp4`), `scene of ${answer}`)
    const { library } = loadLibrary([packs], undefined, false, { videos })
    const over: Partial<Settings> = { kinds: ['film'], themes: ['screen'], packs: ['my-videos'] }
    const { app, code, key, host, phones } = await gather(['Ana'], over, quick, { library })
    // The setup only speaks of YouTube for the pack that still plays from there.
    const { packs: offered } = (await app.http.inject('/api/setup')).json<{ packs: { name: string; youtube: string[] }[] }>()
    expect(offered.map(({ name, youtube }) => [name, youtube])).toEqual([['p', ['clip']], ['my-videos', []]])
    host.admin({ do: 'start' })
    await until(() => host.host!.track !== null, 'the track is known')
    const { id, from, ref } = host.host!.track!
    expect([from, ref]).toEqual(['video', null])
    const ask = (admin?: string, question = id) =>
      app.http.inject({ url: `/api/games/${code}/track/${question}`, headers: admin ? { 'x-quiz-key': admin } : {} })
    const reply = await ask(key)
    expect(reply).toMatchObject({ statusCode: 200, headers: { 'content-type': 'video/mp4' } })
    expect(reply.body).toMatch(/^scene of \w+$/)
    for (const admin of ['wrong', phones[0].key!, undefined]) expect((await ask(admin)).statusCode).toBe(403)
    expect((await ask(key, id + 1)).statusCode).toBe(404)
    for (const text of phones[0].heard) expect(text).not.toMatch(/"track"|\.mp4|scene of/)
  })

  /** A pack `p` with pictures only, from a folder of its own. */
  const picturePack = (sources: object[], posters = false) => {
    const packs = temporary()
    writeFileSync(join(packs, 'themes.json'), '[{"id":"screen","fr":"S","en":"S"},{"id":"people","fr":"P","en":"P"}]')
    mkdirSync(join(packs, 'p', 'media'), { recursive: true })
    writeFileSync(join(packs, 'p', 'pack.json'), '{"title":"P","author":"A","licence":"0BSD"}')
    writeFileSync(join(packs, 'p', 'media', 'panda.png'), 'a panda')
    const questions = sources.map((source, i) => ({
      ...{ id: `q${i}`, type: 'picture', theme: 'screen', difficulty: 2, text: 'What?' },
      ...{ answer: `Answer ${i}`, status: 'checked' },
      ...source,
    }))
    writeFileSync(join(packs, 'p', 'questions.fr.json'), JSON.stringify({ questions }))
    const { library, problems } = loadLibrary([packs], undefined, posters)
    if (problems.length > 0) throw new Error(problems.join())
    const over = { kinds: ['picture'], themes: ['screen'], packs: ['p'] } satisfies Partial<Settings>
    return { library, over }
  }
  /** What the server answers about the picture of a question. */
  const pictureOf = async (app: App, code: string, question: number | string, key?: string) => {
    const headers = key ? { 'x-quiz-key': key } : {}
    const url = `/api/games/${code}/picture/${question}`
    const { statusCode, body, headers: about } = await app.http.inject({ url, headers })
    return { statusCode, body, type: about['content-type'] }
  }

  it('[PICT-09] the poster of a film', async ({ expect }) => {
    const tmdbKey = 'k3y-of-the-host'
    const asked: string[] = []
    // Film 603 has a poster; the others show each way of not having one.
    const tmdb = createHttpServer((request, reply) => {
      const { pathname, searchParams } = new URL(request.url!, 'http://tmdb')
      const film = pathname.split('/').at(-1)!
      asked.push(`${film} ${searchParams.get('language')} ${searchParams.get('api_key')}`)
      if (film === '604') return void reply.writeHead(401).end('{}')
      if (film === '605') return void request.socket.destroy()
      const path = film === '606' ? '//example.org/a.jpg' : '/poster.jpg'
      reply.end(JSON.stringify({ poster_path: path }))
    })
    await new Promise<void>((resolve) => tmdb.listen(0, '127.0.0.1', resolve))
    cleanups.push(() => tmdb.close())
    const service = `http://127.0.0.1:${(tmdb.address() as AddressInfo).port}`
    const printed: string[] = []
    const spies = (['log', 'warn', 'error'] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation((...parts) => void printed.push(parts.join(' '))),
    )
    cleanups.push(() => spies.forEach((spy) => spy.mockRestore()))

    const { library, over } = picturePack(Array(4).fill({ tmdb: 603 }), true)
    const setup = { library, tmdb: { key: tmdbKey, service }, logLevel: 'debug' as const }
    const { app, code, key, host, phones, folder } = await gather(['Ana'], over, quick, setup)
    host.admin({ do: 'start' })
    await until(() => host.host!.picture !== null, 'the picture is known')
    const { id, url } = host.host!.picture!
    expect(url).toBeNull()
    const poster = { url: 'https://image.tmdb.org/t/p/w780/poster.jpg' }
    for (let i = 0; i < 2; i++) {
      const reply = await pictureOf(app, code, id, key)
      expect(reply.statusCode).toBe(200)
      expect(JSON.parse(reply.body)).toEqual(poster)
    }
    expect(asked).toEqual([`603 fr ${tmdbKey}`])
    for (const admin of ['wrong', phones[0].key!, undefined]) {
      expect((await pictureOf(app, code, id, admin)).statusCode).toBe(403)
    }
    for (const other of [id + 1, id - 1, 'x']) {
      expect((await pictureOf(app, code, other, key)).statusCode).toBe(404)
    }
    for (const text of phones[0].heard) expect(text).not.toMatch(/tmdb|poster/)

    const posters = new Posters(tmdbKey, service)
    for (const film of [604, 605, 606]) expect(await posters.get(film, 'fr')).toBeNull()
    const lines = readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'latin1'))
    const told = [...lines, ...printed, ...host.heard, ...phones[0].heard].join()
    expect(told).toContain('question')
    expect(told).not.toContain(tmdbKey)
  })

  it('[PICT-10] the file of a pack, and what the pages may load', async ({ expect }) => {
    const { library, over } = picturePack(Array(4).fill({ file: 'panda.png', credit: 'Ada, CC0' }))
    const { app, code, key, host, phones } = await gather(['Ana'], over, quick, { library })
    host.admin({ do: 'start' })
    await until(() => host.host!.picture !== null, 'the picture is known')
    const { id, url } = host.host!.picture!
    expect(url).toBeNull()
    expect(await pictureOf(app, code, id, key)).toEqual({ statusCode: 200, type: 'image/png', body: 'a panda' })
    for (const admin of ['wrong', phones[0].key!, undefined]) {
      expect((await pictureOf(app, code, id, admin)).statusCode).toBe(403)
    }
    expect((await pictureOf(app, code, id + 1, key)).statusCode).toBe(404)

    const images = async (from: App) => {
      const { headers } = await from.http.inject('/')
      return /img-src ([^;]*);/.exec(String(headers['content-security-policy']))![1]!.trim().split(' ')
    }
    const usual = ["'self'", 'data:', 'blob:', 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org']
    usual.push('https://raw.githubusercontent.com', 'https://shared.akamai.steamstatic.com')
    expect(await images(app)).toEqual(usual)
    const withKey = await serve(quick, undefined, undefined, { tmdb: { key: 'k', service: 'http://127.0.0.1:1' } })
    expect(await images(withKey.app)).toEqual([...usual, 'https://image.tmdb.org'])
  })

  it('[STAR-09] the picture of the star, for the main screen only', async ({ expect }) => {
    const { library } = picturePack(Array(4).fill({ theme: 'people', file: 'panda.png', credit: 'Ada, CC0' }))
    const over = { kinds: ['flags' as const], packs: ['p'], rounds: 3, star: true }
    const { app, code, key, host, phones } = await gather(['Ana'], over, quick, { library })
    const load = async (number: number, admin?: string) => {
      const headers = admin === undefined ? {} : { 'x-quiz-key': admin }
      const { statusCode, body, headers: got } = await app.http.inject({ url: `/api/games/${code}/star/${number}`, headers })
      return { statusCode, body, type: got['content-type'], all: JSON.stringify(got) }
    }
    expect((await load(1, key)).statusCode).toBe(404)
    host.admin({ do: 'start' })
    await until(() => !!host.host!.star, 'the star is there')
    const { id } = host.host!.star!
    const { all, ...given } = await load(id, key)
    expect(given).toEqual({ statusCode: 200, type: 'application/octet-stream', body: 'a panda' })
    expect(all).not.toMatch(/panda|png/)
    for (const admin of ['wrong', phones[0].key!, undefined]) expect((await load(id, admin)).statusCode).toBe(403)
    for (const number of [id + 1, 0, Number.NaN]) expect((await load(number, key)).statusCode).toBe(404)
    const without = await gather(['Ana'], { ...over, star: false }, quick, { library })
    without.host.admin({ do: 'start' })
    await without.phones[0].opened()
    const url = `/api/games/${without.code}/star/1`
    const { statusCode } = await without.app.http.inject({ url, headers: { 'x-quiz-key': without.key } })
    expect(statusCode).toBe(404)
  })

  it('[FLAG-07] the drawings of the running question only', async ({ expect }) => {
    const rules = mergeRules({ kinds: { flags: { questions: 20 } } }, quick)
    const { app, code, host, phones } = await gather(['Ana'], { kinds: ['flags'] }, rules)
    const [ana] = phones
    const load = async (url: string) => {
      const { statusCode, body, headers } = await app.http.inject(url)
      return { statusCode, body, type: headers['content-type'] }
    }
    const path = (question: number, place: string, game = code) => `/api/games/${game}/flag/${question}/${place}`
    let [grey, pick] = [0, 0]
    host.admin({ do: 'start' })
    for (let n = 0; n < 20 && (!grey || !pick); n++) {
      await ana.opened()
      const { id, flag, flags = [] } = ana.player!.question!
      for (const url of [...(flag ? [flag] : []), ...flags]) {
        const { statusCode, body, type } = await load(url)
        expect([statusCode, type]).toEqual([200, 'image/svg+xml'])
        expect(body).toMatch(/^<svg /)
        expect(body).not.toMatch(/<title|<desc|flag:/)
      }
      for (const place of ['4', 'x', 'colours', '%2e%2e']) expect((await load(path(id, place))).statusCode).toBe(404)
      expect((await load(path(id + 2, flag ? 'shown' : '0'))).statusCode).toBe(404)
      expect((await load(path(id, flag ? 'shown' : '0', 'ZZZZ'))).statusCode).toBe(404)
      if (!flags.length) expect((await load(path(id, '0'))).statusCode).toBe(404)
      const before = flag && (await load(flag)).body
      if (flags.length) pick++
      ana.client.answer({ mode: 'four', choice: 0 })
      await until(() => ana.player!.phase === 'reveal', 'reveal')
      if (before?.includes('grayscale')) {
        grey++
        const colours = await load(path(id, 'colours'))
        expect(colours.statusCode).toBe(200)
        expect(colours.body).not.toContain('grayscale')
      }
      await until(() => ana.player!.phase !== 'reveal', 'the next question')
    }
    expect([grey, pick].every(Boolean)).toBe(true)
  })

  it('[SEC-14] the music files are limited by address', async ({ expect }) => {
    expect(mergeRules({}).limits.filesPerMinute).toBe(60)
    const rules = mergeRules({ limits: { filesPerMinute: 3 } }, quick)
    const { app } = await serve(rules, undefined, undefined, { proxies: 1 })
    const status = async (address: string) => {
      const headers = { 'x-forwarded-for': `198.51.100.${Math.random()}, ${address}` }
      return (await app.http.inject({ url: '/api/games/ABCD/track/1', headers })).statusCode
    }
    const all = []
    for (const home of ['.1', '.1', '.1', '.1', '.2']) all.push(await status(`203.0.113${home}`))
    expect(all).toEqual([403, 403, 403, 429, 403])
  })

  it('[SEC-03] the database holds the game and no address', async ({ expect }) => {
    const { host, port, code, folder, close } = await gather([], { teams: true })
    const address = '203.0.113.7'
    const phones = [1, 2].map(() => new Screen(port, code, { delay: 0, address }))
    const [ana, bob] = phones as [Screen, Screen]
    await ana.join('Anastasia')
    await bob.join('Bobby')
    await team('Reds', ana, bob)
    ana.autoplay(() => ({ mode: 'typed', text: 'Volga' }), () => 300)
    bob.autoplay(good, () => 300)
    host.admin({ do: 'start' })
    await host.phase('podium')
    await close()

    const files = readdirSync(folder).filter((name) => name.startsWith('quiz.sqlite'))
    expect(files).toContain('quiz.sqlite')
    const bytes = files.map((name) => readFileSync(join(folder, name), 'latin1')).join()
    const db = new DatabaseSync(join(folder, 'quiz.sqlite'), { readOnly: true })
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    const rows = tables.flatMap(({ name }) => db.prepare(`SELECT * FROM "${name}"`).all())
    const row = db.prepare('SELECT state FROM games WHERE code = ?').get(code)!
    db.close()
    for (const text of [bytes, JSON.stringify(rows)]) {
      for (const kept of ['Anastasia', 'Bobby', 'Reds', 'Volga']) expect(text).toContain(kept)
      for (const secret of [address, '127.0.0.1', '::1', '::ffff']) {
        expect(text.includes(secret)).toBe(false)
      }
    }
    expect(JSON.stringify(rows)).not.toMatch(/\d{1,3}(\.\d{1,3}){3}/)
    const { history } = JSON.parse(String(row['state'])) as {
      history: { outcomes: Record<string, { answer: Answer; seconds: number }> }[]
    }
    expect(history).toHaveLength(2)
    for (const { outcomes } of history) {
      const { answer, seconds } = outcomes[ana.player!.me.id]!
      expect(answer).toEqual({ mode: 'typed', text: 'Volga' })
      expect(seconds).toBeGreaterThan(0.2)
      expect(seconds).toBeLessThan(1)
    }
  })

  it('[SEC-06] broken, unknown and oversized messages harm nobody else', async ({ expect }) => {
    const { app, host, port, code, phones } = await gather(['Ana', 'Bob'])
    const states: boolean[] = []
    for (const phone of phones) {
      phone.autoplay(good, () => 600)
      const play = phone.onChange
      phone.onChange = () => {
        states.push(phone.client.online)
        play()
      }
    }
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    const hello = JSON.stringify({ type: 'hello', role: 'player', code })
    const broken = ['', '{', 'null', '[]', '7', '{"type":"join"', Buffer.from([0, 255, 254])]
    const unknown = [
      { type: 'constructor' },
      { type: 'join' },
      { type: 'join', nick: 7 },
      { type: 'join', nick: 'Eve', admin: true },
      { type: 'hello', role: 'king', code },
      { type: 'answer', question: 1, answer: { mode: 'four', choice: 9 }, seconds: 1 },
      { type: 'admin', action: { do: 'explode' } },
    ].map((message) => JSON.stringify(message))
    const oversized = [
      JSON.stringify({ type: 'join', nick: 'x'.repeat(5000) }),
      'x'.repeat(1_000_000),
    ]
    await Promise.all(
      [...broken, ...unknown, ...oversized].flatMap((message) =>
        // From nowhere, then from inside the game.
        [[message], [hello, message]].map(async (messages) => {
          const { socket, state, heard } = await stranger(port)
          for (const each of messages) socket.send(each)
          await until(() => state.closed !== null, `refused: ${String(message).slice(0, 60)}`)
          expect(state.closed).toBe(message.length > 4096 ? 1009 : 1003)
          expect(heard.filter(({ type }) => type !== 'welcome')).toEqual([])
        }),
      ),
    )
    const post = async (payload: string) => {
      const headers = { 'content-type': 'application/json' }
      const request = { method: 'POST', url: '/api/games', headers, payload } as const
      return (await app.http.inject(request)).statusCode
    }
    expect(await post('{')).toBe(400)
    expect(await post(JSON.stringify(settings({ rounds: 0 })))).toBe(400)
    expect(await post(JSON.stringify({ ...settings(), more: 1 }))).toBe(400)
    expect(await post(JSON.stringify({ text: 'x'.repeat(100_000) }))).toBe(413)

    expect((await app.http.inject('/healthz')).statusCode).toBe(200)
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Ana: 300, Bob: 300 })
    expect(states).not.toContain(false)
  })

  it('[SEC-07] connections are counted, and the useless ones are closed', async ({ expect }) => {
    // The same rule with small numbers, and the real ones.
    const { limits } = mergeRules({})
    expect(limits).toMatchObject({ connections: 1000, connectionsPerAddress: 400, hello: 10 })
    const small = { limits: { connections: 8, connectionsPerAddress: 5, hello: 1.5 } }
    const { host, port, code } = await gather([], {}, mergeRules(small, quick))
    const from = (address: string, options = {}) =>
      dial(port, `198.51.100.99, ${address}`, options)
    const hello = { type: 'hello', role: 'player', code }

    const near = []
    for (let i = 0; i < 5; i++) near.push(await from('203.0.113.1'))
    for (const { say } of near) say(hello)
    expect((await from('203.0.113.1')).state.status).toBe(503)
    // With the main screen, eight in all.
    const far = [await from('203.0.113.2'), await from('203.0.113.3')]
    for (const { say } of far) say(hello)
    expect((await from('203.0.113.4')).state.status).toBe(503)
    far[0]!.socket.close()
    await until(() => far[0]!.state.closed, 'a place is free')
    await wait(50)

    const silent = await from('203.0.113.4')
    expect(silent.state.status).toBe(0)
    await until(() => silent.state.closed, 'the silent one is closed', 5000)
    const lost = await from('203.0.113.4')
    lost.say({ ...hello, code: code === 'AAAA' ? 'BBBB' : 'AAAA' })
    await until(() => lost.heard.length > 0, 'an answer')
    expect(lost.heard).toEqual([{ type: 'error', code: 'no-game' }])
    await until(() => lost.state.closed, 'the lost one is closed', 5000)
    const frozen = await from('203.0.113.4', { autoPong: false })
    frozen.say(hello)
    await until(() => frozen.state.closed, 'the frozen one is closed', 25_000)

    // Those on the nickname form are still there.
    for (const { say, state, heard } of near) {
      expect(state.closed).toBe(false)
      const options = expect.any(Object)
      expect(heard).toEqual([{ type: 'welcome', code, started: false, options }])
      say({ type: 'ping', at: 0 })
      await until(() => heard.length === 2, 'still answered')
    }
    expect(host.client.online).toBe(true)
  })

  it('[SEC-08] an address creates ten games per hour, and has ten at once', async ({ expect }) => {
    const { app, port } = await serve()
    const near = '198.51.100.99, 203.0.113.1'
    const far = '198.51.100.99, 203.0.113.2'
    const games = []
    for (let i = 0; i < 10; i++) games.push(await ask(app, { chain: near }))
    expect(games.map(({ status }) => status)).toEqual(Array(10).fill(200))
    // Nobody is connected to any: after a minute, only the count of the hour refuses.
    for (const ahead of [0, 2 * 60_000]) {
      expect((await ask(app, { chain: near, ahead })).status).toBe(429)
    }
    expect((await ask(app, { chain: far })).status).toBe(200)

    const hosts = await Promise.all(
      games.map(({ code, key }) => new Screen(port, code, { delay: 0 }, key).mainScreen()),
    )
    const ahead = 61 * 60_000
    // As many refusals as there are places in an hour: none of them takes one.
    for (let i = 0; i < 10; i++) expect((await ask(app, { chain: near, ahead })).status).toBe(429)
    expect((await ask(app, { chain: far, ahead })).status).toBe(200)
    expect(hosts.every(({ client }) => client.online)).toBe(true)
    hosts[0]!.client.stop()
    await wait(100)
    expect((await ask(app, { chain: near, ahead })).status).toBe(200)
  })

  it('[SEC-08] a new game only takes the place of an abandoned one', async ({ expect }) => {
    expect(mergeRules({}).limits.games).toBe(50)
    const { app, port, folder } = await serve(mergeRules({ limits: { games: 4 } }, quick))
    const minute = 60_000
    const day = 24 * 60 * minute
    const watch = ({ code, key }: { code: string; key: string }) =>
      new Screen(port, code, { delay: 0 }, key).mainScreen()
    const exists = async (code: string) => {
      const visitor = await stranger(port)
      visitor.say({ type: 'hello', role: 'player', code })
      await until(() => visitor.heard.length > 0, 'an answer')
      visitor.socket.close()
      await wait(50)
      return visitor.heard[0]!.type === 'welcome'
    }
    const status = async (ahead: number) => (await ask(app, { ahead })).status

    const [first, played, empty] = [await create(app), await create(app), await create(app)]
    const older = await ask(app, { ahead: -minute })
    await watch(first)
    const fourth = await watch(older)
    const second = await watch(played)
    const third = await watch(empty)
    expect(await status(2 * day)).toBe(503)

    // Somebody has joined two of them, nobody the third one, and all are left.
    const ana = new Screen(port, played.code, { delay: 0 })
    const bob = new Screen(port, older.code, { delay: 0 })
    await Promise.all([ana.join('Ana'), bob.join('Bob')])
    for (const { client } of [ana, bob, second, third, fourth]) client.stop()
    await wait(100)
    // As many refusals as an address has games in an hour: none of them counts.
    for (let i = 0; i < 10; i++) expect(await status(0.5 * minute)).toBe(503)
    expect(await exists(empty.code)).toBe(true)
    const fresh = await ask(app, { ahead: 1.1 * minute })
    expect(fresh.status).toBe(200)
    expect(await exists(empty.code)).toBe(false)
    expect(await exists(played.code)).toBe(true)
    await watch(fresh)

    expect(await status(day - 2 * minute)).toBe(503)
    expect(await exists(older.code)).toBe(true)
    expect(await status(day + minute)).toBe(200)
    expect(await exists(older.code)).toBe(false)
    expect(await exists(played.code)).toBe(true)
    const store = new Store(join(folder, 'quiz.sqlite'))
    expect([store.has(older.code), store.has(empty.code)]).toEqual([false, false])
    store.close()
    expect(await exists(first.code)).toBe(true)
    expect(await exists(fresh.code)).toBe(true)
  })

  it('[SEC-10] refused connections that leave at once, or never, cost nothing', async ({
    expect,
  }) => {
    const errors: unknown[] = []
    const note = (error: unknown) => errors.push(error)
    process.on('uncaughtException', note)
    cleanups.push(() => process.off('uncaughtException', note))
    // The main screen and a phone take all the places.
    const rules = mergeRules({ limits: { connections: 2 } }, quick)
    const { app, host, port, phones, close } = await gather(['Ana'], {}, rules)
    const count = promisify(app.http.server.getConnections.bind(app.http.server))
    expect(await count()).toBe(2)
    const request = [
      'GET /ws HTTP/1.1',
      'Host: quiz',
      'Connection: Upgrade',
      'Upgrade: websocket',
      'Sec-WebSocket-Version: 13',
      'Sec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==',
      '\r\n',
    ].join('\r\n')
    const leave = {
      byFin: (socket: Connection) => socket.end(request, () => socket.destroy()),
      byRst: (socket: Connection) => {
        socket.write(request)
        socket.resetAndDestroy()
      },
      never: (socket: Connection) => {
        socket.write(request)
        socket.on('data', (data) => (answers += String(data)))
      },
    }
    let answers = ''
    let connected = 0
    for (const way of Object.values(leave)) {
      for (let i = 0; i < 30; i++) {
        const socket = connect({ port, host: '127.0.0.1', allowHalfOpen: true })
        cleanups.push(() => socket.destroy())
        socket.on('error', () => {})
        socket.on('connect', () => {
          connected++
          way(socket)
        })
      }
    }
    await until(() => connected === 90, 'all connected')
    await until(() => answers.split('503').length === 31, 'all refused')
    let open = Infinity
    for (let i = 0; i < 100 && open > 2; i++) {
      await wait(20)
      open = await count()
    }
    expect(open).toBe(2)
    expect(errors).toEqual([])
    phones[0].autoplay(good, () => 20)
    host.admin({ do: 'start' })
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Ana: 300 })
    expect(await Promise.race([close().then(() => 'stopped'), wait(5000)])).toBe('stopped')
    expect(errors).toEqual([])
  })

  const three = mergeRules({ limits: { gamesPerHour: 3, connectionsPerAddress: 3 } }, quick)
  it.for([
    { proxies: 1, after: '' },
    { proxies: 2, after: ', 10.0.0.1' },
  ])('[SEC-11] $proxies trusted: the address added by the first one counts', async (row, { expect }) => {
    const { app, port } = await serve(three, undefined, undefined, row)
    const chain = (address: string, i: number) => `198.51.100.${i}, ${address}${row.after}`
    const games = []
    const connections = []
    for (const [i, home] of ['.1', '.1', '.1', '.1', '.2'].entries()) {
      games.push((await ask(app, { chain: chain(`203.0.113${home}`, i) })).status)
      connections.push((await dial(port, chain(`203.0.113${home}`, i))).state.status)
    }
    expect(games).toEqual([200, 200, 200, 429, 200])
    expect(connections).toEqual([0, 0, 0, 503, 0])
  })

  it('[SEC-11] without a proxy, the address given by the visitor is ignored', async ({ expect }) => {
    const { app, port } = await serve(three, undefined, undefined, { proxies: 0 })
    const games = []
    const connections = []
    for (let i = 0; i < 4; i++) {
      const chain = `198.51.100.${i}`
      games.push((await ask(app, { chain, from: '203.0.113.1' })).status)
      connections.push((await dial(port, chain)).state.status)
    }
    expect(games).toEqual([200, 200, 200, 429])
    expect(connections).toEqual([0, 0, 0, 503])
    expect((await ask(app, { chain: '198.51.100.0', from: '203.0.113.2' })).status).toBe(200)
  })

  it.for([
    {
      same: [
        '2001:db8:1:2::1',
        '2001:DB8:1:2:aaaa:bbbb:cccc:dddd',
        '2001:0db8:0001:0002::',
        '2001:db8:1:2:0:0:0:9',
      ],
      other: '2001:db8:1:3::1',
    },
    {
      same: [
        '2001:db8::1',
        '2001:db8::aaaa:bbbb:cccc:dddd',
        '2001:db8:0:0:1::',
        '2001:db8:0:0:1:2:3:4',
      ],
      other: '2001:db8:0:1::1',
    },
  ])('[SEC-11] the addresses of the home $same.0 count as one', async (row, { expect }) => {
    const { app, port } = await serve(three)
    const games = []
    const connections = []
    for (const address of [...row.same, row.other]) {
      games.push((await ask(app, { chain: address })).status)
      connections.push((await dial(port, address)).state.status)
    }
    expect(games).toEqual([200, 200, 200, 429, 200])
    expect(connections).toEqual([0, 0, 0, 503, 0])
  })

  it('[SEC-11] IPv4 addresses written as IPv6 are not one home', async ({ expect }) => {
    const { app } = await serve(three)
    const games = []
    for (const last of [1, 1, 1, 1, 2]) {
      games.push((await ask(app, { chain: `::ffff:203.0.113.${last}` })).status)
    }
    expect(games).toEqual([200, 200, 200, 429, 200])
  })

  it('[SEC-09] the network never gives the review file', async ({ expect }) => {
    const { app, key } = await gather(['Ana'])
    const headers = { authorization: `Bearer ${key}` }
    for (const url of ['/api/review', '/api/review.json', '/review.json']) {
      expect((await app.http.inject({ url, headers })).statusCode).toBe(404)
    }
  })

  it('[CLAIM-09] keeps what was answered by who flags, and does not count a skipped question', async ({
    expect,
  }) => {
    const slow = { phases: { reveal: 20 }, kinds: { risk: { questions: 3, limit: 15 } } }
    const { folder, host, phones } = await gather(['Ana', 'Bob'], {}, mergeRules(slow, quick))
    const [ana, bob] = phones
    const answers = async (first: Answer | null, second: Answer | null) => {
      await Promise.all(phones.map((phone) => phone.opened()))
      ana.client.answer(first ?? good(ana.player!))
      bob.client.answer(second ?? good(bob.player!))
      await Promise.all([host, ...phones].map((screen) => screen.phase('reveal')))
    }
    host.admin({ do: 'start' })
    await answers({ mode: 'typed', text: 'Istros' }, { mode: 'typed', text: 'Volga' })
    expect(review(folder).stats).toMatchObject([{ answered: 2, right: 0 }])
    ana.client.send({ type: 'flag' })
    await until(() => ana.player!.result?.flagged === true, 'noted')
    const first = review(folder)
    expect(first.stats).toMatchObject([{ answered: 2, right: 0 }])
    expect(first.flags).toMatchObject([{ reason: null, answer: 'Istros' }])

    host.admin({ do: 'next' })
    await answers(null, { mode: 'pass' })
    expect(review(folder).stats).toHaveLength(2)
    host.admin({ do: 'skip' })
    await answers(null, null)
    const counted = review(folder).stats.filter(({ answered }) => answered !== 0)
    expect(counted).toHaveLength(2)
    expect(counted).toContainEqual(first.stats[0])
    expect(counted).toContainEqual(expect.objectContaining({ answered: 2, right: 2 }))
  })

  it('reviews flagged questions without any nickname', async ({ expect }) => {
    const { folder, host, phones } = await gather(['Secretname'])
    phones[0].autoplay(good, () => 20)
    host.admin({ do: 'start' })
    await host.phase('reveal')
    // The button first, then a reason: a single flag.
    host.admin({ do: 'flag' })
    host.admin({ do: 'flag', reason: 'ambiguous' })
    await until(() => host.host!.flag?.done === true, 'flagged')
    const { flags, stats } = review(folder)
    expect(flags).toMatchObject([{ reason: 'ambiguous' }])
    expect(stats).toMatchObject([{ answered: 1, right: 1 }])
    expect(JSON.stringify(review(folder))).not.toContain('Secretname')
  })
})
