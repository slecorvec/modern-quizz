import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createApp, type App } from '../server/app.ts'
import type { Config } from '../server/config.ts'
import { Store } from '../server/store.ts'
import { QuizClient, type Socket } from '../shared/client.ts'
import type { AdminAction, HostView, PlayerView } from '../shared/messages.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Answer, Settings } from '../shared/types.ts'
import { settings, testLibrary } from './helpers.ts'

/** Real server, real sockets, real time, with short phases and a simulated network. */

interface Network {
  /** One way, in milliseconds. */
  delay: number
  /** Share of the messages that need a retransmission, hence much later. */
  loss?: number
}

class SlowSocket implements Socket {
  onopen: Socket['onopen'] = null
  onmessage: Socket['onmessage'] = null
  onclose: Socket['onclose'] = null
  private readonly inner: WebSocket
  private readonly network: Network
  private readonly due = { up: 0, down: 0 }

  constructor(url: string, network: Network) {
    this.network = network
    this.inner = new WebSocket(url)
    this.inner.on('open', () => this.later('down', () => this.onopen?.(null as never)))
    this.inner.on('message', (data) =>
      this.later('down', () => this.onmessage?.({ data: String(data) })),
    )
    this.inner.on('close', () => this.onclose?.(null as never))
    this.inner.on('error', () => {})
  }
  /** TCP keeps the order: a late message holds the following ones. */
  private later(way: 'up' | 'down', action: () => void) {
    const lost = Math.random() < (this.network.loss ?? 0)
    const at = Date.now() + this.network.delay * (lost ? 4 : 1)
    this.due[way] = Math.max(this.due[way], at)
    setTimeout(action, this.due[way] - Date.now())
  }
  send(data: string) {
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

async function serve(folder = mkdtempSync(join(tmpdir(), 'quiz-')), port = 0) {
  const config: Config = {
    adminSecret: secret,
    publicUrl: null,
    port,
    host: '127.0.0.1',
    dataFolder: folder,
    packFolders: [],
    webFolder: join(folder, 'none'),
    rules: quick,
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
  return { app, folder, close, port: (app.http.server.address() as AddressInfo).port }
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

  constructor(port: number, code: string, network: Network, token?: string) {
    this.client = new QuizClient({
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
    })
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

describe.concurrent('network', () => {
  it('plays a full game with 20 players, some of them on a bad network', async ({ expect }) => {
    const { app, port } = await serve()
    const { code, token } = await create(app, { rounds: 3, kinds: ['risk', 'truefalse', 'hints'] })
    const host = new Screen(port, code, { delay: 5 }, token)
    await until(() => host.host !== null, 'the main screen is there')
    const players = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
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
    await until(() => host.host?.phase === 'podium', 'podium', 60_000)
    await until(() => players.every((p) => p.player?.phase === 'podium'), 'podium everywhere')
    const { standings } = host.host!
    expect(standings).toHaveLength(20)
    for (const [i, screen] of players.entries()) {
      const { score, rank } = screen.player!.me
      const mine = standings.find(({ nick }) => nick === `P${i}`)!
      expect({ score, rank }).toEqual({ score: mine.score, rank: mine.rank })
      // Every answer counted, on a bad network too: 2 × 100, 2 × 50 and 50 at least.
      if (i % 5 === 4) expect(score).toBe(0)
      else expect(score).toBeGreaterThan(350)
    }
    // No answer in anything a phone received before the reveal.
    for (const text of players.flatMap(({ heard }) => heard)) {
      const message = JSON.parse(text) as { type: string; view?: PlayerView }
      if (message.type === 'view' && message.view!.phase === 'reveal') continue
      if (message.view) expect(message.view.solution).toBeNull()
      expect(text).not.toMatch(/Duna"|"wrong"|"accept"/)
    }
  }, 90_000)

  it('gives the same points for the same tap time at 20 and 800 ms of delay', async ({ expect }) => {
    const { app, port } = await serve()
    const { code, token } = await create(app, { rounds: 1, kinds: ['risk'] })
    const host = new Screen(port, code, { delay: 0 }, token)
    const near = new Screen(port, code, { delay: 10 })
    const far = new Screen(port, code, { delay: 400 })
    await Promise.all([near.join('Near'), far.join('Far'), until(() => !!host.host, 'main screen')])
    // Past the two full seconds, where each tenth of a second counts.
    for (const screen of [near, far]) screen.autoplay(good, () => 3000)
    await wait(3000) // the time for the clock measures of the slow phone
    host.admin({ do: 'start' })
    await until(() => host.host?.phase === 'reveal', 'reveal')
    const scores = Object.fromEntries(host.host!.standings.map((s) => [s.nick, s.score]))
    expect(scores['Near']).toBeGreaterThan(115)
    expect(scores['Near']).toBeLessThan(135)
    expect(Math.abs(scores['Near']! - scores['Far']!)).toBeLessThanOrEqual(2)
  }, 40_000)

  it('gives a phone its player and score back after a cut or a reload', async ({ expect }) => {
    const { app, port } = await serve()
    const { code, token } = await create(app, { kinds: ['risk'], rounds: 1 })
    const host = new Screen(port, code, { delay: 0 }, token)
    const phone = new Screen(port, code, { delay: 5 })
    await phone.join('Ana')
    await until(() => host.host?.players === 1, 'one player')
    host.admin({ do: 'adjust', player: phone.player!.me.id, by: 70 })
    await until(() => phone.player?.me.score === 70, 'score')
    phone.cut()
    await until(() => !phone.client.online, 'offline')
    await wait(500)
    phone.offline = false
    await until(() => phone.client.online, 'back')
    expect(phone.player!.me).toMatchObject({ nick: 'Ana', score: 70 })

    const { recovery } = phone.player!.me
    const other = new Screen(port, code, { delay: 5 })
    await until(() => other.client.welcome !== null, 'welcome')
    other.client.send({ type: 'recover', recovery: recovery.toLowerCase() })
    await until(() => other.player?.me.score === 70, 'recovered')
    expect(other.key).toBe(phone.key)
  }, 30_000)

  it('keeps the game across a server restart, paused', async ({ expect }) => {
    const first = await serve()
    const { code, token } = await create(first.app, { kinds: ['risk'], rounds: 2 })
    const host = new Screen(first.port, code, { delay: 0 }, token)
    const phone = new Screen(first.port, code, { delay: 5 })
    await phone.join('Ana')
    phone.autoplay(good, () => 50)
    await until(() => !!host.host, 'main screen')
    host.admin({ do: 'start' })
    await until(() => (phone.player?.me.score ?? 0) > 0, 'first points')
    const { score } = phone.player!.me
    await until(() => phone.player?.phase === 'question', 'second question')
    const cut = phone.player!.question!.text
    await first.close()
    await until(() => !phone.client.online, 'server gone')
    await serve(first.folder, first.port)
    await until(() => phone.client.online && host.client.online, 'both back')
    expect(host.host!.paused).not.toBeNull()
    expect(phone.player!.me.score).toBe(score)
    phone.heard.length = 0
    host.admin({ do: 'resume' })
    await until(() => host.host?.phase === 'podium', 'podium', 30_000)
    expect(phone.heard.join()).not.toContain(cut)
    expect(phone.player!.me.score).toBeGreaterThan(score)
  }, 60_000)
})

describe.concurrent('access', () => {
  it('protects the admin side with the secret', async ({ expect }) => {
    const { app, port } = await serve()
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
    await wait(1100)
    for (const url of ['/api/setup', '/api/review']) {
      expect((await app.http.inject({ url })).statusCode).toBe(401)
    }
    const { code } = await create(app)
    const intruder = new Screen(port, code, { delay: 0 }, 'not the token')
    await until(() => intruder.errors.length > 0, 'refused')
    expect(intruder.errors).toEqual(['bad-token'])
  })

  it('refuses unknown games, bad settings and messages out of the protocol', async ({ expect }) => {
    const { app, port } = await serve()
    const lost = new Screen(port, 'ZZZZ', { delay: 0 })
    await until(() => lost.errors.length > 0, 'refused')
    expect(lost.errors).toEqual(['no-game'])

    const token = await login(app)
    const bad = await app.http.inject({
      method: 'POST',
      url: '/api/games',
      headers: { authorization: `Bearer ${token}` },
      payload: settings({ rounds: 0 }),
    })
    expect(bad.statusCode).toBe(400)

    const { code } = await create(app)
    const phone = new Screen(port, code, { delay: 0 })
    await phone.join('Ana')
    phone.client.send({ type: 'admin', action: { do: 'start' } })
    await wait(100)
    expect(phone.player!.phase).toBe('lobby')
    phone.client.send({ type: 'join', nick: 7 } as never)
    await until(() => !phone.client.online, 'cut off')
  })

  it('reviews flagged questions without any nickname', async ({ expect }) => {
    const { app, port } = await serve()
    const { code, token } = await create(app, { kinds: ['risk'], rounds: 1 })
    const host = new Screen(port, code, { delay: 0 }, token)
    const phone = new Screen(port, code, { delay: 0 })
    await phone.join('Secretname')
    phone.autoplay(good, () => 20)
    await until(() => !!host.host, 'main screen')
    host.admin({ do: 'start' })
    await until(() => host.host?.phase === 'reveal', 'reveal')
    host.admin({ do: 'flag', reason: 'ambiguous' })
    await until(() => host.host?.flag?.done === true, 'flagged')
    const reply = await app.http.inject({
      url: '/api/review',
      headers: { authorization: `Bearer ${token}` },
    })
    const review = reply.json<{ flags: object[]; stats: object[] }>()
    expect(review.flags).toMatchObject([{ reason: 'ambiguous' }])
    expect(review.stats).toMatchObject([{ answered: 1, right: 1 }])
    expect(reply.body).not.toContain('Secretname')
  })
})
