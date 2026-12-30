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
import type { Kind, Question } from '../shared/types.ts'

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
    list: 'Les 12 coups de midi',
    pair: 'Burger Quiz',
    chain: 'Burger de la mort',
    sudoku: 'Mini-sudoku',
    ladder: 'Qui veut gagner des millions ?',
  },
  en: {
    risk: 'Choose your risk',
    truefalse: 'True or false',
    hints: 'Going for Gold',
    estimate: 'The Price Is Right',
    timeline: 'Timeline',
    music: 'Blind test',
    list: 'Avoid the Intruder',
    pair: 'Salt or Pepper',
    chain: 'Chain of Death',
    sudoku: 'Mini sudoku',
    ladder: 'Who Wants to Be a Millionaire?',
  },
}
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
  for (const [kind, name] of Object.entries(kindNames[lang])) {
    await host.getByLabel(name).setChecked(kinds.includes(kind as Kind))
  }
  if (difficulty) await host.getByRole('radio', { name: difficulty }).check()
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
export const withServer = ({ rules, library, publicUrl, name = '127.0.0.1' }: Own) =>
  base.extend({
    baseURL: async ({}, use) => {
      const folder = mkdtempSync(path(tmpdir(), 'quiz-e2e-'))
      const env = { DATA_DIR: folder, PUBLIC_URL: publicUrl }
      const config = { ...readConfig(env), rules: mergeRules(rules ?? {}) }
      const store = new Store(path(folder, 'quiz.sqlite'))
      const app = await createApp(config, library ?? realLibrary(), store)
      await app.http.listen({ port: 0, host: '127.0.0.1' })
      await use(`http://${name}:${(app.http.server.address() as AddressInfo).port}`)
      await app.close()
    },
  })

/** Phases that only the admin ends, so that a test has the time to look. */
export const stillPhases = { intro: 60, reading: 60, reveal: 60, ranking: 60, themeChoice: 60 }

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
