import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, it } from 'vitest'
import { WebSocket } from 'ws'
import { QuizClient, type Socket } from '../shared/client.ts'
import type { ClientMessage, ErrorCode } from '../shared/messages.ts'
import { settings } from './helpers.ts'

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
    const phases = { intro: 0.2, reading: 0.2, reveal: 0.3, ranking: 0.2, themeChoice: 0.1 }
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
        open: () => new WebSocket(`${url.replace('http', 'ws')}/ws`) as unknown as Socket,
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
})
