import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { expect, test as base, type Browser, type Page } from '@playwright/test'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { Library, type Pack } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import { mergeRules } from '../shared/rules.ts'
import { offeredKinds, type Kind, type Question, type Settings } from '../shared/types.ts'

export type Lang = 'fr' | 'en'
export const words = {
  fr: {
    newGame: 'Créer une partie',
    create: 'Créer la partie',
    nickname: 'Ton pseudo',
    play: 'Jouer',
    start: 'Lancer la partie',
    next: 'Suivant',
    flag: 'Signaler la question précédente',
    flagged: 'Signalée',
    four: '4 choix',
    pass: 'Passer',
    sent: 'Réponse envoyée',
    passed: 'Tu passes',
    answer: 'La bonne réponse',
    pause: 'Pause',
    resume: 'Reprendre',
    rounds: '−1',
    oneTheme: 'Une manche = un seul thème',
    games: 'Mini-jeux',
    duels: 'Duels',
    tokens: 'Jetons bonus',
    pot: 'Manche cagnotte',
    star: 'Étoile mystérieuse',
    guests: 'Aussi dans les autres manches',
  },
  en: {
    newGame: 'Create a game',
    create: 'Create the game',
    nickname: 'Your nickname',
    play: 'Play',
    start: 'Start the game',
    next: 'Next',
    flag: 'Flag the previous question',
    flagged: 'Flagged',
    four: '4 choices',
    pass: 'Pass',
    sent: 'Answer sent',
    passed: 'You passed',
    answer: 'The right answer',
    pause: 'Pause',
    resume: 'Resume',
    rounds: '−1',
    oneTheme: 'One round = one theme',
    games: 'Mini-games',
    duels: 'Duels',
    tokens: 'Bonus tokens',
    pot: 'Shared pot',
    star: 'Mystery star',
    guests: 'In the other rounds too',
  },
}
/** The names of the kinds of rounds, as the screens show them. */
export const kindNames: Record<Lang, Record<Kind, string>> = {
  fr: {
    risk: 'Tout le monde veut prendre sa place',
    truefalse: 'Vrai ou faux',
    hints: 'Questions pour un champion',
    estimate: 'Le Juste Prix',
    timeline: 'Dans l’ordre',
    music: 'Blind test',
    film: 'Quel film ?',
    year: 'Quelle année ?',
    witness: 'Et après ?',
    list: 'Les 12 coups de midi',
    pair: 'Burger Quiz',
    chain: 'Burger de la mort',
    picture: 'Image mystère',
    videogame: 'Retrouve le jeu vidéo',
    flags: 'Drapeaux',
    sudoku: 'Mini-sudoku',
    letters: 'Petit bac',
    ladder: 'Qui veut gagner des millions ?',
  },
  en: {
    risk: 'Choose your risk',
    truefalse: 'True or false',
    hints: 'Going for Gold',
    estimate: 'The Price Is Right',
    timeline: 'Timeline',
    music: 'Blind test',
    film: 'Which film?',
    year: 'Which year?',
    witness: 'What happens next?',
    list: 'Avoid the Intruder',
    pair: 'Salt or Pepper',
    chain: 'Chain of Death',
    picture: 'Mystery picture',
    videogame: 'Name that game',
    flags: 'Fun with Flags',
    sudoku: 'Mini sudoku',
    letters: 'Categories',
    ladder: 'Who Wants to Be a Millionaire?',
  },
}
/** Those that the setup offers. */
export const offeredNames = (lang: Lang) => offeredKinds.map((kind) => kindNames[lang][kind])
const locale = { fr: 'fr-FR', en: 'en-GB' }
const shots = process.env['SHOTS']
const sizes = [
  { width: 320, height: 568 },
  { width: 768, height: 1024 },
  { width: 1920, height: 1080 },
]
/** For the main screen only. */
const television = { width: 3840, height: 2160 }

export async function shoot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

/** Nothing may stick out sideways, whatever the width. */
export async function fits(page: Page, name: string) {
  const before = page.viewportSize()!
  for (const size of sizes) {
    await page.setViewportSize(size)
    const extra = await page.evaluate(() => {
      const width = document.documentElement.clientWidth
      const out = [...document.querySelectorAll('#app *')].filter(
        (e) => e.getBoundingClientRect().right > width + 1 && e.checkVisibility(),
      )
      return { scroll: document.documentElement.scrollWidth - width, out: out.map((e) => e.className) }
    })
    expect(extra, `${name} at ${size.width}`).toEqual({ scroll: 0, out: [] })
    await shoot(page, `${name}-${size.width}`)
  }
  await page.setViewportSize(before)
  if (name.includes('host')) await expect(page.locator('nav')).toBeInViewport({ ratio: 1 })
}

/** Options of the setup that are off in a test unless they are what it tests. */
export const extras = ['tokens', 'pot', 'star', 'guests'] as const
export type Extra = (typeof extras)[number]

/** On the setup page: these kinds of rounds only, and mini-games or duels only when they are what is tested. */
export async function choose(host: Page, lang: Lang, kinds: Kind[], games = false, duels = false, wanted: Extra[] = []) {
  // A pack may have the name of a kind of round in its title.
  const offered = host.getByRole('group', { name: lang === 'fr' ? 'Types de manches' : 'Kinds of rounds' })
  for (const kind of offeredKinds) {
    await offered.getByLabel(kindNames[lang][kind]).setChecked(kinds.includes(kind))
  }
  await host.getByLabel(words[lang].games).setChecked(games)
  await host.getByLabel(words[lang].duels).setChecked(duels)
  for (const extra of extras) {
    const box = host.getByLabel(words[lang][extra])
    // The star is not there without a picture, nor in a short game.
    if ((await box.count()) > 0 && (await box.isEnabled())) await box.setChecked(wanted.includes(extra))
  }
}

/** Changes the settings that the setup page sends: those of an older one, for instance. */
export const sends = (host: Page, change: (settings: Settings) => object) =>
  host.route('**/api/games', (route) =>
    route.continue({ postData: JSON.stringify(change(route.request().postDataJSON() as Settings)) }),
  )

export async function openGame(
  browser: Browser,
  lang: Lang,
  rounds: number,
  /** Boxes to uncheck. */
  without: string[] = [],
  /** The kinds of rounds that may be played. */
  kinds: Kind[] = ['risk', 'truefalse', 'hints'],
  difficulty?: string,
  /** Rounds that draw from every theme: the default of the setup. */
  mixed = false,
  games = false,
  duels = false,
  wanted: Extra[] = [],
) {
  const w = words[lang]
  const host = await (
    await browser.newContext({ locale: locale[lang], viewport: { width: 1280, height: 720 } })
  ).newPage()
  await host.goto('/')
  await host.getByRole('link', { name: w.newGame }).click()
  await expect(host.getByRole('button', { name: w.create })).toBeEnabled()
  for (let n = 8; n > rounds; n--) await host.getByRole('button', { name: w.rounds }).click()
  for (let n = 8; n < rounds; n++) await host.getByRole('button', { name: '+1' }).click()
  const older = kinds.includes('sudoku')
  // Rounds of sudoku only come from an older page: this one needs another kind to create a game, and
  // a library may have no question of that kind at the difficulty wanted.
  await choose(host, lang, older ? [...kinds, 'truefalse'] : kinds, games, duels, wanted)
  const levels: Record<string, string> = { Facile: 'easy', Normale: 'normal', Difficile: 'hard' }
  const level = older && difficulty ? { difficulty: levels[difficulty] } : {}
  if (older) await sends(host, (settings) => ({ ...settings, ...level, kinds }))
  else if (difficulty) await host.getByRole('radio', { name: difficulty }).check()
  for (const kind of without) await host.getByLabel(kind).uncheck()
  await host.getByLabel(w.oneTheme).setChecked(!mixed)
  if (rounds === 3) await fits(host, `setup-${lang}`)
  await host.getByRole('button', { name: w.create }).click()
  await host.waitForURL(/\/host\/[A-Z]{4}$/)
  return { host, code: host.url().slice(-4) }
}

export async function join(
  browser: Browser,
  lang: Lang,
  code: string,
  nick: string,
  /** What to change in the page before it opens. */
  prepare?: (page: Page) => Promise<unknown>,
) {
  const phone = await (
    await browser.newContext({
      locale: locale[lang],
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage()
  await prepare?.(phone)
  await phone.goto(`/${code}`)
  await phone.getByLabel(words[lang].nickname).fill(nick)
  await phone.getByRole('button', { name: words[lang].play }).click()
  await expect(phone.getByRole('heading', { name: nick })).toBeVisible()
  return phone
}

/** What the browser itself answers each time the page asks it to vibrate. */
export const acceptance = (page: Page) =>
  page.addInitScript(() => {
    const said: boolean[] = []
    Object.assign(window, { said })
    const vibrate = navigator.vibrate.bind(navigator)
    navigator.vibrate = (pattern: VibratePattern | Iterable<number>) => {
      said.push(vibrate(pattern as VibratePattern))
      return said.at(-1)!
    }
  })
export const accepted = (page: Page) =>
  page.evaluate(() => (window as unknown as { said: boolean[] }).said.splice(0))

/** What the system does when the phone is locked, then unlocked. */
export const show = (page: Page, visible: boolean) =>
  page.evaluate((visible) => {
    const state = visible ? 'visible' : 'hidden'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !visible })
    document.dispatchEvent(new Event('visibilitychange'))
  }, visible)

/** What follows its own size, like the curve of the scores, is drawn again one frame after a resize. */
const drawn = (page: Page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )

/** Nothing sticks out sideways and no text is cut, whatever the width. */
export async function whole(page: Page, name: string) {
  const before = page.viewportSize()!
  const wrong: Record<string, string[]> = {}
  for (const size of name.includes('host') ? [...sizes, television] : sizes) {
    await page.setViewportSize(size)
    await drawn(page)
    const found = await page.evaluate(() => {
      const width = document.documentElement.clientWidth
      const out: string[] = []
      if (document.documentElement.scrollWidth > width) out.push('the page scrolls sideways')
      const texts = document.createTreeWalker(document.querySelector('#app')!, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const text = texts.currentNode
        if (!text.textContent!.trim() || !text.parentElement!.checkVisibility()) continue
        const range = document.createRange()
        range.selectNodeContents(text)
        const box = range.getBoundingClientRect()
        const known = out.length
        for (let e = text.parentElement; e && e.id !== 'app'; e = e.parentElement) {
          if (getComputedStyle(e).overflow === 'visible') continue
          const frame = e.getBoundingClientRect()
          const beyond = [box.right - frame.right, frame.left - box.left]
          // A line box may be a little taller than its frame without any letter being cut. A dialog
          // taller than the screen scrolls.
          if (e.localName !== 'dialog') {
            beyond.push((box.bottom - frame.bottom) / 4, (frame.top - box.top) / 4)
          }
          if (Math.max(...beyond) > 1) out.push(`cut: ${text.textContent}`)
        }
        const outside = box.right > width + 1 || box.left < -1
        if (outside && out.length === known) out.push(`outside: ${text.textContent}`)
      }
      return out
    })
    if (found.length > 0) wrong[size.width] = found
    await shoot(page, `${name}-${size.width}`)
  }
  await page.setViewportSize(before)
  expect.soft(wrong, `${name}, by width`).toEqual({})
}

export interface Own {
  /** Over the default rules: the short phases of server.ts do not apply here. */
  rules?: unknown
  /** The real packs by default. */
  library?: Library
  publicUrl?: string
  /** The variables of the folders of the host. */
  folders?: Record<string, string>
  /** Of TMDB, for the posters of films. */
  tmdbKey?: string
  /** Name under which the browsers open the server. */
  name?: string
}

export const realLibrary = () => loadLibrary([path(import.meta.dirname, '..', 'packs')]).library

/** What tells a question from the others: many of "four hints" have the same text. */
export const sign = (q: Question) =>
  q.type === 'hints'
    ? q.hints[0]!
    : q.type === 'order'
      ? q.items.map(({ label }) => label).join()
      : q.type === 'list'
        ? q.fits.join()
        : q.text
/** The real French questions, without those that a test could take for one another. */
export function distinctLibrary() {
  const { themes, packs } = realLibrary()
  const signs = packs.flatMap(({ questions }) => questions['fr'] ?? []).map(sign)
  const only = (q: Question) => signs.indexOf(sign(q)) === signs.lastIndexOf(sign(q))
  return new Library(
    themes,
    packs.map((pack) => ({ ...pack, questions: { fr: (pack.questions['fr'] ?? []).filter(only) } })),
  )
}

/** The tests of the returned function each have their own server, for the cases that need one. */
export const withServer = ({ rules, library, publicUrl, tmdbKey, folders = {}, name = '127.0.0.1' }: Own) =>
  base.extend({
    baseURL: async ({}, use) => {
      const folder = mkdtempSync(path(tmpdir(), 'quiz-e2e-'))
      const env = { DATA_DIR: folder, PUBLIC_URL: publicUrl, TMDB_KEY: tmdbKey, ...folders }
      const config = { ...readConfig(env), rules: mergeRules(rules ?? {}) }
      const store = new Store(path(folder, 'quiz.sqlite'))
      const app = await createApp(config, library ?? realLibrary(), store)
      await app.http.listen({ port: 0, host: '127.0.0.1' })
      await use(`http://${name}:${(app.http.server.address() as AddressInfo).port}`)
      await app.close()
    },
  })

/** A server of the test, that can stop then start again at the same address. */
export async function servedAgain() {
  const folder = mkdtempSync(path(tmpdir(), 'quiz-e2e-'))
  const config = { ...readConfig({ DATA_DIR: folder }), rules: mergeRules({}) }
  let app: Awaited<ReturnType<typeof createApp>> | null = null
  let port = 0
  const start = async () => {
    app = await createApp(config, realLibrary(), new Store(path(folder, 'quiz.sqlite')))
    await app.http.listen({ port, host: '127.0.0.1' })
    port = (app.http.server.address() as AddressInfo).port
  }
  const stop = async () => {
    const former = app
    app = null
    await former?.close()
  }
  await start()
  return { baseURL: `http://127.0.0.1:${port}`, start, stop }
}

/** Phases that only the admin ends, so that a test has the time to look; the programme has its own tests. */
export const stillPhases = { plan: 0, intro: 60, reading: 60, reveal: 60, ranking: 60 }

export const smallThemes = ['Fleuves', 'Lacs', 'Mers', 'Monts', 'Villes']

/** In the right order. */
export const smallItems = ['Fourmi', 'Abeille', 'Chat', 'Chien', 'Élan']

/** Of a chain of memory, in order. */
export const smallAnswers = ['Danube', 'Mars', 'Bleu', 'Quatre', 'Lundi', 'Paris', 'Chat']
export const smallFits = ['Loire', 'Seine', 'Rhône', 'Garonne', 'Meuse']

/** Questions with known answers: two per kind and per theme, one of them with an explanation. */
export function smallLibrary(langs = ['fr']): Library {
  const questions = smallThemes.flatMap((theme) =>
    [1, 2].flatMap((n): Question[] => {
      const common = (type: string) => ({
        key: `small/${theme}-${type}-${n}`,
        theme,
        difficulty: 1,
        text: `${theme}, ${type} ${n}`,
        ...(n === 1 && { explanation: `Parce que ${theme}` }),
      })
      return [
        {
          ...common('choix'),
          type: 'choice',
          answer: 'Danube',
          accept: ['Duna'],
          wrong: ['Rhin', 'Elbe', 'Oder'],
        },
        { ...common('affirmation'), type: 'truefalse', answer: true },
        {
          ...common('indices'),
          type: 'hints',
          answer: 'Napoléon',
          hints: ['le plus dur', 'encore dur', 'plus facile', 'évident'],
        },
        {
          ...common('mesure'),
          type: 'estimate',
          answer: 1250,
          unit: 'mètres',
          clue: 'Plus haut que la tour Eiffel',
        },
        {
          ...common('ordre'),
          type: 'order',
          direction: 'Du plus petit au plus grand',
          items: smallItems.map((label, i) => ({ label, value: `${i + 1} kg` })),
        },
        { ...common('liste'), type: 'list', fits: smallFits, intruder: 'Léman' },
        {
          ...common('paire'),
          type: 'pair',
          subtheme: 'mer-montagne',
          options: ['Mer', 'Montagne'],
          answer: 'both',
        },
        {
          ...common('chaîne'),
          type: 'chain',
          steps: smallAnswers.map((answer, i) => ({ text: `Question facile ${i + 1} ?`, answer })),
        },
      ]
    }),
  )
  const packs = langs.map((lang): Pack => {
    const about = { name: `small-${lang}`, title: `Pack ${lang}`, author: 'A', licence: '0BSD' }
    return { ...about, questions: { [lang]: questions } }
  })
  return new Library(
    smallThemes.map((id) => ({ id, fr: id, en: id })),
    packs,
  )
}

/** Every visible text under the AA contrast, measured on what is really painted behind it. */
export function lowContrast(): string[] {
  type Colour = [number, number, number, number]
  interface Layer {
    element: Element
    colour: Colour
  }
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const parse = (css: string): Colour => {
    canvas.clearRect(0, 0, 1, 1)
    canvas.fillStyle = css
    canvas.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
    return [r!, g!, b!, a! / 255]
  }
  const over = (top: Colour, under: Colour): Colour => {
    const alpha = top[3] + under[3] * (1 - top[3])
    const mix = (i: 0 | 1 | 2) =>
      alpha && (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / alpha
    return [mix(0), mix(1), mix(2), alpha]
  }
  const paint = (element: Element): Layer => {
    const style = getComputedStyle(element)
    const shape = element instanceof SVGGeometryElement
    return { element, colour: parse(shape ? style.fill : style.backgroundColor) }
  }
  /** The outermost half-transparent parent: it fades as a whole. */
  const fading = (element: Element, root: Element | null) => {
    let found: Element | null = null
    for (let e: Element | null = element; e && e !== root; e = e.parentElement) {
      if (Number(getComputedStyle(e).opacity) < 1) found = e
    }
    return found
  }
  const render = (layers: Layer[], root: Element | null): Colour => {
    let result: Colour = [0, 0, 0, 0]
    for (let i = 0; i < layers.length; ) {
      const group = fading(layers[i]!.element, root)
      if (!group) {
        result = over(layers[i++]!.colour, result)
        continue
      }
      const inside: Layer[] = []
      while (i < layers.length && group.contains(layers[i]!.element)) inside.push(layers[i++]!)
      const [r, g, b, a] = render(inside, group)
      result = over([r, g, b, a * Number(getComputedStyle(group).opacity)], result)
    }
    return result
  }
  const luminance = (colour: Colour) => {
    const [r, g, b] = colour.slice(0, 3).map((value) => {
      const part = value / 255
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }

  const found = new Set<string>()
  const check = (
    element: Element,
    text: string,
    box: DOMRect,
    style: CSSStyleDeclaration,
    fade = 1,
  ) => {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const stack = document.elementsFromPoint(x, y)
    const behind = stack.slice(stack.indexOf(element))
    if (!stack.includes(element)) throw new Error(`Cannot see what is behind "${text}"`)
    const layers = behind.reverse().map(paint)
    const [r, g, b, a] = parse(style.color)
    const back = render(layers, null)
    const front = render([...layers, { element, colour: [r, g, b, a * fade] }], null)
    const [low, high] = [luminance(front), luminance(back)].sort((p, q) => p - q)
    const ratio = (high! + 0.05) / (low! + 0.05)
    const size = parseFloat(style.fontSize)
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
    if (ratio < (large ? 3 : 4.5)) found.add(`"${text}": ${ratio.toFixed(2)}`)
  }
  // Inactive controls are exempt from the criterion.
  const dialog = document.querySelector('dialog:modal') ?? document.body
  const seen = (element: Element) =>
    dialog.contains(element) && element.checkVisibility() && !element.closest(':disabled')
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const text = texts.currentNode.textContent!.trim()
    const element = texts.currentNode.parentElement!
    if (!text || !seen(element) || element.closest('option, script, style')) continue
    element.scrollIntoView({ block: 'center' })
    const range = document.createRange()
    range.selectNodeContents(texts.currentNode)
    check(element, text, range.getClientRects()[0]!, getComputedStyle(element))
  }
  const fields = 'input[type=text], input[type=password]'
  for (const input of document.querySelectorAll<HTMLInputElement>(fields)) {
    if (!seen(input)) continue
    input.scrollIntoView({ block: 'center' })
    const own = getComputedStyle(input, input.value ? null : '::placeholder')
    const fade = input.value ? 1 : Number(own.opacity)
    check(input, input.value || input.placeholder, input.getBoundingClientRect(), own, fade)
  }
  scrollTo(0, 0)
  return [...found]
}
