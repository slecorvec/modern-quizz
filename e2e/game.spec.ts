import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Question } from '../shared/types.ts'
import {
  join,
  openGame,
  realLibrary,
  stillPhases,
  whole,
  withServer,
  words,
  type Lang,
} from './helpers.ts'

const { themes, packs } = realLibrary()
/** What tells a question from the others: many of "four hints" have the same text. */
const sign = (q: Question) => (q.type === 'hints' ? q.hints[0]! : q.text)
const signs = packs.flatMap(({ questions }) => questions['fr'] ?? []).map(sign)
const known = (q: Question) => signs.indexOf(sign(q)) === signs.lastIndexOf(sign(q))
/** The real packs, without the questions that this test could not tell apart. */
const library = new Library(
  themes,
  packs.map((pack) => ({ ...pack, questions: { fr: (pack.questions['fr'] ?? []).filter(known) } })),
)
const rightAnswers = new Map(
  library.packs.flatMap(({ questions }) => questions['fr'] ?? []).map((q) => [sign(q), q.answer]),
)
const journey = withServer({
  library,
  rules: {
    phases: stillPhases,
    kinds: {
      risk: { questions: 2 },
      truefalse: { questions: 2, limit: 30 },
      hints: { questions: 1 },
    },
  },
})
const labels = {
  fr: { bools: ['Vrai', 'Faux'], typed: 'Réponse libre', place: ['1er', '2e', '3e', '4e'] },
  en: {
    bools: ['True', 'False'],
    typed: 'Free answer',
    place: ['No. 1', 'No. 2', 'No. 3', 'No. 4'],
  },
}

/** Every address asked by the pages opened from now on. */
function record(browser: Browser): Set<string> {
  const hosts = new Set<string>()
  const note = (url: string) => hosts.add(url.startsWith('data:') ? 'data' : new URL(url).host)
  browser.on('context', (context: BrowserContext) => {
    context.on('request', (request) => note(request.url()))
    context.on('page', (page) => page.on('websocket', (socket) => note(socket.url())))
  })
  return hosts
}

interface Side {
  name: string
  phones: Page[]
  /** Sum of the points shown at each reveal. */
  sum: number
}

/** One round of each kind, five questions; the admin ends each phase once everything is checked. */
async function play(host: Page, lang: Lang, sides: Side[]) {
  const w = words[lang]
  const { bools, typed, place } = labels[lang]
  const phones = sides.flatMap((side) => side.phones)
  const [ana, bob] = phones as [Page, Page]
  const next = () => host.getByRole('button', { name: w.next, exact: true }).click()
  const pass = (phone: Page) => phone.getByRole('button', { name: w.pass, exact: true })
  const look = async (name: string) => {
    await whole(host, `${name}-host-${lang}`)
    await whole(ana, `${name}-${lang}`)
    // The QR code never leaves the main screen.
    await expect(host.locator('.qr svg')).toBeInViewport({ ratio: 1 })
  }
  const ranks = async (lines: string) => {
    const shown = host.locator(lines)
    await expect(shown).toHaveCount(sides.length)
    for (const { name, phones } of sides) {
      const line = shown.filter({ hasText: name })
      const rank = Number(await line.locator('i, b:first-child').first().innerText())
      const score = await line.locator('b').last().innerText()
      for (const phone of phones) {
        await expect(phone.locator('header')).toContainText(place[rank - 1]!)
        await expect(phone.locator('header')).toContainText(new RegExp(`(^|\\D)${score} pts`))
      }
    }
  }

  await look('lobby')
  await host.getByRole('button', { name: w.start }).click()
  const kinds = new Set<string>()
  for (let round = 1; round <= 3; round++) {
    // Intro: the same kind, theme and rule everywhere.
    await expect(host.locator('.big h1')).toBeVisible()
    const intro = (await host.locator('.big > *').allInnerTexts()).map((text) => text.trim())
    expect(intro).toHaveLength(3)
    expect(kinds).not.toContain(intro[0])
    kinds.add(intro[0]!)
    for (const phone of phones) {
      for (const text of intro) await expect(phone.getByText(text, { exact: true })).toBeVisible()
    }
    const kind = ['risk', 'truefalse', 'hints'].find((_, i) => intro[0] === kindNames[lang][i])!
    await look(`${kind}-intro`)
    await next()

    const total = kind === 'hints' ? 1 : 2
    for (let n = 1; n <= total; n++) {
      // Reading: the question everywhere, the answers locked.
      await expect(host.locator('h1.question')).toBeVisible()
      const text = await host.locator('h1.question').innerText()
      for (const phone of phones) {
        await expect(phone.getByRole('heading', { name: text, exact: true })).toBeVisible()
        await expect(phone.locator('section button:enabled')).toHaveCount(0)
      }
      if (n === 1) await look(`${kind}-reading`)
      await next()

      for (const phone of phones) await expect(pass(phone)).toBeEnabled()
      await overview(host, lang, sides, { round, n, total, kind })
      if (n === 1) await look(kind)
      const hint = async () => (await ana.locator('.hints li').first().innerText()).slice(1).trim()
      const right = rightAnswers.get(kind === 'hints' ? await hint() : text)!
      if (kind === 'risk') {
        await ana.getByRole('button', { name: w.four }).click()
        if (n === 1) await whole(ana, `four-${lang}`)
        await ana.getByRole('button', { name: String(right), exact: true }).click()
        const free = bob.getByRole('button', { name: typed })
        if (await free.isVisible()) {
          await free.click()
          if (n === 1) await whole(bob, `typed-${lang}`)
          await bob.getByRole('textbox').fill('xyz')
          await bob.getByRole('textbox').press('Enter')
        } else await pass(bob).click()
      } else if (kind === 'hints') {
        await ana.getByRole('textbox').fill(String(right))
        await ana.getByRole('textbox').press('Enter')
      } else {
        await ana.getByRole('button', { name: bools[right ? 0 : 1]! }).click()
        await bob.getByRole('button', { name: bools[right ? 1 : 0]! }).click()
      }
      if (kind === 'hints' || phones.length > 2) {
        // Somebody has not answered: the question goes on until the admin ends it.
        await expect(ana.getByText(w.sent)).toBeVisible()
        if (n === 1) await whole(ana, `sent-${lang}`)
        await next()
      }

      // Reveal: the right answer everywhere, and the points of each side.
      const answer = typeof right === 'boolean' ? bools[right ? 0 : 1]! : right
      await expect(host.locator('.solution')).toContainText(answer)
      for (const side of sides) {
        for (const phone of side.phones) {
          await expect(phone.locator('.solution')).toContainText(answer)
        }
        const points = side.phones[0]!.locator('.verdict .number, .mates > .number')
        side.sum += Number(/[+-]?\d+/.exec(await points.innerText())![0])
      }
      await ranks('aside li')
      if (n === 1) await look(`${kind}-reveal`)
      await next()
      await expect(host.locator('.solution')).toBeHidden()
    }

    if (round < 3) {
      await expect(host.locator('.choice')).toBeVisible()
      await ranks('.columns li')
      for (const phone of phones) await expect(phone.locator('section .huge')).toBeVisible()
      await look(`ranking-${round}`)
      await next()
    }
  }

  // Podium: the first three, then everybody else, with the sums of the points shown.
  await expect(host.locator('.podium li')).toHaveCount(Math.min(3, sides.length))
  await ranks('.podium li, .columns li')
  for (const { name, phones, sum } of sides) {
    const line = host.locator('.podium li, .columns li').filter({ hasText: name })
    await expect(line.locator('b').last()).toHaveText(String(sum))
    for (const phone of phones) {
      await expect(phone.locator('section > .number')).toHaveText(`${sum} points`)
      expect(place).toContain(await phone.locator('section > .huge').innerText())
    }
  }
  expect(sides[0]!.sum).toBeGreaterThan(0)
  await look('podium')
}
const kindNames = {
  fr: ['Choix du risque', 'Vrai ou faux', 'Quatre indices'],
  en: ['Choose your risk', 'True or false', 'Four hints'],
}

/** The main screen during a question. */
async function overview(
  host: Page,
  lang: Lang,
  sides: Side[],
  { round, n, total, kind }: { round: number; n: number; total: number; kind: string },
) {
  const fr = lang === 'fr'
  const header = host.locator('header')
  await expect(header).toContainText(`${fr ? 'Manche' : 'Round'} ${round}/3`)
  await expect(header).toContainText(`Question ${n}/${total}`)
  const players = sides.flatMap((side) => side.phones).length
  await expect(header).toContainText(`${players} ${fr ? 'joueurs' : 'players'}`)
  if (sides[0]!.phones.length > 1) await expect(header).toContainText(fr ? '1 équipe' : '1 team')
  await expect(host.locator('h1.question')).toBeInViewport({ ratio: 1 })
  if (kind === 'truefalse') {
    const main = host.locator('main')
    for (const answer of labels[lang].bools) await expect(main).toContainText(answer)
  }
  await expect(host.getByRole('timer')).toBeInViewport({ ratio: 1 })
  for (const { name } of sides) {
    await expect(host.locator('aside li').filter({ hasText: name })).toBeInViewport({ ratio: 1 })
  }
  const buttons = fr
    ? ['Pause', 'Suivant', 'Annuler la question', 'Son', 'Joueurs', 'Arrêter']
    : ['Pause', 'Next', 'Cancel the question', 'Sound', 'Players', 'Stop']
  if (round > 1 || n > 1) buttons.push(words[lang].flag)
  for (const name of buttons) {
    const button = host.getByRole('button', { name: new RegExp(`^${name}`) })
    await expect(button).toBeInViewport({ ratio: 1 })
  }
}

journey(
  '[FLOW-01] [SCREEN-01] [UI-01] [SEC-04] a full game in French, without teams',
  async ({ browser, baseURL }) => {
    const hosts = record(browser)
    const { host, code } = await openGame(browser, 'fr', 3, ['Jouer en équipes'])
    const ana = await join(browser, 'fr', code, 'Anna-Long-Name-1')
    const bob = await join(browser, 'fr', code, 'Bob')
    await expect(host.locator('.crowd li')).toHaveText(['Anna-Long-Name-1', 'Bob'])
    for (const phone of [ana, bob]) {
      await expect(phone.getByText(/équipe/i)).toHaveCount(0)
      await expect(phone.locator('main form, main section button')).toHaveCount(0)
    }
    await play(host, 'fr', [
      { name: 'Anna-Long-Name-1', phones: [ana], sum: 0 },
      { name: 'Bob', phones: [bob], sum: 0 },
    ])
    expect([...hosts]).toEqual([new URL(baseURL!).host])
  },
)

journey(
  '[FLOW-02] [SCREEN-01] [UI-01] [SEC-04] a full game in English, with teams',
  async ({ browser, baseURL }) => {
    const hosts = record(browser)
    const { host, code } = await openGame(browser, 'en', 3)
    const nicks = ['Anna-Long-Name-1', 'Bob', 'Cleo', 'Dan', 'Eve']
    const [ana, bob, cleo, dan, eve] = (await Promise.all(
      nicks.map((nick) => join(browser, 'en', code, nick)),
    )) as [Page, Page, Page, Page, Page]
    await ana.getByLabel('Team name').fill('The Long Bananas')
    await whole(ana, 'team-form-en')
    await ana.getByRole('button', { name: 'Create the team' }).click()
    await bob.getByRole('button', { name: 'Join The Long Bananas' }).click()
    await expect(host.locator('.teams li')).toContainText('Bob')
    await play(host, 'en', [
      { name: 'The Long Bananas', phones: [ana, bob], sum: 0 },
      { name: 'Cleo', phones: [cleo], sum: 0 },
      { name: 'Dan', phones: [dan], sum: 0 },
      { name: 'Eve', phones: [eve], sum: 0 },
    ])
    expect([...hosts]).toEqual([new URL(baseURL!).host])
  },
)

test('the choice of risk survives a reload', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, ['Vrai ou faux', 'Quatre indices'])
  const ana = await join(browser, 'fr', code, 'Ana')
  await host.getByRole('button', { name: 'Lancer la partie' }).click()
  await ana.getByRole('button', { name: '2 choix' }).click()
  await expect(ana.locator('.choice')).toHaveCount(2)
  await ana.reload()
  await expect(ana.locator('.choice')).toHaveCount(2)
  await expect(ana.getByRole('button', { name: '4 choix' })).toBeHidden()
})

// On its own server: a wrong password also slows down the next right one, from the same address.
withServer({})('wrong password, wrong code', async ({ page }) => {
  await page.goto('/admin')
  await page.locator('input').fill('not the secret')
  await page.locator('form button').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.goto('/ZZZZ')
  await expect(page.locator('h1')).toBeVisible()
})
