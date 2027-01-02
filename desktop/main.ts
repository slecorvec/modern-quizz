import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { connect, type AddressInfo } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, Menu, session, shell } from 'electron'
import type { App } from '../server/app.ts'
import { readConfig, type Config } from '../server/config.ts'
import { start } from '../server/start.ts'
import { addressesOf, routeAddress, type Address } from './addresses.ts'

/** The whole application on one computer: the server, and a window for the main screen. */

const texts = {
  fr: {
    file: 'Fichier',
    address: 'Adresse du QR code :',
    noAddress: 'Aucun réseau',
    data: 'Ouvrir le dossier des données',
    notes: 'Nouveautés de la version',
    quit: 'Quitter',
    view: 'Affichage',
    reload: 'Recharger',
    fullScreen: 'Plein écran',
    zoomIn: 'Agrandir',
    zoomOut: 'Réduire',
    zoomReset: 'Taille normale',
  },
  en: {
    file: 'File',
    address: 'Address of the QR code:',
    noAddress: 'No network',
    data: 'Open the data folder',
    notes: 'What is new in version',
    quit: 'Quit',
    view: 'View',
    reload: 'Reload',
    fullScreen: 'Full screen',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomReset: 'Normal size',
  },
}

let server: App | null = null
let window: BrowserWindow | null = null

// Two servers would share one database.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', (event) => {
    if (!server) return
    event.preventDefault()
    const closing = server.close()
    server = null
    // Once prevented, a quit asked with the window open cannot be asked again.
    void closing.finally(() => app.exit())
  })
  app.whenReady().then(open).catch((error: Error) => {
    dialog.showErrorBox(app.name, error.message)
    app.exit(1)
  })
} else {
  app.exit()
}

/** Someone already listens there, perhaps on this computer only, which would not keep us from listening. */
async function taken(port: number) {
  const socket = connect({ host: 'localhost', port })
  try {
    await once(socket, 'connect')
    return true
  } catch {
    return false
  } finally {
    socket.destroy()
  }
}

function lastPort(file: string) {
  try {
    const port = Number(readFileSync(file, 'utf8'))
    return Number.isInteger(port) && port > 0 && port < 65536 ? port : null
  } catch {
    return null
  }
}

async function open() {
  const config = readConfig({
    DATA_DIR: join(app.getPath('userData'), 'data'),
    // The phones come straight from the local network.
    PROXIES: '0',
    ...process.env,
  })
  // Started from an icon, nobody sees what the server prints.
  const problems: string[] = []
  server = await start(config, (text) => problems.push(text))
  writeFileSync(join(config.dataFolder, 'problems.txt'), problems.map((text) => `${text}\n`).join(''))

  const { http } = server
  const listen = (port: number) => http.listen({ port, host: config.host })
  // The window and the phones keep the keys of their games by address: the port stays the same.
  const memory = join(app.getPath('userData'), 'port')
  const wanted = (!process.env['PORT'] && lastPort(memory)) || config.port
  if (await taken(wanted)) await listen(0)
  // Windows keeps some ports for itself.
  else await listen(wanted).catch(() => listen(0))
  const { port } = http.server.address() as AddressInfo
  writeFileSync(memory, String(port))
  // By its name: YouTube refuses some videos to a site that has only an address.
  await show(config, port, `http://localhost:${port}`)
}

async function show(config: Config, port: number, origin: string) {
  const own = (url: string) => URL.canParse(url) && new URL(url).origin === origin
  const outside = (url: string) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
  }
  // Electron grants everything by default, to the frames of YouTube and Deezer too.
  session.defaultSession.setPermissionRequestHandler((_contents, permission, answer, { requestingUrl }) => {
    answer(permission === 'fullscreen' || own(requestingUrl))
  })

  window = new BrowserWindow({ width: 1280, height: 800, backgroundColor: '#0c1630' })
  const { webContents } = window
  webContents.setWindowOpenHandler(({ url }) => {
    outside(url)
    return { action: 'deny' }
  })
  webContents.on('will-navigate', (event) => {
    if (own(event.url)) return
    event.preventDefault()
    outside(event.url)
  })
  window.on('enter-full-screen', () => window?.setMenuBarVisibility(false))
  window.on('leave-full-screen', () => window?.setMenuBarVisibility(true))
  window.on('closed', () => (window = null))

  /** Only the host knows better than we do which network the phones are on. */
  let chosen: string | null = null
  const fixed = config.publicUrl
  const refresh = async () => {
    const found = addressesOf(networkInterfaces(), await routeAddress())
    const address = found.find((one) => one.address === chosen)?.address ?? found[0]?.address
    config.publicUrl = fixed ?? (address ? `http://${address}:${port}` : null)
    setMenu(config, fixed ? [] : found, (one) => {
      chosen = one.address
      void refresh().then(() => webContents.reload())
    })
  }
  // The wifi may have changed since the last page.
  webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) void refresh()
  })
  await refresh()
  // It fails when one quits before the end of the page, which is no error to show.
  void window.loadURL(origin).catch(() => {})
}

function setMenu(config: Config, found: Address[], choose: (address: Address) => void) {
  const t = app.getLocale().startsWith('fr') ? texts.fr : texts.en
  const version = app.getVersion()
  const releases = 'https://github.com/slecorvec/modern-quizz/releases'
  const host = config.publicUrl && new URL(config.publicUrl).host
  const addresses = found.map((one) => ({
    label: `${one.address} (${one.name})`,
    type: 'radio' as const,
    checked: host?.split(':')[0] === one.address,
    click: () => choose(one),
  }))
  const menu = Menu.buildFromTemplate([
    {
      label: t.file,
      submenu: [
        {
          label: `${t.address} ${host ?? t.noAddress}`,
          ...(addresses.length > 0 ? { submenu: addresses } : { enabled: false }),
        },
        { label: t.data, click: () => void shell.openPath(config.dataFolder) },
        {
          label: `${t.notes} ${version}`,
          click: () => void shell.openExternal(`${releases}/tag/v${version}`),
        },
        { type: 'separator' },
        { label: t.quit, role: 'quit' },
      ],
    },
    // Without it, a Mac has no keyboard shortcut to copy and paste.
    ...(process.platform === 'darwin' ? [{ role: 'editMenu' as const }] : []),
    {
      label: t.view,
      submenu: [
        { label: t.reload, role: 'reload' },
        { label: t.fullScreen, role: 'togglefullscreen' },
        { type: 'separator' },
        { label: t.zoomIn, role: 'zoomIn' },
        { label: t.zoomOut, role: 'zoomOut' },
        { label: t.zoomReset, role: 'resetZoom' },
      ],
    },
  ])
  Menu.setApplicationMenu(menu)
}
