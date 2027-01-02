import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../server/app.ts'
import { Game } from '../server/game.ts'
import { Store } from '../server/store.ts'
import type { HostView, PlayerView, ServerMessage } from '../shared/messages.ts'
import { mergeRules } from '../shared/rules.ts'
import { settings, testLibrary } from './helpers.ts'

/** A real server and plain sockets, over hours and restarts: its intervals can be faked. */

const cleanups: (() => unknown)[] = []
afterEach(async () => {
  vi.useRealTimers()
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})
const day = 86_400_000
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const temporary = () => mkdtempSync(join(tmpdir(), 'quiz-'))

async function serve(prepare: (store: Store) => void = () => {}, folder = temporary()) {
  const store = new Store(join(folder, 'quiz.sqlite'))
  prepare(store)
  const config = {
    publicUrl: null,
    port: 0,
    host: '127.0.0.1',
    dataFolder: folder,
    packFolders: [],
    ...{ musicFolder: '', videosFolder: '', picturesFolder: '', folders: {}, problems: [] },
    webFolder: join(folder, 'web'),
    rules: mergeRules({}),
    keepDays: 30,
    logLevel: 'off' as const,
    proxies: 1,
  }
  const app = await createApp(config, testLibrary(), store)
  await app.http.listen({ port: 0, host: '127.0.0.1' })
  cleanups.push(() => app.close())
  const { port } = app.http.server.address() as AddressInfo

  const create = async () => {
    const request = { method: 'POST', url: '/api/games', payload: settings() } as const
    return (await app.http.inject(request)).json<{ code: string; key: string }>()
  }
  const talk = async (...first: object[]) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`)
    cleanups.push(() => socket.terminate())
    const heard: ServerMessage[] = []
    socket.on('message', (data) => heard.push(JSON.parse(String(data)) as ServerMessage))
    socket.on('error', () => {})
    await new Promise((resolve) => socket.on('open', resolve))
    const say = async (...messages: object[]) => {
      for (const message of messages) socket.send(JSON.stringify(message))
      await wait(80)
    }
    await say(...first)
    const views = () => heard.flatMap((message) => (message.type === 'view' ? [message.view] : []))
    return {
      heard,
      say,
      close: () => socket.close(),
      closed: () => socket.readyState === WebSocket.CLOSED,
      view: <T extends HostView | PlayerView>() => views().at(-1) as T,
    }
  }
  const host = ({ code, key }: { code: string; key: string }) =>
    talk({ type: 'hello', role: 'host', code, key })
  const phone = async (code: string, nick: string) => {
    const socket = await talk({ type: 'hello', role: 'player', code }, { type: 'join', nick })
    const joined = socket.heard.find((message) => message.type === 'joined')
    return { ...socket, key: joined!.key }
  }
  /** Does the server still know this game? */
  const knows = async (code: string) =>
    (await talk({ type: 'hello', role: 'player', code })).heard[0]!.type === 'welcome'
  return { http: app.http, create, talk, host, phone, knows }
}

it('[LOBBY-01] a phone is told of those who join after it', async () => {
  const { create, phone } = await serve()
  const { code } = await create()
  const ana = await phone(code, 'Ana')
  await phone(code, 'Bob')
  expect(ana.view<PlayerView>().players).toBe(2)
})

it('[TIME-03] a phone that reconnects gets the next question at once', async () => {
  const { create, host, phone, talk } = await serve()
  const game = await create()
  const { say } = await host(game)
  const { key } = await phone(game.code, 'Ana')
  await say({ type: 'admin', action: { do: 'start' } })
  // Past the programme: there is a question to come.
  await say({ type: 'admin', action: { do: 'next' } })
  const back = await talk({ type: 'hello', role: 'player', code: game.code, key })
  expect(back.heard.map(({ type }) => type)).toContain('prepare')
})

it('[PACE-03] the breaks keep the bounds of the setup, and obey the admin only', async () => {
  const { create, host, phone } = await serve()
  const game = await create()
  const ask = (reveal: unknown) => ({ type: 'admin', action: { do: 'breaks', reveal, ranking: 60 } })
  const breaks = async () => (await host(game)).view<HostView>().settings.breaks
  const before = await breaks()
  for (const wrong of [4, 301, '60', 20.5]) {
    const { say, closed } = await host(game)
    await say(ask(wrong))
    expect(closed()).toBe(true)
  }
  await (await phone(game.code, 'Ana')).say(ask(20))
  expect(await breaks()).toEqual(before)
  await (await host(game)).say(ask(20))
  expect(await breaks()).toEqual({ reveal: 20, ranking: 60 })
})

it('[BACK-12] a closed game does not come back', async () => {
  const game = (code: string) => Game.create(code, settings())
  const { knows } = await serve((store) => {
    store.save({ ...game('ABCD'), phase: 'closed' })
    store.save(game('EFGH'))
  })
  expect([await knows('ABCD'), await knows('EFGH')]).toEqual([false, true])
})

it('[BACK-13] a player with two tabs is there as long as one is open', async () => {
  const { create, host, phone, talk } = await serve()
  const game = await create()
  const { view } = await host(game)
  const first = await phone(game.code, 'Ana')
  const second = await talk({
    type: 'hello',
    role: 'player',
    code: game.code,
    key: first.key,
  })
  first.close()
  for (let i = 0; i < 6; i++) {
    await wait(1000)
    await second.say({ type: 'ping', at: 0 })
  }
  expect(view<HostView>().people[0]!.here).toBe(true)
}, 15_000)

it('[BACK-13] a hidden tab that reconnects does not hide the other one', async () => {
  const { create, host, phone, talk } = await serve()
  const game = await create()
  const { view } = await host(game)
  const { key, say } = await phone(game.code, 'Ana')
  const hello = { type: 'hello', role: 'player', code: game.code, key }
  const hidden = await talk(hello, { type: 'visible', visible: false })
  for (let i = 0; i < 6; i++) {
    await wait(1000)
    await say({ type: 'ping', at: 0 })
  }
  expect(view<HostView>().people[0]!.here).toBe(true)
  await say({ type: 'visible', visible: false })
  for (let i = 0; i < 6; i++) {
    await wait(1000)
    await hidden.say({ type: 'ping', at: 0 })
  }
  expect(view<HostView>().people[0]!.here).toBe(false)
}, 20_000)

it('[BACK-14] a player who no longer exists gets the nickname form', async () => {
  const { create, talk } = await serve()
  const { code } = await create()
  const { heard } = await talk({ type: 'hello', role: 'player', code, key: 'gone' })
  expect(heard).toContainEqual({ type: 'error', code: 'bad-key' })
  const options = expect.any(Object)
  expect(heard).toContainEqual({ type: 'welcome', code, started: false, options })
})

it('[NET-03] a quiet connection is never cut', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const { create, host, phone } = await serve()
  const game = await create()
  const sockets = [await host(game), await phone(game.code, 'Ana')]
  for (let i = 0; i < 6; i++) {
    vi.advanceTimersByTime(10_000)
    await wait(50)
  }
  expect(sockets.map(({ closed }) => closed())).toEqual([false, false])
})

it('[SEC-12] no other site can show the application', async () => {
  const folder = temporary()
  mkdirSync(join(folder, 'web'), { recursive: true })
  writeFileSync(join(folder, 'web', 'index.html'), 'x')
  const { http, create } = await serve(undefined, folder)
  const { code } = await create()
  for (const url of ['/', `/${code}`, `/host/${code}`, '/healthz']) {
    const { headers, statusCode } = await http.inject(url)
    expect(statusCode, url).toBe(200)
    expect(headers['content-security-policy'], url).toContain("frame-ancestors 'none'")
  }
})

it('[CLIP-10] only the main screen may show videos of YouTube', async () => {
  const folder = temporary()
  mkdirSync(join(folder, 'web', 'assets', 'host'), { recursive: true })
  for (const name of ['index.html', 'assets/a.js', 'assets/host/ABCD']) {
    writeFileSync(join(folder, 'web', name), 'x')
  }
  const { http, create } = await serve(undefined, folder)
  const { code } = await create()
  const read = async (url: string) => {
    const { headers } = await http.inject(url)
    const policy = String(headers['content-security-policy'])
    const rules = policy.split(';').map((rule) => rule.trim().split(' '))
    const of = (name: string) => rules.find(([first]) => first === name)?.slice(1)
    return { of, policy, referrer: headers['referrer-policy'] }
  }
  // As the address is read by the page: any case, a slash at the end.
  for (const url of [`/host/${code}`, `/host/${code.toLowerCase()}/`, `/host/${code}?a=/b`]) {
    const { of, referrer } = await read(url)
    expect(of('script-src'), url).toEqual(["'self'", 'https://www.youtube.com'])
    // The page of Deezer is framed too.
    expect(of('frame-src'), url).toEqual(["'self'", 'https://www.youtube.com'])
    expect(of('default-src'), url).toEqual(["'self'"])
    expect(of('frame-ancestors'), url).toEqual(["'none'"])
    expect(referrer, url).toBe('strict-origin-when-cross-origin')
  }
  const others = ['/', '/new', `/${code}`, '/host', `/host/${code}/x`, `/x/host/${code}`, `/?/host/${code}`]
  const files = ['/assets/a.js', '/assets/host/ABCD', `/api/host/${code}`, '/api/public', '/healthz']
  const usual = await read('/')
  expect(usual.of('script-src')).toBeUndefined()
  for (const url of [...others, ...files]) {
    const { policy, referrer } = await read(url)
    expect(policy, url).toBe(usual.policy)
    expect(policy, url).not.toContain('youtube')
    expect(referrer, url).toBe('no-referrer')
  }
  const deezer = await read('/deezer')
  expect(deezer.policy).not.toContain('youtube')
  expect(deezer.of('frame-ancestors')).toEqual(["'self'"])
})

it.each(['game', 'recovery', 'admin'])('[SEC-13] ten wrong codes of a %s', async (kind) => {
  const { create, talk } = await serve()
  const { code } = await create()
  const guess = {
    game: { type: 'hello', role: 'player', code: code === 'AAAA' ? 'BBBB' : 'AAAA' },
    recovery: { type: 'recover', recovery: 'AAAAAA' },
    admin: { type: 'hello', role: 'host', code, key: 'wrong' },
  }[kind]!
  const { say, closed } = await talk()
  if (kind === 'recovery') await say({ type: 'hello', role: 'player', code })
  await say(...Array<object>(9).fill(guess))
  expect(closed()).toBe(false)
  await say(guess)
  expect(closed()).toBe(true)
})

it('[OPS-05] the daily cleaning leaves the games in use', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const { create, knows } = await serve()
  const { code } = await create()
  vi.advanceTimersByTime(day)
  expect(await knows(code)).toBe(true)
})

it('[OPS-08] a damaged game does not keep the others from coming back', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  cleanups.push(() => log.mockRestore())
  const { knows } = await serve((store) => {
    store.save({ ...Game.create('ABCD', settings()), players: null as never })
    store.save({ ...Game.create('IJKL', settings()), adminKey: undefined as never })
    store.save(Game.create('EFGH', settings()))
  })
  for (const code of ['ABCD', 'IJKL']) {
    expect(log.mock.calls.flat().join()).toContain(code)
    expect(await knows(code)).toBe(false)
  }
  expect(await knows('EFGH')).toBe(true)
})

it('[OPS-09] the page is always asked again, its files never', async () => {
  const folder = temporary()
  mkdirSync(join(folder, 'web', 'assets'), { recursive: true })
  for (const name of ['index.html', 'assets/a.js']) writeFileSync(join(folder, 'web', name), 'x')
  const { http } = await serve(undefined, folder)
  for (const url of ['/', '/ABCD']) {
    expect((await http.inject(url)).headers['cache-control']).toBe('no-cache')
  }
  expect((await http.inject('/assets/a.js')).headers['cache-control']).toContain('immutable')
})
