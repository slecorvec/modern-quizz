import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from '@playwright/test'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import type { HostView, PlayerView, ServerMessage, View } from '../shared/messages.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Kind, Settings } from '../shared/types.ts'
import { kindNames } from '../e2e/helpers.ts'
import playwright from '../playwright.config.ts'
import { answerOf, phone } from './players.ts'
import { credits, openTierList, tiers, tournament } from './tier-list.ts'

/**
 * The demo of GitHub Pages and the pictures of the README: plays a game with simulated players, and keeps a
 * picture of each screen. `npm run demo`, once the web app is built; the result is in `demo/dist`.
 */
const out = join(import.meta.dirname, 'dist')
const shots = join(out, 'screens')
rmSync(out, { recursive: true, force: true })
mkdirSync(shots, { recursive: true })

/** Without the rounds whose music, clips or pictures are under copyright: this is published. */
const kinds: Kind[] = ['risk', 'truefalse', 'hints', 'estimate', 'timeline', 'list', 'pair', 'chain', 'letters', 'flags']
const settings: Partial<Settings> = {
  rounds: kinds.length,
  kinds,
  themes: ['general', 'geography', 'history', 'science', 'animals', 'nature', 'food', 'sport', 'screen', 'video-games'],
  questions: Object.fromEntries(
    kinds.filter((kind) => kind !== 'chain').map((kind) => [kind, kind === 'letters' ? 1 : 3]),
  ),
  tokens: true,
  star: false,
  media: [],
  guests: false,
  duels: false,
  pot: false,
  adaptive: false,
}

const folder = mkdtempSync(join(tmpdir(), 'quiz-demo-'))
const config = readConfig({ DATA_DIR: folder, LOG_LEVEL: 'off' })
config.publicUrl = 'https://quiz.example.org'
config.rules = mergeRules({ phases: { resume: 1 } })
const { library } = loadLibrary(config.packFolders)
const app = await createApp(config, library, new Store(join(folder, 'quiz.sqlite')))
await app.http.listen({ port: 0, host: '127.0.0.1' })
const { port } = app.http.server.address() as AddressInfo
const address = `http://127.0.0.1:${port}`

// --- Pictures ----------------------------------------------------------------------------------

interface Step {
  id: string
  fr: string
  en: string
  main?: string
  phone?: string
}
const steps: Step[] = []
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function keep(id: string, [fr, en]: [string, string], screens: { main?: Page; phone?: Page }) {
  // The colours of the screens change slowly.
  await wait(700)
  const step: Step = { id, fr, en }
  for (const [name, page] of Object.entries(screens) as ['main' | 'phone', Page][]) {
    step[name] = `screens/${id}-${name}.png`
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(out, step[name]), fullPage: name === 'phone' })
  }
  steps.push(step)
  console.log(id)
}

const browser = await chromium.launch(playwright.use?.launchOptions)
/** Every page tells its last view, and lets this script talk in its place. */
async function open(size: { width: number; height: number }, scale: number) {
  const context = await browser.newContext({
    locale: 'fr-FR',
    viewport: size,
    deviceScaleFactor: scale,
    colorScheme: 'dark',
    ...(size.width < 600 && { isMobile: true, hasTouch: true }),
  })
  await context.addInitScript(() => {
    const Real = WebSocket
    window.WebSocket = class extends Real {
      constructor(url: string | URL) {
        super(url)
        Object.assign(window, { demoSocket: this })
      }
    }
  })
  const page = await context.newPage()
  const seen: { view: View | null } = { view: null }
  page.on('websocket', (socket) =>
    socket.on('framereceived', ({ payload }) => {
      const message = JSON.parse(String(payload)) as ServerMessage
      if (message.type === 'view') seen.view = message.view
    }),
  )
  const say = (message: object) =>
    page.evaluate((text) => (window as unknown as { demoSocket: WebSocket }).demoSocket.send(text), JSON.stringify(message))
  return { context, page, seen, say }
}
async function until(what: string, test: () => boolean, ms = 20_000) {
  for (const end = Date.now() + ms; !test(); await wait(25)) {
    if (Date.now() > end) throw new Error(`The demo waited too long for: ${what}`)
  }
}

const main = await open({ width: 1920, height: 1080 }, 1)
const lea = await open({ width: 390, height: 844 }, 2)
const host = () => main.seen.view as HostView
const own = () => lea.seen.view as PlayerView

// --- Before the game ---------------------------------------------------------------------------

await main.page.goto(address)
await keep('home', ["L'accueil", 'The home page'], { main: main.page })
await main.page.goto(`${address}/new`)
await main.page.getByRole('button', { name: 'Créer la partie' }).waitFor()
await keep('setup', ['Les réglages de la partie', 'The settings of the game'], { main: main.page })
await main.page.route('**/api/games', (route) =>
  route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), ...settings }) }),
)
await main.page.getByRole('button', { name: 'Créer la partie' }).click()
await main.page.waitForURL(/\/host\/[A-Z]{4}$/)
const code = main.page.url().slice(-4)

await lea.page.goto(`${address}/${code}`)
await lea.page.getByLabel('Ton pseudo').fill('Léa')
await keep('join', ['Rejoindre avec le QR code', 'Joining with the QR code'], { main: main.page, phone: lea.page })
await lea.page.getByRole('button', { name: 'Jouer' }).click()
await until('the first player', () => host()?.players === 1)
await lea.say({ type: 'team', do: 'create', name: 'Les Renards' })

/** Nobody looks at a kind of round already shown. */
let quick = false
/** What a phone has already answered or voted on. */
const done = new Set<string>()
const others = ['Hugo', 'Chloé', 'Inès', 'Tom', 'Jade'].map((nick) =>
  phone(port, code, (client, view) => {
    const { question } = view
    if (view.phase === 'question' && question && client.open && !view.answer) {
      const key = `${nick} ${question.id}`
      if (done.has(key)) return
      done.add(key)
      setTimeout(() => client.answer(answerOf(view, library, 'fr')), (quick ? 200 : 1800) + Math.random() * (quick ? 800 : 2000))
    }
    // Two of them are always ready, and the others never: the game goes on when this script says so.
    const page = view.ready?.page
    if (page !== undefined && ['Hugo', 'Tom'].includes(nick) && !done.has(`${nick} page ${page}`)) {
      done.add(`${nick} page ${page}`)
      client.send({ type: 'go', page, on: true })
    }
    for (const word of view.phase === 'vote' ? (view.vote?.words ?? []) : []) {
      if (word.said === null) setTimeout(() => client.send({ type: 'vote', question: question!.id, word: word.id, ok: word.id % 2 === 0 }), 3000)
    }
  }),
)
const names = ['Hugo', 'Chloé', 'Inès', 'Tom', 'Jade']
await until('the other phones', () => others.every((client) => client.welcome !== null))
others.forEach((client, i) => client.send({ type: 'join', nick: names[i]! }))
await until('their nicknames', () => host().players === 6)
const team = (name: string) => host().teams!.find((one) => one.name === name)?.id
await until('the first team', () => team('Les Renards') !== undefined)
others[0]!.send({ type: 'team', do: 'join', team: team('Les Renards')! })
others[1]!.send({ type: 'team', do: 'create', name: 'Les Loutres' })
await until('the second team', () => team('Les Loutres') !== undefined)
others[2]!.send({ type: 'team', do: 'join', team: team('Les Loutres')! })
await until('the teams', () => host().teams!.every(({ members }) => members.length === 2))
await keep('lobby', ["La salle d'attente et les équipes", 'The lobby and the teams'], { main: main.page, phone: lea.page })

// --- The game ----------------------------------------------------------------------------------

const names_: Record<string, [string, string]> = {
  intro: ['la règle', 'the rule'],
  question: ['la question', 'the question'],
  vote: ['le vote', 'the vote'],
  reveal: ['la réponse', 'the answer'],
}
const title = (view: HostView, phase: string): [string, string] => {
  const name = view.interlude ? ['Mini-jeu', 'Mini-game'] : [kindName(view.round!.kind, 'fr'), kindName(view.round!.kind, 'en')]
  return [`${name[0]} : ${names_[phase]![0]}`, `${name[1]}: ${names_[phase]![1]}`]
}
const kindName = (kind: Kind, lang: 'fr' | 'en') => kindNames[lang][kind]
const admin = (what: string) => main.say({ type: 'admin', action: { do: what } })
const both = { main: main.page, phone: lea.page }
const kept = new Set<string>()
/** The first time of each kind of round, and of the mini-games. */
const first = (view: HostView, phase: string) => {
  const key = `${view.interlude ? 'minigame' : view.round!.kind}-${phase}`
  if (kept.has(key)) return null
  kept.add(key)
  return key
}
const at = (view: HostView) => `${view.phase} ${view.round?.index} ${view.question?.id} ${view.interlude?.kind}`

await admin('start')
await until('the start', () => host().phase !== 'lobby')
await until('the programme', () => host().phase === 'plan' && own().phase === 'plan')
await keep('plan', ['Au programme de la partie', 'The programme of the game'], both)
await admin('next')
await until('the first round', () => host().phase !== 'plan')
while (host().phase !== 'podium') {
  const view = host()
  const now = at(view)
  const { phase } = view
  const shown = phase in names_ ? first(view, phase) : null
  if (phase === 'reading' || phase === 'loading') quick = kept.has(`${view.interlude ? 'minigame' : view.round!.kind}-question`)
  if (phase === 'question') {
    await until('the answers to open', () => own().openAt !== null && Date.now() > own().openAt! + 200)
    if (shown) await wait(800)
    if (shown) await keep(shown, title(view, phase), both)
    const { question } = own()
    if (own().phase === 'question' && question) {
      await lea.say({ type: 'answer', question: question.id, answer: answerOf(own(), library, 'fr'), seconds: (Date.now() - own().openAt!) / 1000 })
    }
    await until('the end of the question', () => at(host()) !== now, 100_000)
    continue
  }
  if (shown) await keep(shown, title(view, phase), both)
  else if (phase === 'ranking' && !kept.has('ranking')) {
    kept.add('ranking')
    await keep('ranking', ['Le classement entre deux manches', 'The ranking between two rounds'], both)
  }
  if (at(host()) === now && phase !== 'loading') await admin('next')
  await until(`the end of ${now}`, () => at(host()) !== now)
}
await wait(1500)
await keep('podium', ['Le podium et le bilan', 'The podium and the summary'], both)

// --- The tier list ------------------------------------------------------------------------------

for (const [id, table, choices, titles] of [
  ['tier-list', tiers(), [0, 1], ['Tier list : on vote sur les téléphones', 'Tier list: voting on the phones']],
  ['tournament', tournament(), [0, 1], ['Tier list : le tournoi', 'Tier list: the tournament']],
] as const) {
  const wide = await open({ width: 1920, height: 1080 }, 1)
  const voters = await Promise.all([0, 1, 2].map(() => open({ width: 390, height: 844 }, 2)))
  const page = await openTierList(wide.context, address, table, voters.map(({ page }) => page), [...choices])
  await keep(id, [...titles], { main: page, phone: voters[0]!.page })
  for (const { context } of [wide, ...voters]) await context.close()
}

// --- The pages ---------------------------------------------------------------------------------

writeFileSync(join(out, 'steps.json'), JSON.stringify({ steps, credits }))
for (const file of ['index.html']) copyFileSync(join(import.meta.dirname, file), join(out, file))
copyFileSync(join(import.meta.dirname, '../web/public/icon.svg'), join(out, 'icon.svg'))
// The README shows some of these pictures: a name changed here would break it.
const shown = [...readFileSync(join(import.meta.dirname, '../README.md'), 'utf8').matchAll(/screens\/[\w-]+\.png/g)]
const missing = shown.map(([name]) => name).filter((name) => !existsSync(join(out, name)))
if (shown.length === 0 || missing.length > 0) throw new Error(`Pictures of the README not found: ${missing.join()}`)
for (const client of others) client.stop()
await browser.close()
await app.close()
console.log(`${steps.length} steps in ${out}`)
process.exit(0)
