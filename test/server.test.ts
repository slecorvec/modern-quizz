import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, it } from 'vitest'
import { WebSocket } from 'ws'
import { QuizClient, type Socket } from '../shared/client.ts'
import type { ClientMessage, ErrorCode } from '../shared/messages.ts'
import { settings } from './helpers.ts'
import { device } from '../web/src/lib/device.ts'

/** The real entry point, in its own process, with its own data folder. */

const root = join(import.meta.dirname, '..')
const cleanups: (() => unknown)[] = []
afterAll(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  server.close()
  await once(server, 'close')
  return port
}

async function until(test: () => boolean, what: () => string, ms = 20_000) {
  const end = Date.now() + ms
  while (!test()) {
    if (Date.now() > end) throw new Error(`Never happened: ${what()}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

/** Runs the server until it listens, or until it stops by itself. */
async function start(folder: string, settings: Record<string, string> = {}) {
  const port = await freePort()
  const child = spawn(process.execPath, ['server/main.ts'], {
    cwd: root,
    env: {
      DATA_DIR: folder,
      HOST: '127.0.0.1',
      PORT: String(port),
      ...settings,
    },
  })
  const state = { log: '', code: null as number | null }
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (data) => (state.log += String(data)))
  }
  const closed = once(child, 'close').then(([code]) => (state.code = code as number))
  const stop = async () => {
    child.kill()
    await closed
  }
  cleanups.push(stop)
  await until(() => state.code !== null || state.log.includes('Listening'), () => state.log)
  return { state, stop, url: `http://127.0.0.1:${port}` }
}
const temporary = () => mkdtempSync(join(tmpdir(), 'quiz-'))

/**
 * A socket stopped while it connects says so by an error, as with a player who has just been removed and
 * whose phone tries again. A browser only logs it, but without a listener it ends the process here.
 */
function socketTo(url: string, headers: Record<string, string> = {}) {
  const socket = new WebSocket(`${url.replace('http', 'ws')}/ws`, { headers })
  socket.on('error', () => {})
  return socket as unknown as Socket
}

describe.concurrent('server', () => {
  it('[OPS-03] starts without any setting, not with a wrong address', async ({ expect }) => {
    const { state, url } = await start(temporary())
    expect(state.code, state.log).toBeNull()
    expect((await fetch(`${url}/healthz`)).status).toBe(200)

    const { state: wrong } = await start(temporary(), { PUBLIC_URL: 'quiz.example.org' })
    expect(wrong.code, wrong.log).toBeGreaterThan(0)
    expect(wrong.log).toMatch(/PUBLIC_URL.* https:/)
    // One line for a person, not a stack trace.
    expect(wrong.log.trim().split('\n')).toHaveLength(1)
  }, 40_000)

  it('[PACK-03] plays the valid packs of the host and names the faulty ones', async ({ expect }) => {
    const folder = temporary()
    const phases = { plan: 0, intro: 0.2, reading: 0.2, reveal: 0.3, ranking: 0.2, themeChoice: 0.1 }
    writeFileSync(
      join(folder, 'rules.json'),
      JSON.stringify({ phases, network: { readyWait: 0.5 }, kinds: { truefalse: { questions: 6 } } }),
    )
    const setup = async (url: string) => {
      const { packs } = (await (await fetch(`${url}/api/setup`)).json()) as { packs: { name: string }[] }
      return packs.map(({ name }) => name)
    }
    const before = await start(folder)
    expect(await setup(before.url)).not.toContain('mine')
    await before.stop()

    const about = { title: 'Mine', author: 'Me', licence: '0BSD' }
    const question = (id: string, over: object = {}) => ({
      id,
      type: 'truefalse',
      theme: 'history',
      difficulty: 1,
      text: `${id}?`,
      answer: true,
      status: 'validated',
      ...over,
    })
    const pack = (name: string, description: object, ...questions: object[]) => {
      mkdirSync(join(folder, 'packs', name))
      writeFileSync(join(folder, 'packs', name, 'pack.json'), JSON.stringify(description))
      const text = JSON.stringify({ questions })
      writeFileSync(join(folder, 'packs', name, 'questions.fr.json'), text)
    }
    pack('mine', about, question('mine-1'), question('mine-2'))
    pack('untitled', { author: 'Me' }, question('untitled-1'))
    pack('uneven', about, question('uneven-1'), question('uneven-2', { answer: 'yes' }))
    writeFileSync(join(folder, 'packs', 'archive.zip'), 'PK')

    const { url, state } = await start(folder)
    for (const faulty of ['untitled', 'uneven', 'archive.zip']) expect(state.log).toContain(faulty)
    expect(state.log).not.toContain('mine')
    const names = await setup(url)
    expect(names).toContain('mine')
    expect(names).not.toContain('untitled')
    expect(names.filter((name) => name.startsWith('archive'))).toEqual([])

    // Six questions wanted, from every pack of the folder: only the three valid ones are there.
    const packs = ['mine', 'untitled', 'uneven', 'archive', 'archive.zip']
    const created = await fetch(`${url}/api/games`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(settings({ rounds: 1, kinds: ['truefalse'], themes: ['history'], packs })),
    })
    expect(created.status).toBe(200)
    const { code, key } = (await created.json()) as { code: string; key: string }
    const errors: ErrorCode[] = []
    const connect = (hello: ClientMessage, onChange: (client: QuizClient) => void) => {
      const client: QuizClient = new QuizClient({
        open: () => socketTo(url),
        hello: () => hello,
        onChange: () => onChange(client),
        onError: (error) => errors.push(error),
      })
      cleanups.push(() => client.stop())
      return client
    }
    const host = connect({ type: 'hello', role: 'host', code, key }, () => {})
    const played = new Set<string>()
    const phone = connect({ type: 'hello', role: 'player', code }, (client) => {
      if (client.welcome) client.send({ type: 'join', nick: 'Ana' })
      if (client.view?.question) played.add(client.view.question.text)
      client.answer({ mode: 'bool', value: true })
    })
    await until(() => host.view?.players === 1 && phone.view !== null, () => 'the lobby')
    host.send({ type: 'admin', action: { do: 'start' } })
    await until(() => host.view?.phase === 'podium', () => 'the podium')
    expect([...played].sort()).toEqual(['mine-1?', 'mine-2?', 'uneven-1?'])
    expect(host.view).toMatchObject({ standings: [{ name: 'Ana', score: 225 }] })
    expect(errors).toEqual([])
  }, 40_000)

  it('[THEME-05] tells the setup which sub-themes there are, and takes those that are off', async ({ expect }) => {
    const folder = temporary()
    const { url } = await start(folder)
    interface Count { lang: string; type: string; theme: string; sub?: string; group?: number; count: number }
    const { packs } = (await (await fetch(`${url}/api/setup`)).json()) as { packs: { name: string; counts: Count[] }[] }
    const french = packs.flatMap(({ counts }) => counts).filter(({ lang }) => lang === 'fr')
    const subs = new Set(french.flatMap(({ theme, sub }) => (sub ? `${theme}/${sub}` : [])))
    for (const sub of ['screen/series', 'screen/rest', 'geography/capitals']) expect(subs).toContain(sub)
    for (const theme of new Set(french.map((count) => count.theme))) {
      const named = french.filter((count) => count.theme === theme).map(({ sub }) => sub !== undefined)
      expect(new Set(named).size, theme).toBe(1)
    }
    for (const { name, counts } of packs) {
      const file = join(root, 'packs', name, 'questions.fr.json')
      const list = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { questions: { tmdb?: number }[] }).questions : []
      const told = counts.filter(({ lang }) => lang === 'fr').reduce((sum, { count }) => sum + count, 0)
      // This server has no key of TMDB: the films do not exist.
      expect(told, name).toBe(list.filter(({ tmdb }) => tmdb === undefined).length)
    }

    const create = (without: unknown) =>
      fetch(`${url}/api/games`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...settings(), without }),
      })
    const pairs = packs.flatMap(({ counts }) => counts).filter(({ type }) => type === 'pair')
    for (const lang of ['fr', 'en']) {
      const own = Map.groupBy(pairs.filter((count) => count.lang === lang), ({ group }) => group)
      expect(own.size, lang).toBeGreaterThanOrEqual(10)
      for (const list of own.values()) expect(list.reduce((sum, { count }) => sum + count, 0)).toBe(12)
    }
    expect(french.filter(({ type, group }) => type !== 'pair' && group !== undefined)).toEqual([])

    const without = ['screen/series', 'geography/rest']
    expect((await create(without)).status).toBe(200)
    expect((await create(5)).status).toBe(400)
    expect((await create(['a'.repeat(200)])).status).toBe(400)
    const logs = readdirSync(join(folder, 'logs')).map((name) => join(folder, 'logs', name))
    const lines = logs.flatMap((path) => readFileSync(path, 'utf8').trim().split('\n'))
    const created = lines.map((line) => JSON.parse(line)).filter(({ event }) => event === 'created')
    expect(created).toMatchObject([{ settings: { without } }])
  }, 40_000)

  /** A whole game of two teams behind a proxy; Bob closes his page and comes back with his recovery code. */
  async function played(settingsOfServer: Record<string, string>) {
    const folder = temporary()
    const phases = { plan: 0, intro: 0.2, reading: 0.2, reveal: 0.4, ranking: 0.2, themeChoice: 0.1 }
    const rules = { phases, network: { readyWait: 0.5 }, kinds: { truefalse: { questions: 3, limit: 5 } } }
    writeFileSync(join(folder, 'rules.json'), JSON.stringify(rules))
    const { url, state } = await start(folder, settingsOfServer)
    const created = await fetch(`${url}/api/games`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7' },
      body: JSON.stringify(
        settings({ rounds: 1, kinds: ['truefalse'], themes: ['general'], packs: ['general-knowledge'], teams: true }),
      ),
    })
    const { code, key } = (await created.json()) as { code: string; key: string }
    const keys = [key]
    const connect = (hello: ClientMessage) => {
      const client: QuizClient = new QuizClient({
        open: () => socketTo(url, { 'x-forwarded-for': '203.0.113.7' }),
        hello: () => hello,
        onChange: () => client.answer({ mode: 'bool', value: true }),
        onKey: (own) => own && keys.push(own),
      })
      cleanups.push(() => client.stop())
      return client
    }
    const me = (client: QuizClient) => (client.view?.role === 'player' ? client.view.me : null)
    const phone = async (first: ClientMessage) => {
      const client = connect({ type: 'hello', role: 'player', code })
      await until(() => client.welcome !== null, () => 'the welcome')
      client.send(first)
      await until(() => me(client) !== null, () => 'the player')
      return client
    }
    const host = connect({ type: 'hello', role: 'host', code, key })
    const ana = await phone({ type: 'join', nick: 'Anastasia' })
    ana.send({ type: 'team', do: 'create', name: 'Crocodiles' })
    const bob = await phone({ type: 'join', nick: 'Bobby' })
    const { recovery } = me(bob)!
    keys.push(recovery, me(ana)!.recovery)
    bob.stop()
    const back = await phone({ type: 'recover', recovery })
    await until(() => host.view?.teams?.length === 1, () => 'the team')
    back.send({ type: 'team', do: 'join', team: host.view!.teams![0]!.id })
    back.send({ type: 'visible', visible: true })
    back.send({ type: 'ready', question: 0 })
    await until(() => me(back)!.team !== null, () => 'the second member')
    // A third player, removed before the start: the journal names who was removed.
    const zoe = await phone({ type: 'join', nick: 'Zoe' })
    host.send({ type: 'admin', action: { do: 'remove', player: me(zoe)!.id } })
    await until(() => host.view?.players === 2, () => 'the removal')
    zoe.stop()
    host.send({ type: 'admin', action: { do: 'start' } })
    await until(() => host.view?.phase === 'podium', () => 'the podium')
    ana.send({ type: 'nonsense' } as never)
    await new Promise((resolve) => setTimeout(resolve, 200))
    host.send({ type: 'admin', action: { do: 'close' } })
    await until(() => host.view?.phase === 'closed', () => 'the end')
    const logs = join(folder, 'logs')
    const files = existsSync(logs) ? readdirSync(logs) : []
    const paths = files.map((name) => join(logs, name))
    return { folder, code, url, keys, files, paths, printed: () => state.log }
  }
  const debugging = ['connected', 'disconnected', 'invalid', 'phase', 'ready', 'visible']

  it.for<[string, string[]]>([
    ['off', []],
    ['', ['joined', 'question', 'answer', 'reveal', 'podium', 'closed']],
    ['debug', ['joined', 'question', 'answer', 'reveal', 'podium', 'closed', ...debugging]],
  ])('[LOG-04] what is written with LOG_LEVEL="%s"', { timeout: 40_000 }, async ([level, expected], { expect }) => {
    const { paths, printed, code } = await played({ LOG_LEVEL: level })
    if (level === 'off') {
      expect(paths).toEqual([])
      expect(printed()).not.toContain(code)
      return
    }
    expect(paths).toHaveLength(1)
    const lines = readFileSync(paths[0]!, 'utf8').trim().split('\n')
    const events = lines.map((line) => (JSON.parse(line) as { event: string }).event)
    expect(events).toEqual(expect.arrayContaining(expected))
    if (level === '') expect(events.filter((event) => debugging.includes(event))).toEqual([])
  })

  it('[LOG-04] a wrong LOG_LEVEL stops the server', async ({ expect }) => {
    const { state } = await start(temporary(), { LOG_LEVEL: 'loud' })
    expect(state.code, state.log).toBeGreaterThan(0)
    expect(state.log).toMatch(/LOG_LEVEL.*off, info, debug/)
  }, 40_000)

  it('[LOG-05] no key and no address in the journal, no name in what is printed', async ({ expect }) => {
    const { keys, files, paths, printed, url, code } = await played({ LOG_LEVEL: 'debug' })
    const journal = readFileSync(paths[0]!, 'utf8')
    // The admin, two players and the two recovery codes, at least.
    expect(new Set(keys).size).toBeGreaterThanOrEqual(5)
    for (const secret of [...keys, '203.0.113.7', '127.0.0.1']) {
      expect(journal).not.toContain(secret)
      expect(printed()).not.toContain(secret)
    }
    expect(journal).toContain('recovered')
    for (const word of ['Anastasia', 'Bobby', 'Crocodiles', '"answer"', 'right']) {
      expect(journal).toContain(word)
      expect(printed()).not.toContain(word)
    }
    for (const step of ['created', 'started', 'round', 'question', 'reveal', 'podium', 'closed']) {
      expect(printed()).toContain(`Game ${code}: ${step}`)
    }
    for (const path of [`logs/${files[0]}`, `data/logs/${files[0]}`, `api/logs/${files[0]}`, 'logs']) {
      expect(await (await fetch(`${url}/${path}`)).text()).not.toContain('Anastasia')
    }
  }, 40_000)

  it('[LOG-14] what only a phone or the main screen can see', async ({ expect }) => {
    const folder = temporary()
    const rules = { phases: { plan: 0, intro: 0.2, reading: 30 }, network: { readyWait: 0.5 } }
    writeFileSync(join(folder, 'rules.json'), JSON.stringify(rules))
    const { url } = await start(folder)
    const created = await fetch(`${url}/api/games`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(settings({ rounds: 1, kinds: ['film'], themes: ['screen'], packs: ['youtube-films'] })),
    })
    const { code, key } = (await created.json()) as { code: string; key: string }
    const connect = (hello: ClientMessage) => {
      const client = new QuizClient({ open: () => socketTo(url), hello: () => hello, onChange: () => {} })
      cleanups.push(() => client.stop())
      return client
    }
    const host = connect({ type: 'hello', role: 'host', code, key })
    const ana = connect({ type: 'hello', role: 'player', code })
    await until(() => ana.welcome !== null, () => 'the welcome')
    ana.send({ type: 'join', nick: 'Ana' })
    await until(() => ana.view !== null, () => 'the player')
    ana.send({ type: 'device', ...device('Mozilla/5.0 (Linux; Android 15; K) Chrome/143.0 Mobile Safari/537.36'), vibrates: 'on' })
    host.send({ type: 'admin', action: { do: 'start' } })
    const track = () => (host.view?.role === 'host' ? host.view.track : null)
    await until(() => host.view?.phase === 'loading' && track() !== null, () => 'the clip')
    host.send({ type: 'track', question: track()!.id, ok: true, start: 42 })
    await until(() => ana.view?.phase === 'reading', () => 'the question')
    ana.send({ type: 'notice', of: 'vibration', ok: false })
    for (let i = 0; i < 2000; i++) ana.send({ type: 'notice', of: 'keyboard', ok: true })

    const [file] = readdirSync(join(folder, 'logs'))
    // The server is still writing: what follows the last line break is a line half written.
    const lines = () =>
      readFileSync(join(folder, 'logs', file!), 'utf8').split('\n').slice(0, -1).map((line) => JSON.parse(line))
    const of = (event: string) => lines().filter((line) => line.event === event)
    await until(() => of('notice').length >= 999, () => 'the notices')
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(of('device')).toMatchObject([{ player: 'Ana', browser: 'Chrome 143', system: 'Android 15', vibrates: 'on' }])
    // With the device, a thousand.
    expect(of('notice')).toHaveLength(999)
    expect(of('notice').slice(0, 2)).toMatchObject([
      { player: 'Ana', question: 1, of: 'vibration', ok: false },
      { player: 'Ana', question: 1, of: 'keyboard', ok: true },
    ])
    expect(of('excerpt')).toMatchObject([{ question: 1, ok: true, start: 42 }])
    const env = { DATA_DIR: folder, TZ: 'UTC' }
    const { stdout } = spawnSync(process.execPath, ['server/timeline.ts', code], { cwd: root, env, encoding: 'utf8' })
    expect(stdout).toMatch(/Ana +plays on "Chrome 143", "Android 15", vibrations: on/)
    expect(stdout).toMatch(/Ana +is asked to vibrate: the browser REFUSES/)
    expect(stdout).toMatch(/Ana +had no keyboard under a field: it has come/)

    const phone = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko)'
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
    const agents: [string, string, string][] = [
      [`${phone} Chrome/143.0.0.0 Mobile Safari/537.36`, 'Chrome 143', 'Android 14'],
      [`${phone} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'Samsung Internet 28', 'Android 14'],
      [`${phone} Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0`, 'Edge 143', 'Android 14'],
      [`${phone} Chrome/143.0.0.0 Mobile Safari/537.36 OPR/90.0`, 'Opera 90', 'Android 14'],
      ['Mozilla/5.0 (Android 15; Mobile; rv:162.0) Gecko/162.0 Firefox/162.0', 'Firefox 162', 'Android 15'],
      [`${iphone} Version/18.2 Mobile/15E148 Safari/604.1`, 'Safari 18', 'iOS 18.2'],
      [`${iphone} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 'Chrome 143', 'iOS 18.2'],
      [`${iphone} FxiOS/162.0 Mobile/15E148 Safari/605.1.15`, 'Firefox 162', 'iOS 18.2'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:162.0) Gecko/20100101 Firefox/162.0', 'Firefox 162', 'Windows'],
      ['curl/8', 'other', 'other'],
    ]
    for (const [agent, browser, system] of agents) expect(device(agent)).toEqual({ browser, system })
  }, 60_000)

  it('[LOG-09] the command lists the games and prints one of them', async ({ expect }) => {
    const { folder, code, paths } = await played({})
    const journal = readFileSync(paths[0]!, 'utf8')
    // An older game of the same code, and one of another code.
    const older = journal.replaceAll('Anastasia', 'Zebulon')
    writeFileSync(join(folder, 'logs', `2025-01-02-${code}-1735819200000.jsonl`), `${older}{"at":"2025-`)
    const other = code === 'AAAA' ? 'BBBB' : 'AAAA'
    writeFileSync(join(folder, 'logs', `2025-06-01-${other}-1748779200000.jsonl`), '')
    const run = (...args: string[]) => {
      const env = { DATA_DIR: folder, TZ: 'UTC' }
      return spawnSync(process.execPath, ['server/timeline.ts', ...args], { cwd: root, env, encoding: 'utf8' })
    }
    const list = run()
    expect(list.status).toBe(0)
    const lines = list.stdout.trim().split('\n')
    expect(lines.map((line) => line.slice(0, 4))).toEqual([code, other, code])
    expect(lines[0]).toMatch(/3 players, 3 questions, won by Crocodiles with \d+ points/)
    expect(lines[2]).toContain('2025-01-02 12:00:00')

    const { stdout, status } = run(code.toLowerCase())
    expect(status).toBe(0)
    expect(stdout).toMatch(/^\d\d:\d\d:\d\d {2}Anastasia +joins$/m)
    expect(stdout).toMatch(/^\d\d:\d\d:\d\d {2}Bobby \(Crocodiles\) +answers true in [\d.]+ s/m)
    expect(stdout).toMatch(/^\d\d:\d\d:\d\d {2}admin +command: start$/m)
    expect(stdout).toMatch(/^\d\d:\d\d:\d\d {2}admin +command: remove "Zoe"$/m)
    expect(stdout).toMatch(/QUESTION 1: .+\n.*general-knowledge\//)
    expect(stdout).toMatch(/PODIUM\n +1\. Crocodiles: \d+ points/)
    expect(stdout).not.toContain('Zebulon')
    expect(stdout).not.toContain('undefined')

    const missing = run('ZZZZ')
    expect(missing.status).toBe(1)
    expect(missing.stderr).toContain('ZZZZ')
  }, 40_000)
})
