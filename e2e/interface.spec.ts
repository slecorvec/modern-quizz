import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { Library } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Kind, Question } from '../shared/types.ts'
import { join, kindNames, openGame, show } from './helpers.ts'

const packs = loadLibrary([path(import.meta.dirname, '..', 'packs')]).library
const french = packs.packs.flatMap((pack) => pack.questions['fr'] ?? [])

/** What a phone shows at once. */
const length = (question: Question) =>
  question.type === 'choice'
    ? [question.text, question.answer, ...question.wrong].join().length
    : question.type === 'hints'
      ? [question.text, ...question.hints].join().length
      : question.type === 'order'
        ? [question.text, ...question.items.map(({ label }) => label)].join().length
        : question.text.length
const longest = (['choice', 'truefalse', 'hints', 'estimate', 'order'] as const).map((type) =>
  french
    .filter((question) => question.type === type)
    .filter((question) => !('typed' in question) || question.typed)
    .reduce((a, b) => (length(b) > length(a) ? b : a)),
)

/**
 * A server for each test, with one question in each round: the longest of the packs, so that the
 * layout is checked at its worst. The phases only end on demand.
 */
const test = base.extend<{ limits: { hints?: number }; baseURL: string }>({
  limits: [{}, { option: true }],
  baseURL: async ({ browser, limits }, use) => {
    const folder = mkdtempSync(path(tmpdir(), 'quiz-interface-'))
    const config = readConfig({ ...process.env, DATA_DIR: folder })
    config.rules = mergeRules({
      phases: { intro: 60, reading: 0.5, reveal: 60, ranking: 60, themeChoice: 60, resume: 1 },
      network: { droppedAfter: 3 },
      kinds: {
        risk: { questions: 1, limit: 60 },
        truefalse: { questions: 1, limit: 60 },
        hints: { questions: 1, limit: limits.hints ?? 60 },
        estimate: { questions: 1, limit: 60 },
        timeline: { questions: 1, limit: 60 },
        sudoku: { questions: 1, limit: 60 },
        letters: { questions: 1, limit: 60 },
        ladder: { questions: 1, limit: 60 },
      },
    })
    const [pack] = packs.packs
    // In three themes, so that there is one to choose.
    const fr = packs.themes.slice(0, 3).flatMap(({ id }) =>
      longest.map((question) => ({
        ...question,
        key: `${question.key}-${id}`,
        theme: id,
        difficulty: 1,
      })),
    )
    const library = new Library(packs.themes, [{ ...pack!, questions: { fr } }])
    const app = await createApp(config, library, new Store(path(folder, 'quiz.sqlite')))
    await use(await app.http.listen({ port: 0, host: '127.0.0.1' }))
    // The server waits for its last connection.
    for (const context of browser.contexts()) await context.close()
    await app.close()
  },
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, 'Suivant').click()
const asked = (page: Page) => page.locator('h1.question, section.question > h1')
const revealed = (page: Page) => page.getByText('La bonne réponse')
const all = ['Tout le monde veut prendre sa place', 'Vrai ou faux', 'Questions pour un champion']
const only = (kind: string) => all.filter((name) => name !== kind)

/** From the lobby or a ranking to the next question. */
async function play(host: Page, phone: Page) {
  await expect(phone.getByText(/^Manche \d/)).toBeVisible()
  await next(host)
  await expect(button(phone, 'Passer')).toBeEnabled()
}

// --- Any screen size -------------------------------------------------------------------------

/** Answers out of the screen, and targets too small for a finger. */
async function outOfReach(phone: Page) {
  const found: string[] = []
  for (const [width, height] of [[320, 568], [568, 320]] as const) {
    await phone.setViewportSize({ width, height })
    found.push(
      ...(await phone.evaluate(() => {
        scrollTo(0, 0)
        const { clientWidth, clientHeight } = document.documentElement
        const targets = [...document.querySelectorAll('button, a, input, select')]
        return targets.flatMap((target) => {
          if (!target.checkVisibility()) return []
          const { top, left, right, bottom, width, height } = target.getBoundingClientRect()
          const answer = target.closest('section') && !target.matches('.pass')
          const inside = top >= 0 && left >= 0 && right <= clientWidth && bottom <= clientHeight
          const label = target.textContent.trim() || target.tagName
          const name = `${clientWidth}x${clientHeight} ${label}`
          return [
            ...(answer && !inside ? [`${name}: ends at ${right}, ${bottom}`] : []),
            ...(width < 48 || height < 48 ? [`${name}: only ${width} x ${height}`] : []),
          ]
        })
      })),
    )
  }
  return found
}

for (const kind of all) {
  test.describe(() => {
    test.use({ limits: { hints: 12 } })
    test(`[UI-02] every answer in reach on a small phone: ${kind}`, async ({ browser }) => {
      // The theme of each question takes some room too.
      const { host, code } = await openGame(browser, 'fr', 1, only(kind), undefined, undefined, true)
      const ana = await join(browser, 'fr', code, 'Ana')
      const found: string[] = []
      const look = async () => found.push(...(await outOfReach(ana)))
      await button(host, 'Lancer la partie').click()
      await play(host, ana)
      if (kind === 'Questions pour un champion') {
        await expect(ana.locator('.hints li')).toHaveCount(4, { timeout: 11_000 })
        await expect(ana.getByRole('textbox')).toBeVisible()
      }
      await look()
      if (kind === 'Tout le monde veut prendre sa place') {
        const modes = { '2 choix': 2, '4 choix': 4, 'Réponse libre': 0 }
        for (const [mode, choices] of Object.entries(modes)) {
          // The choice of risk is final: the phone has to forget it.
          await ana.evaluate((name) => localStorage.removeItem(name), `quiz.risk.${code}`)
          await ana.reload()
          await ana.getByRole('button', { name: mode }).click()
          await expect(ana.locator('.choice')).toHaveCount(choices)
          await expect(ana.getByRole('textbox')).toHaveCount(choices ? 0 : 1)
          await look()
        }
      }
      expect(found).toEqual([])
    })
  })
}

for (const [kind, difficulty] of [
  ['estimate', 'Normale'],
  ['timeline', 'Normale'],
  ['sudoku', 'Normale'],
  ['sudoku', 'Difficile'],
  ['letters', 'Normale'],
] as const) {
  test(`[UI-02] every answer in reach on a small phone: ${kind}, ${difficulty}`, async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, [], [kind], difficulty, true)
    const ana = await join(browser, 'fr', code, 'Ana')
    await button(host, 'Lancer la partie').click()
    await play(host, ana)
    const found = await outOfReach(ana)
    if (kind === 'estimate') await ana.getByRole('textbox').fill('123456')
    if (kind === 'timeline') {
      await ana.locator('.order button').first().click()
      await ana.locator('.order button').last().click()
      // The order dealt is random: the worst has a long item on each of the three rows of landscape.
      const labels = longest.flatMap((q) => (q.type === 'order' ? q.items.map((i) => i.label) : []))
      const long = labels.sort((a, b) => b.length - a.length).slice(0, 3)
      for (const [place, label] of long.entries()) {
        await ana.locator('.order button', { hasText: label }).click()
        await ana.locator('.order button').nth(place).click()
        await expect(ana.locator('.order button').nth(place)).toContainText(label)
      }
    }
    if (kind === 'sudoku') {
      await ana.locator('.grid button:enabled').first().click()
      await ana.locator('.pad button').first().click()
    }
    if (kind === 'letters') {
      const letter = await host.locator('.letter').innerText()
      for (const field of await ana.getByRole('textbox').all()) await field.fill(`${letter}ooooo`)
    }
    await expect(ana.getByRole('button', { name: /^Envoyer/ })).toBeEnabled()
    found.push(...(await outOfReach(ana)))
    expect(found).toEqual([])
  })
}

test('[UI-04] the main screen on a phone', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, only('Tout le monde veut prendre sa place'))
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, 'Lancer la partie').click()
  await play(host, ana)
  const qr = host.locator('.qr').getByRole('img')
  const large = (await qr.boundingBox())!
  const question = async () => (await host.locator('main').boundingBox())!
  expect(large.x).toBeGreaterThanOrEqual((await question()).x + (await question()).width)

  await host.setViewportSize({ width: 390, height: 844 })
  const { y, height } = await question()
  expect((await host.locator('aside').boundingBox())!.y).toBeGreaterThanOrEqual(y + height)
  await expect(asked(host)).toBeInViewport({ ratio: 1 })
  await expect(qr).toBeInViewport({ ratio: 1 })
  expect((await qr.boundingBox())!.width).toBeLessThan(large.width)
})

// --- Languages -------------------------------------------------------------------------------

test('[UI-05] the language of each device', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, only('Vrai ou faux'))
  const labels = {
    'fr-FR': /^Ton pseudo$/,
    'en-GB': /^Your nickname$/,
    'de-DE': /^(Ton pseudo|Your nickname)$/,
  }
  for (const [locale, label] of Object.entries(labels)) {
    const page = await (await browser.newContext({ locale })).newPage()
    await page.goto(`/${code}`)
    await expect(page.getByLabel(label)).toBeVisible()
  }

  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await button(ana, 'Menu').click()
  await button(ana, 'EN').click()
  await button(ana, 'Close').click()
  for (let i = 0; i < 2; i++) {
    await expect(ana.getByText('You are in, Ana!')).toBeVisible()
    await expect(ana.locator('html')).toHaveAttribute('lang', 'en')
    await ana.reload()
  }
  await expect(bob.getByText('C’est bon, Bob !')).toBeVisible()
  await button(host, 'Lancer la partie').click()
  await expect(ana.getByRole('heading', { name: 'True or false' })).toBeVisible()
  await expect(bob.getByRole('heading', { name: 'Vrai ou faux' })).toBeVisible()
  await next(host)
  await expect(button(ana, 'Pass')).toBeEnabled()
  await expect(button(bob, 'Passer')).toBeVisible()
  const { text } = longest.find(({ type }) => type === 'truefalse')!
  for (const page of [host, ana, bob]) await expect(asked(page)).toHaveText(text)
})

// --- Contrast --------------------------------------------------------------------------------

/** Every visible text under the AA contrast, measured on what is really painted behind it. */
function lowContrast(): string[] {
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
const background = (page: Page) =>
  page.evaluate(() => {
    const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number)
    return (r! + g! + b!) / 3
  })

test('[UI-06] light and dark, with enough contrast', async ({ browser }) => {
  const problems = new Set<string>()
  const look = async (phase: string, ...pages: Page[]) => {
    for (const page of pages) {
      const screen = page === host ? 'main screen' : 'phone'
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        if (colorScheme === 'light') expect(await background(page)).toBeGreaterThan(200)
        else expect(await background(page)).toBeLessThan(60)
        for (const text of await page.evaluate(lowContrast)) {
          problems.add(`${phase}, ${screen}, ${colorScheme}: ${text}`)
        }
      }
    }
  }
  const { host, code } = await openGame(browser, 'fr', 3)
  const visitor = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await visitor.goto('/')
  await expect(visitor.getByRole('heading', { name: 'QuizTV' })).toBeVisible()
  await look('home', visitor)
  await visitor.goto('/new')
  await expect(button(visitor, 'Créer la partie')).toBeVisible()
  await look('setup', visitor)
  await visitor.goto(`/${code}`)
  await expect(visitor.getByLabel('Ton pseudo')).toBeVisible()
  await look('join', visitor)

  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  const cleo = await join(browser, 'fr', code, 'Cleo')
  const dan = await join(browser, 'fr', code, 'Dan')
  await cleo.getByLabel('Nom de l’équipe').fill('Les Rouges')
  await button(cleo, 'Créer l’équipe').click()
  await dan.getByRole('button', { name: 'Rejoindre Les Rouges' }).click()
  await expect(ana.getByText('Cleo, Dan')).toBeVisible()
  // Bob left: an absent player is shown differently.
  await bob.close()
  await expect(host.locator('.crowd .away')).toHaveText('Bob (absent)')
  await look('lobby', host, ana, dan)
  await dan.close()

  await button(host, 'Lancer la partie').click()
  for (let round = 1; round <= 3; round++) {
    await expect(ana.getByText(`Manche ${round}/3`)).toBeVisible()
    if (round === 1) await look('intro', host, ana)
    await next(host)
    await expect(button(ana, 'Passer')).toBeEnabled()
    const kind = (await host.locator('header span').first().textContent())!
    await look(kind, host, ana)
    if (round === 1) {
      await button(host, 'Pause').click()
      await expect(ana.getByRole('heading', { name: 'Pause' })).toBeVisible()
      await look('pause', host, ana)
      await button(host, 'Reprendre').click()
      await expect(button(ana, 'Passer')).toBeEnabled()
    }
    if (kind === 'Questions pour un champion') {
      await ana.getByRole('textbox').fill('xyzzy')
      await look(`${kind}, typed`, ana)
      await ana.getByRole('textbox').press('Enter')
    } else {
      if (kind === 'Tout le monde veut prendre sa place') {
        await ana.getByRole('button', { name: '4 choix' }).click()
        await look(`${kind}, four choices`, ana)
      }
      await ana.locator('.choice').first().click()
    }
    if (!(await revealed(ana).isVisible())) await look('answered', host, ana)
    await cleo.getByRole('button', { name: 'Passer' }).click()
    for (const page of [host, ana, cleo]) await expect(revealed(page)).toBeVisible()
    await look(`${kind}, reveal`, host, ana, cleo)
    if (round === 1) {
      await host.getByRole('button', { name: /^Joueurs/ }).click()
      await look('players', host)
      await button(host, 'Fermer').click()
      await button(ana, 'Menu').click()
      await look('menu', ana)
      await button(ana, 'Fermer').click()
    }
    await next(host)
    if (round < 3) {
      await expect(host.getByText('Prochaine manche')).toBeVisible()
      await expect(host.getByText('choisit le prochain thème')).toBeVisible()
      await look('ranking', host, ana, cleo)
      await next(host)
    }
  }
  await expect(host.locator('.podium')).toBeVisible()
  await expect(ana.getByText('Merci d’avoir joué !')).toBeVisible()
  await look('podium', host, ana)
  expect([...problems]).toEqual([])
})

test('[UI-06] light and dark, in the other rounds', async ({ browser }) => {
  const problems: string[] = []
  const kinds: Kind[] = ['estimate', 'timeline', 'sudoku', 'letters', 'ladder']
  const { host, code } = await openGame(browser, 'fr', 5, [], kinds)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  const look = async (phase: string) => {
    for (const page of [host, ana]) {
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        for (const text of await page.evaluate(lowContrast)) {
          problems.push(`${phase}, ${page === host ? 'main screen' : 'phone'}, ${colorScheme}: ${text}`)
        }
      }
    }
  }
  await button(host, 'Lancer la partie').click()
  for (let round = 1; round <= 5; round++) {
    await expect(ana.getByText(`Manche ${round}/5`)).toBeVisible()
    await next(host)
    await expect(ana.locator('section .pass')).toBeEnabled()
    const name = (await host.locator('header span').first().textContent())!
    const kind = kinds.find((kind) => kindNames.fr[kind] === name)!
    await look(kind)
    if (kind === 'estimate') await ana.getByRole('textbox').fill('12')
    if (kind === 'timeline') {
      await ana.locator('.order button').first().click()
      await look('timeline, item picked')
      await ana.locator('.order button').last().click()
    }
    if (kind === 'sudoku') {
      for (const cell of [0, 1]) {
        await ana.locator('.grid button:enabled').nth(cell).click()
        await ana.locator('.pad button').first().click()
      }
    }
    if (kind === 'ladder') {
      await button(ana, '50:50').click()
      await expect(ana.locator('.choice:visible')).toHaveCount(2)
    }
    if (kind === 'letters') {
      const letter = await host.locator('.letter').innerText()
      await bob.getByRole('textbox').first().fill(`${letter}ooooo`)
      await bob.getByRole('button', { name: /^Envoyer/ }).click()
      await ana.getByRole('textbox').nth(1).fill(letter === 'B' ? 'Caaaa' : 'Baaaa')
      await expect(ana.getByRole('alert')).toBeVisible()
      await look('letters, misfit')
      await ana.getByRole('textbox').nth(1).fill(`${letter}iiiii`)
    } else if (kind === 'ladder') await bob.locator('.choice').first().click()
    else await bob.locator('.pass').click()
    await look(`${kind}, begun`)
    if (kind === 'ladder') await ana.locator('.choice:visible').first().click()
    else await ana.getByRole('button', { name: /^Envoyer/ }).click()
    if (kind === 'letters') {
      await expect(ana.locator('li b')).toBeVisible()
      await look('letters, vote')
      await ana.getByRole('button', { name: /^Pas valable/ }).click()
      await look('letters, voted')
      await bob.getByRole('button', { name: /^Valable/ }).click()
    }
    await expect(ana.locator('.verdict')).toBeVisible()
    await look(`${kind}, reveal`)
    await next(host)
    if (round < 5) await next(host)
  }
  await expect(host.locator('.podium')).toBeVisible()
  expect(problems).toEqual([])
})

// --- Shapes and motion -----------------------------------------------------------------------

test('[UI-07] each choice has a letter and its own shape', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, ['Questions pour un champion'])
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, 'Lancer la partie').click()
  const marks = (page: Page, line: string) =>
    page.locator(line).evaluateAll((lines) =>
      lines.map((e) => ({
        letter: e.querySelector('b')!.textContent,
        shape: [...e.querySelector('svg')!.children].map((part) => part.outerHTML).join(),
      })),
    )
  for (let round = 1; round <= 2; round++) {
    await play(host, ana)
    if (await ana.locator('.risks').isVisible()) {
      await ana.getByRole('button', { name: '4 choix' }).click()
      const seen = await marks(ana, '.choice')
      expect(seen.map(({ letter }) => letter)).toEqual(['A', 'B', 'C', 'D'])
      expect(new Set(seen.map(({ shape }) => shape)).size).toBe(4)
      await ana.locator('.choice').first().click()
      await expect(revealed(host)).toBeVisible()
      expect(await marks(host, '.spread .label')).toEqual(seen)
    } else {
      // Two answers told apart by their word, and a sign each.
      await expect(ana.locator('.choice')).toHaveText(['✓Vrai', '✗Faux'])
      await ana.locator('.choice').first().click()
      await expect(revealed(host)).toBeVisible()
      await expect(host.locator('.spread .label')).toHaveText(['Vrai', 'Faux'])
    }
    await next(host)
    if (round === 1) await next(host)
  }
})

test('[UI-07] no animation when the system asks for less', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, ['Questions pour un champion'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const animated = (page: Page) =>
    page.evaluate(() => Number(document.documentElement.dataset['animated'] ?? 0))
  const watch = async (page: Page, reducedMotion: 'reduce' | 'no-preference') => {
    await page.emulateMedia({ reducedMotion })
    await page.reload()
  }
  for (const page of [host, ana]) {
    await page.addInitScript(() => {
      const count = () => {
        const { dataset } = document.documentElement
        dataset['animated'] = String(Number(dataset['animated'] ?? 0) + 1)
      }
      for (const event of ['animationstart', 'transitionrun']) addEventListener(event, count, true)
      const { animate } = Element.prototype
      Element.prototype.animate = function (...args) {
        count()
        return animate.apply(this, args)
      }
    })
    await watch(page, 'no-preference')
  }
  // The counter works: there are animations otherwise.
  await expect.poll(() => animated(host)).toBeGreaterThan(0)
  for (const page of [host, ana]) await watch(page, 'reduce')
  await expect(host.getByText('Ana')).toBeVisible()
  await expect(ana.getByText('C’est bon, Ana !')).toBeVisible()

  await button(host, 'Lancer la partie').click()
  for (let round = 1; round <= 2; round++) {
    await play(host, ana)
    if (await ana.locator('.risks').isVisible()) {
      await ana.getByRole('button', { name: '4 choix' }).click()
    }
    await ana.locator('.choice').first().click()
    await expect(revealed(host)).toBeVisible()
    await expect(revealed(ana)).toBeVisible()
    await next(host)
    if (round === 1) {
      await expect(host.getByText('Prochaine manche')).toBeVisible()
      await next(host)
    }
  }
  await expect(host.locator('.podium')).toBeVisible()
  await expect(ana.getByText('Merci d’avoir joué !')).toBeVisible()
  for (const page of [host, ana]) expect(await animated(page)).toBe(0)
})

// --- Where to look ---------------------------------------------------------------------------

test('[UI-13] one mood for the question, another one in between', async ({ browser }) => {
  test.setTimeout(90_000)
  const { host, code } = await openGame(browser, 'fr', 2, [], ['truefalse'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const look = (page: Page) => page.getByText('Regarde l’écran')
  /** The background of each screen, in light then in dark mode. */
  const seen = async (...pages: Page[]) => {
    const colours: string[] = []
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const page of pages) {
        await page.emulateMedia({ colorScheme })
        colours.push(await page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      }
    }
    // The main screen and the phones agree.
    return [...new Set(colours)]
  }
  const site = await seen(host, ana)
  expect(site).toHaveLength(2)
  await expect(look(ana)).toHaveCount(0)

  await button(host, 'Lancer la partie').click()
  await expect(ana.getByText('Manche 1/2')).toBeVisible()
  await expect(look(ana)).toBeVisible()
  const between = await seen(host, ana)
  await next(host)
  await expect(button(ana, 'Passer')).toBeEnabled()
  await expect(look(ana)).toHaveCount(0)
  const question = await seen(host, ana)
  expect(new Set([...site, ...between, ...question]).size).toBe(6)

  const bob = await (await browser.newContext({ locale: 'en-GB' })).newPage()
  await bob.goto(`/${code}`)
  await bob.getByLabel('Your nickname').fill('Bob')
  await button(bob, 'Play').click()
  await expect(bob.getByText('Look at the big screen')).toBeVisible()
  await expect.poll(() => seen(bob)).toEqual(between)

  await button(host, 'Pause').click()
  await expect(look(ana)).toBeVisible()
  await expect.poll(() => seen(host, ana)).toEqual(between)
  await button(host, 'Reprendre').click()
  await expect(ana.getByRole('heading', { name: /Reprise/ })).toBeVisible()
  await expect(look(ana)).toHaveCount(0)
  await expect(button(ana, 'Passer')).toBeEnabled()
  await expect.poll(() => seen(host, ana)).toEqual(question)
  await ana.locator('.choice').first().click()
  await expect(revealed(ana)).toBeVisible()
  await expect(look(ana)).toBeVisible()
  await expect.poll(() => seen(host, ana, bob)).toEqual(between)

  // Ahead of Ana, who is then the last one: her phone matters.
  await button(host, 'Joueurs').click()
  const bobs = host.getByRole('dialog').getByRole('listitem').last()
  for (let i = 0; i < 4; i++) await bobs.getByRole('button', { name: '+25' }).click()
  await button(host, 'Fermer').click()
  await next(host)
  await expect(ana.getByText('Tu es dernier : choisis le prochain thème')).toBeVisible()
  await expect(look(ana)).toHaveCount(0)
  await expect(bob.getByText('Look at the big screen')).toBeVisible()
  await expect.poll(() => seen(host, ana, bob)).toEqual(between)
  await ana.locator('.risks button').first().click()
  await expect(look(ana)).toBeVisible()
  await next(host)
  await play(host, ana)
  await expect(button(bob, 'Pass')).toBeEnabled()
  await expect(bob.getByText('Look at the big screen')).toHaveCount(0)
  await expect.poll(() => seen(host, ana, bob)).toEqual(question)
  await next(host)
  await expect(revealed(host)).toBeVisible()
  await next(host)
  await expect(host.locator('.podium')).toBeVisible()
  await expect(ana.getByText('Merci d’avoir joué !')).toBeVisible()
  expect(await seen(host, ana)).toEqual(site)
})

test('[UI-14] the phone vibrates when the answers open', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, [], ['truefalse'])
  const vibrates = (able: boolean) => (page: Page) =>
    page.addInitScript((able) => {
      const felt: number[][] = []
      const vibrate = (pattern: number[]) => felt.push(pattern) > 0
      Object.assign(window, { felt })
      Object.defineProperty(navigator, 'vibrate', { value: able ? vibrate : undefined })
    }, able)
  const ana = await join(browser, 'fr', code, 'Ana', vibrates(true))
  const bob = await join(browser, 'fr', code, 'Bob', vibrates(false))
  const broken: Error[] = []
  bob.on('pageerror', (error) => broken.push(error))
  const felt = () => ana.evaluate(() => (window as unknown as { felt: number[][] }).felt.splice(0))
  const pause = async () => {
    await button(host, 'Pause').click()
    await expect(ana.getByRole('heading', { name: 'Pause' })).toBeVisible()
    await button(host, 'Reprendre').click()
  }

  await button(host, 'Lancer la partie').click()
  await expect(ana.getByText('Manche 1/2')).toBeVisible()
  expect(await felt()).toEqual([])
  await play(host, ana)
  // A pulse, a silence, a pulse.
  const [pattern, ...more] = await felt()
  expect(pattern).toHaveLength(3)
  for (const pulse of [pattern![0], pattern![2]]) expect(pulse).toBeGreaterThanOrEqual(200)
  expect(more).toEqual([])
  await pause()
  await expect(button(ana, 'Passer')).toBeEnabled()
  expect(await felt()).toEqual([pattern])
  await ana.locator('.choice').first().click()
  await expect(ana.getByText('Réponse envoyée')).toBeVisible()
  await pause()
  await expect(ana.getByText('Réponse envoyée')).toBeVisible()
  await expect(button(bob, 'Passer')).toBeEnabled()
  await bob.locator('.choice').first().click()
  await expect(revealed(ana)).toBeVisible()
  expect(await felt()).toEqual([])
  expect(broken).toEqual([])
})

// --- Awake -----------------------------------------------------------------------------------

test('[UI-09] the page asks to keep the screen on', async ({ browser }) => {
  const { code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana', (page) =>
    page.addInitScript(() => {
      const asked: string[] = []
      const request = async (type: string) => {
        asked.push(type)
        return Object.assign(new EventTarget(), { type, released: false, release: async () => {} })
      }
      Object.assign(window, { asked })
      Object.defineProperty(navigator, 'wakeLock', { value: { request } })
    }),
  )
  const requests = () => ana.evaluate(() => (window as unknown as { asked: string[] }).asked)
  await expect.poll(requests).toEqual(['screen'])
  await show(ana, false)
  expect(await requests()).toEqual(['screen'])
  await show(ana, true)
  await expect.poll(requests).toEqual(['screen', 'screen'])
})

// --- Safety ----------------------------------------------------------------------------------

test('[SEC-05] a nickname is plain text on every screen', async ({ browser }) => {
  const nick = '<b>Léa</b>'
  const { host, code } = await openGame(browser, 'fr', 2, only('Vrai ou faux'))
  const lea = await join(browser, 'fr', code, nick)
  const bob = await join(browser, 'fr', code, 'Bob')
  const plain = async (page: Page, line: string, text = nick) => {
    await expect(page.locator(line).filter({ hasText: text }).first()).toBeVisible()
    await expect(page.getByText('Léa', { exact: true })).toHaveCount(0)
  }
  await plain(lea, 'h1', `C’est bon, ${nick} !`)
  await plain(host, '.crowd li')
  await lea.getByLabel('Nom de l’équipe').fill('Duo')
  await button(lea, 'Créer l’équipe').click()
  await plain(lea, '.teams p')
  await plain(bob, '.teams li')
  await plain(host, '.teams li')
  await bob.getByRole('button', { name: 'Rejoindre Duo' }).click()
  await expect(bob.getByRole('heading', { name: 'Duo' })).toBeVisible()
  await plain(bob, '.teams p')
  await button(bob, 'Quitter l’équipe').click()
  await expect(button(bob, 'Rejoindre Duo')).toBeVisible()

  await button(host, 'Lancer la partie').click()
  await play(host, lea)
  await plain(host, 'aside li')
  await plain(lea, 'header')
  await button(lea, 'Menu').click()
  await plain(lea, 'dialog h2')
  await button(lea, 'Fermer').click()
  await host.getByRole('button', { name: /^Joueurs/ }).click()
  await expect(host.getByRole('dialog').getByRole('textbox').first()).toHaveValue(nick)
  await button(host, '+25').last().click()
  await button(host, 'Fermer').click()
  await expect(host.locator('aside li').first()).toHaveText('1 Bob 25')
  await next(host)
  await expect(revealed(host)).toBeVisible()
  await plain(host, 'aside li')
  await next(host)
  await expect(host.getByText('Prochaine manche')).toBeVisible()
  await plain(host, 'main li')
  await plain(host, 'main h2', `${nick} choisit le prochain thème`)
  await button(host, 'Arrêter').click()
  await button(host, 'Oui').click()
  await plain(host, '.podium li')
  await plain(lea, 'section li')
  await plain(bob, 'section li')
})
