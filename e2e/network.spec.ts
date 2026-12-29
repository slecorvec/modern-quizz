import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { connect, createServer, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { join, openGame, show, smallLibrary, stillPhases, withServer, words } from './helpers.ts'

const w = words.fr
const others = ['Tout le monde veut prendre sa place', 'Questions pour un champion']
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const asked = (page: Page) => page.locator('h1.question, section.question > h1')
const revealed = (page: Page) => page.getByText(w.answer)

/** A network that can go silent without closing anything, as in a tunnel. */
async function network(to: number) {
  let silent = false
  const ends = new Set<Socket>()
  const server = createServer((near) => {
    const far = connect(to, '127.0.0.1')
    for (const [from, other] of [[near, far], [far, near]] as const) {
      ends.add(from)
      from.on('data', (data) => other.write(data))
      from.on('error', () => {})
      from.on('close', () => {
        ends.delete(from)
        other.destroy()
      })
      if (silent) from.pause()
    }
  })
  await once(server.listen(0, '127.0.0.1'), 'listening')
  return {
    port: (server.address() as AddressInfo).port,
    cut: () => {
      silent = true
      for (const end of ends) end.pause()
    },
    mend: () => {
      silent = false
      for (const end of ends) end.resume()
    },
    close: () => {
      server.close()
      for (const end of ends) end.destroy()
    },
  }
}

async function freePort() {
  const server = createServer()
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const { port } = server.address() as AddressInfo
  await once(server.close(), 'close')
  return port
}

/** The real program, in its own process, behind a network of its own. */
const test = base.extend<{
  program: { port: number; start: () => Promise<void>; stop: () => Promise<void> }
  line: Awaited<ReturnType<typeof network>>
  baseURL: string
}>({
  program: async ({}, use) => {
    const folder = mkdtempSync(path(tmpdir(), 'quiz-network-'))
    const kinds = { truefalse: { questions: 3, limit: 60 } }
    const phases = { ...stillPhases, reading: 0.5, resume: 1 }
    writeFileSync(path(folder, 'rules.json'), JSON.stringify({ kinds, phases }))
    const port = await freePort()
    let running: ChildProcess | undefined
    const start = async () => {
      running = spawn(process.execPath, ['server/main.ts'], {
        cwd: path(import.meta.dirname, '..'),
        env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: folder },
        stdio: ['ignore', 'ignore', 'inherit'],
      })
      const healthy = () =>
        fetch(`http://127.0.0.1:${port}/healthz`).then(
          ({ ok }) => ok,
          () => false,
        )
      await expect.poll(healthy, { intervals: [100], timeout: 15_000 }).toBe(true)
    }
    const stop = async () => {
      if (!running || running.exitCode !== null) return
      const exit = once(running, 'exit')
      running.kill()
      await exit
    }
    await start()
    await use({ port, start, stop })
    await stop()
  },
  line: async ({ program }, use) => {
    const line = await network(program.port)
    await use(line)
    line.close()
  },
  baseURL: async ({ line }, use) => use(`http://127.0.0.1:${line.port}`),
})

test('[BACK-10] a network cut, then a restart of the server', async ({ browser, program, line }) => {
  const { host, code } = await openGame(browser, 'fr', 1, others)
  const ana = await join(browser, 'fr', code, 'Ana')
  const screens = [host, ana]
  const lost = (page: Page) => page.getByText('Connexion perdue')
  const next = () => button(host, w.next).click()
  const found = async () => {
    for (const page of screens) await expect(lost(page)).toBeHidden({ timeout: 10_000 })
    await expect(button(ana, 'Menu')).toHaveText(/Ana\s*25 pts\s*1er/)
    await expect(host.locator('aside li')).toHaveText('1 Ana 25')
  }
  await button(host, w.start).click()
  await host.getByRole('button', { name: /^Joueurs/ }).click()
  await button(host, '+25').click()
  await button(host, 'Fermer').click()
  await next()
  await expect(button(ana, w.pass)).toBeEnabled()
  await found()

  line.cut()
  await Promise.all(screens.map((page) => expect(lost(page)).toBeVisible({ timeout: 10_000 })))
  line.mend()
  await found()
  // The question ended meanwhile, without the phone.
  for (const page of screens) await expect(revealed(page)).toBeVisible()

  await next()
  await expect(button(ana, w.pass)).toBeEnabled()
  await program.stop()
  await Promise.all(screens.map((page) => expect(lost(page)).toBeVisible({ timeout: 10_000 })))
  await program.start()
  await found()
  for (const page of screens) {
    await expect(page.getByRole('heading', { name: 'Pause' })).toBeVisible()
  }
  await button(host, w.resume).click()
  await expect(button(ana, w.pass)).toBeEnabled()
  expect(await asked(ana).textContent()).toBe(await asked(host).textContent())
})

withServer({
  library: smallLibrary(),
  rules: {
    phases: { ...stillPhases, reading: 0.5 },
    network: { readyWait: 40 },
    kinds: { truefalse: { questions: 2, limit: 60 } },
  },
})('[BACK-11] a locked phone is not waited for', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, others)
  let locked = false
  const ana = await join(browser, 'fr', code, 'Ana', (page) =>
    page.routeWebSocket('**/ws', (phone) => {
      const server = phone.connectToServer()
      phone.onMessage((message) => {
        // A locked phone loads nothing.
        if (!(locked && JSON.parse(String(message)).type === 'ready')) server.send(message)
      })
    }),
  )
  const bob = await join(browser, 'fr', code, 'Bob')
  const lock = async (now: boolean) => {
    locked = now
    await show(ana, !now)
  }
  const next = () => button(host, w.next).click()
  const secondsLeft = async (page: Page) =>
    parseInt((await page.getByRole('timer').getAttribute('aria-label'))!)

  await lock(true)
  await expect(host.locator('.crowd .away')).toHaveText('Ana (absent)', { timeout: 10_000 })
  await button(host, w.start).click()
  await next()
  await expect(button(bob, w.pass)).toBeEnabled()
  await expect.poll(() => secondsLeft(host)).toBeLessThan(58)
  await lock(false)
  await expect(asked(ana)).toHaveText((await asked(host).textContent())!)
  const [there, here] = await Promise.all([host, ana].map(secondsLeft))
  expect(Math.abs(there! - here!)).toBeLessThanOrEqual(1)
  // Back in the game: now it is waited for.
  await button(bob, w.pass).click()
  await expect(host.getByText('1/2 réponses')).toBeVisible()
  await button(ana, w.pass).click()
  await expect(revealed(host)).toBeVisible()

  await lock(true)
  const line = host.locator('aside li').filter({ hasText: 'Ana' })
  await expect(line).toContainText('absent', { timeout: 10_000 })
  await next()
  await expect(button(bob, w.pass)).toBeEnabled()
  await button(bob, w.pass).click()
  await expect(revealed(host)).toBeVisible()
})
