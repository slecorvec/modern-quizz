import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createApp, type App } from '../server/app.ts'
import type { Config } from '../server/config.ts'
import { Store } from '../server/store.ts'
import { QuizClient, type Socket } from '../shared/client.ts'
import type {
  AdminAction,
  ClientMessage,
  HostView,
  PlayerView,
  QuestionView,
  ServerMessage,
} from '../shared/messages.ts'
import { mergeRules, type Rules } from '../shared/rules.ts'
import type { Answer, Settings } from '../shared/types.ts'
import { settings, testLibrary } from './helpers.ts'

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

const secret = 'test secret'
const quick = mergeRules({
  phases: { intro: 0.3, reading: 1, reveal: 0.4, ranking: 0.4, themeChoice: 0.2, resume: 0.2 },
  network: { readyWait: 2 },
  kinds: {
    risk: { questions: 2, limit: 4 },
    truefalse: { questions: 2, limit: 4 },
    hints: { questions: 1, limit: 4, margin: 0.3 },
  },
})

const temporary = () => mkdtempSync(join(tmpdir(), 'quiz-'))

async function serve(rules: Rules = quick, folder = temporary(), port = 0) {
  const config: Config = {
    adminSecret: secret,
    publicUrl: null,
    port,
    host: '127.0.0.1',
    dataFolder: folder,
    packFolders: [],
    webFolder: join(folder, 'none'),
    rules,
    keepDays: 30,
  }
  const app = await createApp(config, testLibrary(), new Store(join(folder, 'quiz.sqlite')))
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
    return serve(rules, folder, used)
  }
  return { app, folder, close, restart, port: used }
}

async function login(app: App) {
  const reply = await app.http.inject({
    method: 'POST',
    url: '/api/login',
    payload: { secret },
  })
  return reply.json<{ token: string }>().token
}

async function create(app: App, over: Partial<Settings> = {}) {
  const token = await login(app)
  const reply = await app.http.inject({
    method: 'POST',
    url: '/api/games',
    headers: { authorization: `Bearer ${token}` },
    payload: settings(over),
  })
  expect(reply.statusCode).toBe(200)
  return { token, code: reply.json<{ code: string }>().code }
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

  constructor(port: number, code: string, network: Network, token?: string, ahead = 0) {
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
            token
              ? { type: 'hello', role: 'host', code, token }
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

const good = (view: PlayerView): Answer => {
  const { question } = view
  if (question?.kind === 'truefalse') return { mode: 'bool', value: true }
  if (question?.kind === 'hints') return { mode: 'typed', text: 'napoleon' }
  return { mode: 'four', choice: question!.choices!.indexOf('Danube') }
}

/** A game, its main screen and its phones, in the lobby. */
async function gather<const T extends readonly string[]>(
  nicks: T,
  over: Partial<Settings> = {},
  rules = quick,
) {
  const server = await serve(rules)
  const { code, token } = await create(server.app, { rounds: 1, ...over })
  const host = await new Screen(server.port, code, { delay: 0 }, token).mainScreen()
  const phones: Screen[] = []
  for (const nick of nicks) {
    const phone = new Screen(server.port, code, { delay: 5 })
    await phone.join(nick)
    phones.push(phone)
  }
  await until(() => host.host!.players === nicks.length, 'everybody is on the main screen')
  return { ...server, code, token, host, phones: phones as { -readonly [K in keyof T]: Screen } }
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

async function review(app: App, token: string) {
  const reply = await app.http.inject({
    url: '/api/review',
    headers: { authorization: `Bearer ${token}` },
  })
  type Review = {
    flags: { question: string; reason: string }[]
    stats: { answered: number; right: number }[]
  }
  return { body: reply.body, ...reply.json<Review>() }
}

const scoresOf = (screen: Screen) =>
  Object.fromEntries(screen.host!.standings.map(({ name, score }) => [name, score]))
const total = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

describe.concurrent('lobby', () => {
  it('[SETUP-08] two games on the same server never mix', async ({ expect }) => {
    const { app, port } = await serve()
    const open = async (over: Partial<Settings>, nicks: string[]) => {
      const { code, token } = await create(app, { rounds: 1, ...over })
      const host = await new Screen(port, code, { delay: 0 }, token).mainScreen()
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
    const last = await new Screen(port, ended.code, { delay: 0 }, ended.token).mainScreen()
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
    const { app, host, port, code, token, phones } = await gather(['Dan'], {}, rules)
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
    expect((await review(app, token)).stats).toMatchObject([{ answered: 4, right: 4 }])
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
    const { host, port, code, token, phones } = await gather(['Ana', 'Bob'], {}, rules)
    host.admin({ do: 'start' })
    await Promise.all(phones.map((phone) => phone.opened()))
    await host.phase('question')
    host.client.stop()
    await wait(200)
    for (const phone of phones) phone.client.answer(good(phone.player!))
    await Promise.all(phones.map((phone) => phone.phase('reveal')))
    const again = await new Screen(port, code, { delay: 0 }, token).mainScreen()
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
    const { host, token, phones, restart } = await gather(['Ana', 'Bob'], {}, rules)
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

    const { app } = await restart()
    const all = [host, ...phones]
    await until(() => all.every(({ client }) => !client.online), 'server gone')
    await until(() => all.every(({ client }) => client.online), 'all back')
    expect(host.host).toMatchObject({ phase: 'reveal', question: { text }, flag: { text, done: true } })
    expect(host.host!.paused).not.toBeNull()
    expect(scoresOf(host)).toEqual({ Ana: 150, Bob: 70 })
    expect(ana.player!.result).toMatchObject({ verdict: 'right', points: 150 })
    expect((await review(app, token)).flags).toMatchObject([{ reason: 'ambiguous' }])

    host.admin({ do: 'resume' })
    await Promise.all(phones.map((phone) => phone.opened()))
    for (const phone of phones) phone.client.answer({ mode: 'pass' })
    await host.phase('podium')
    expect(scoresOf(host)).toEqual({ Ana: 150, Bob: 70 })
  })
})

describe.concurrent('bad network', () => {
  it('[NET-01] [SEC-01] plays a full game with 20 players, some of them on a bad network', async ({
    expect,
  }) => {
    const over = { rounds: 3, kinds: ['risk', 'truefalse', 'hints'] } satisfies Partial<Settings>
    const { app, host, port, code, token } = await gather([], over)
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
        return screen
      }),
    )
    host.admin({ do: 'start' })
    await host.phase('podium', 60_000)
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
      // Two, two and one questions: all answered, all counted, none twice.
      expect(acknowledged.size).toBe(5)
      expect([...points.keys()].sort()).toEqual([...acknowledged].sort())
      expect(total([...points.values()])).toBe(score)
      if (i % 5 === 4) expect(score).toBe(0)
      else expect(score).toBeGreaterThan(350)
    }
    const { stats } = await review(app, token)
    expect(stats).toHaveLength(5)
    expect(total(stats.map(({ right }) => right))).toBe(16 * 5)

    // What the phones and the main screen were told before each reveal.
    const known = ['id', 'kind', 'theme', 'text', 'limit', 'choices', 'two', 'typed', 'hints']
    const harmless = (question: QuestionView | null) => {
      for (const key of Object.keys(question ?? {})) expect(known).toContain(key)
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
      expect(text).not.toMatch(/Duna"|Napoléon|Why|explanation|accept|wrong/)
    }
    expect([...kinds].sort()).toEqual(['hints', 'risk', 'truefalse'])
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
      expect(text).not.toMatch(/Danube|Duna|Rhin|Elbe|Oder|Napoléon|Why/)
    }
    expect(risky).toBeGreaterThan(0)

    const secrets = players.map(({ key, player }) => [key!, player!.me.recovery])
    for (const [i, { heard }] of players.entries()) {
      const all = heard.join()
      for (const secret of secrets[i]!) expect(all.includes(secret)).toBe(true)
      const others = secrets.flatMap((pair, j) => (j === i ? [] : pair))
      expect(others.filter((secret) => all.includes(secret))).toEqual([])
    }
  }, 90_000)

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

describe.concurrent('access', () => {
  it('protects the admin side with the secret', async ({ expect }) => {
    const { app } = await serve()
    const wrong = await app.http.inject({
      method: 'POST',
      url: '/api/login',
      payload: { secret: 'wrong secret' },
    })
    expect(wrong.statusCode).toBe(401)
    const again = await app.http.inject({
      method: 'POST',
      url: '/api/login',
      payload: { secret },
    })
    expect(again.statusCode).toBe(429)
    const elsewhere = await app.http.inject({
      method: 'POST',
      url: '/api/login',
      headers: { 'x-forwarded-for': '198.51.100.1, 203.0.113.7' },
      payload: { secret },
    })
    expect(elsewhere.statusCode).toBe(200)
  })

  it('[SEC-02] nothing of the admin works without the secret', async ({ expect }) => {
    const rules = mergeRules(
      {
        phases: { reveal: 30 },
        network: { readyWait: 0.1, droppedAfter: 60 },
        kinds: { risk: { limit: 30 } },
      },
      quick,
    )
    const game = await gather(['Ana', 'Bob'], { teams: true }, rules)
    const { app, port, code, token, host, phones } = game
    const [ana, bob] = phones
    await team('Reds', ana, bob)
    const eve = await stranger(port)
    eve.say({ type: 'hello', role: 'player', code })
    eve.say({ type: 'join', nick: 'Eve' })
    await until(() => host.host!.players === 3, 'Eve plays')
    const key = eve.heard.flatMap((message) => (message.type === 'joined' ? [message.key] : []))[0]!

    // The secret itself is not a token either.
    const tokens = ['wrong secret', '', key, secret]
    for (const [i, wrong] of ['wrong secret', '', key].entries()) {
      const reply = await app.http.inject({
        method: 'POST',
        url: '/api/login',
        headers: { 'x-forwarded-for': `203.0.113.${i}` },
        payload: { secret: wrong },
      })
      expect(reply.statusCode).toBe(401)
      expect(reply.body).not.toContain(token)
    }
    for (const headers of [{}, ...tokens.map((t) => ({ authorization: `Bearer ${t}` }))]) {
      const payload = settings()
      const created = await app.http.inject({ method: 'POST', url: '/api/games', headers, payload })
      expect(created.statusCode).toBe(401)
      for (const url of ['/api/review', '/api/setup']) {
        const reply = await app.http.inject({ url, headers })
        expect(reply.statusCode).toBe(401)
        expect(reply.json()).toEqual({ error: 'bad-token' })
      }
    }

    const intruders = [eve]
    for (const wrong of tokens) {
      const intruder = await stranger(port)
      intruder.say({ type: 'hello', role: 'host', code, token: wrong })
      await intruder.settled()
      expect(intruder.heard[0]).toEqual({ type: 'error', code: 'bad-token' })
      intruders.push(intruder)
    }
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
        { do: 'claim', id: before.claims[0]?.id ?? 1, accept: true },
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
    ana.client.send({ type: 'claim' })
    await until(() => host.host!.claims.length === 1, 'claimed')
    await attack()
    host.admin({ do: 'stop' })
    await host.phase('podium')
    await attack()

    const setup = await app.http.inject({
      url: '/api/setup',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(setup.json<{ games: { code: string }[] }>().games.map((game) => game.code)).toEqual([code])
    expect(await review(app, token)).toMatchObject({ flags: [], accepted: [] })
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
    const { app, host, port, code, token, phones } = await gather(['Ana', 'Bob'])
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
      const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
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

  it('reviews flagged questions without any nickname', async ({ expect }) => {
    const { app, host, token, phones } = await gather(['Secretname'])
    phones[0].autoplay(good, () => 20)
    host.admin({ do: 'start' })
    await host.phase('reveal')
    // The button first, then a reason: a single flag.
    host.admin({ do: 'flag' })
    host.admin({ do: 'flag', reason: 'ambiguous' })
    await until(() => host.host!.flag?.done === true, 'flagged')
    const { flags, stats, body } = await review(app, token)
    expect(flags).toMatchObject([{ reason: 'ambiguous' }])
    expect(stats).toMatchObject([{ answered: 1, right: 1 }])
    expect(body).not.toContain('Secretname')
  })
})
