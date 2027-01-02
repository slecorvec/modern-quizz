import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

/** What the installers hold, with the name of each system. */
const executable = [
  'linux-unpacked/knowledge-party',
  'win-unpacked/Knowledge Party.exe',
  'mac-arm64/Knowledge Party.app/Contents/MacOS/Knowledge Party',
]
  .map((path) => join(import.meta.dirname, 'dist', path))
  .find((path) => existsSync(path))!

const { PORT: _port, HOST: _host, DATA_DIR: _data, ...env } = process.env as Record<string, string>
const temporary = () => mkdtempSync(join(tmpdir(), 'quiz-desktop-'))
/** The virtual machines of the CI, and the containers, do not allow the sandbox of Chromium on Linux. */
const args = (folder: string) => [
  `--user-data-dir=${folder}`,
  '--lang=fr',
  ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
]

const opened: ElectronApplication[] = []
test.afterEach(async () => {
  for (const one of opened.splice(0)) await one.close().catch(() => {})
})
async function launch(folder: string) {
  const app = await _electron.launch({ executablePath: executable, args: args(folder), env })
  opened.push(app)
  const page = await app.firstWindow()
  await expect(page.getByRole('heading', { name: 'Knowledge Party' })).toBeVisible()
  return { app, page }
}

async function createGame(page: Page) {
  await page.getByRole('link', { name: 'Créer une partie' }).click()
  await page.getByRole('button', { name: 'Créer la partie' }).click()
  await page.waitForURL(/\/host\/[a-z]{4}/i)
  return new URL(page.url()).pathname.split('/')[2]!.toUpperCase()
}

/** Joins as a phone does, at the address it reads in the QR code. */
function joinAt(base: string, code: string, nick: string) {
  return new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`)
    setTimeout(() => reject(new Error(`no answer at ${base}`)), 10_000).unref()
    socket.onerror = () => reject(new Error(`${base} refused`))
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'hello', role: 'player', code }))
      socket.send(JSON.stringify({ type: 'join', nick }))
    }
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(String(data)) as { type: string; code?: string }
      if (message.type === 'error') reject(new Error(message.code))
      if (message.type !== 'view') return
      socket.close()
      resolve()
    }
  })
}

/** The entry of the menu on the addresses, then what it offers. */
const menuOf = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => {
    const entry = Menu.getApplicationMenu()!.items[0]!.submenu!.items[0]!
    return {
      shown: entry.label.split(': ').at(-1)!,
      offered: entry.submenu?.items.map(({ label }) => label.split(' ')[0]!) ?? [],
    }
  })

test('[DESK-01] [DESK-03] a phone joins at the address of the network, and the game survives a restart', async () => {
  const folder = temporary()
  const first = await launch(folder)
  const code = await createGame(first.page)
  const { shown } = await menuOf(first.app)
  const own = Object.values(networkInterfaces()).flatMap((list = []) => list.map(({ address }) => address))
  expect(own).toContain(shown.split(':')[0])
  expect(shown).not.toMatch(/^127\./)
  await expect(first.page.getByText(shown).first()).toBeVisible()
  await joinAt(`http://${shown}`, code, 'Zoé')
  await expect(first.page.getByRole('listitem').filter({ hasText: 'Zoé' })).toBeVisible()
  const stopped = once(first.app.process(), 'exit')
  await first.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close()).catch(() => {})
  expect((await stopped)[0]).toBe(0)
  expect(existsSync(join(folder, 'data', 'quiz.sqlite'))).toBe(true)

  const second = await launch(folder)
  await second.page.getByRole('link', { name: code }).click()
  await expect(second.page.getByRole('listitem').filter({ hasText: 'Zoé' })).toBeVisible()
})

test('[DESK-02] the menu changes the address of the QR code', async () => {
  const { app, page } = await launch(temporary())
  await createGame(page)
  // One more network, whatever the computer has.
  await app.evaluate(() => {
    const os = process.getBuiltinModule('node:os')
    const real = os.networkInterfaces
    const more = { address: '10.99.0.1', family: 'IPv4', internal: false } as ReturnType<typeof real>[string]
    os.networkInterfaces = () => ({ ...real(), docker9: [more] }) as ReturnType<typeof real>
    process.getBuiltinModule('node:module').syncBuiltinESMExports()
  })
  await page.reload()
  const last = '10.99.0.1'
  await expect.poll(async () => (await menuOf(app)).offered.at(-1)).toBe(last)
  expect((await menuOf(app)).shown).not.toContain(last)
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()!.items[0]!.submenu!.items[0]!.submenu!.items.at(-1)!.click()
  })
  await expect(page.getByText(`${last}:`).first()).toBeVisible()
  expect((await menuOf(app)).shown).toMatch(new RegExp(`^${last}:`))
})

test('[DESK-04] another program has the port: the application takes another one', async () => {
  const other = createServer((_request, response) => response.end('other')).listen(8080, '127.0.0.1')
  await once(other, 'listening')
  try {
    const folder = temporary()
    const first = await launch(folder)
    const { port } = new URL(first.page.url())
    expect(port).not.toBe('8080')
    const code = await createGame(first.page)
    await first.app.close()
    const { page } = await launch(folder)
    expect(new URL(page.url()).port).toBe(port)
    await page.getByRole('link', { name: code }).click()
    await expect(page.getByRole('button', { name: 'Fermer la partie' })).toBeVisible()
  } finally {
    other.close()
  }
})

test('[DESK-05] a second start leaves the place to the first', async () => {
  const folder = temporary()
  const { app, page } = await launch(folder)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]!.focus = () => void Object.assign(globalThis, { shown: true })
  })
  const second = spawn(executable, args(folder), { env, stdio: 'ignore' })
  const [code] = (await once(second, 'exit')) as [number]
  expect(code).toBe(0)
  await expect.poll(() => app.evaluate(() => (globalThis as { shown?: boolean }).shown)).toBe(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Knowledge Party' })).toBeVisible()
})

test('[DESK-06] another site opens in the browser, and is granted nothing', async () => {
  const { app, page } = await launch(temporary())
  await app.evaluate(({ shell }) => {
    const asked: string[] = []
    Object.assign(globalThis, { asked })
    shell.openExternal = async (url) => void asked.push(url)
  })
  const asked = () => app.evaluate(() => (globalThis as unknown as { asked: string[] }).asked)
  await page.locator('a[href^="https://github.com"]').click()
  await expect.poll(asked).toEqual(['https://github.com/slecorvec/modern-quizz'])
  await page.evaluate(() => void (location.href = 'https://example.org/'))
  await expect.poll(asked).toHaveLength(2)
  expect(app.windows()).toHaveLength(1)
  expect(new URL(page.url()).hostname).toBe('localhost')

  const permission = () => page.evaluate(() => Notification.requestPermission())
  expect(await permission()).toBe('granted')
  // The same computer under another name is another site.
  await app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows()[0]!.loadURL(url), page.url().replace('localhost', '127.0.0.1'))
  // Electron knows of the new page before the test does.
  await page.waitForURL(/127\.0\.0\.1/)
  expect(await permission()).toBe('denied')
  await page.evaluate(() => document.documentElement.requestFullscreen())
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true)
})

test('[DESK-09] a pack left out is named in the data folder', async () => {
  const folder = temporary()
  mkdirSync(join(folder, 'data', 'packs', 'untitled'), { recursive: true })
  await launch(folder)
  expect(readFileSync(join(folder, 'data', 'problems.txt'), 'utf8')).toContain('untitled')
})

test('[DESK-10] quits while the page still loads', async () => {
  const app = await _electron.launch({ executablePath: executable, args: args(temporary()), env })
  opened.push(app)
  const stopped = once(app.process(), 'exit')
  await app
    .evaluate(({ app, BrowserWindow }) => {
      const timer = setInterval(() => {
        if (!BrowserWindow.getAllWindows()[0]?.webContents.isLoading()) return
        clearInterval(timer)
        app.quit()
      }, 1)
    })
    .catch(() => {})
  expect((await stopped)[0]).toBe(0)
})
