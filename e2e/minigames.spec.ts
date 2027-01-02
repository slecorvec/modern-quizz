import { expect, type Browser, type Page } from '@playwright/test'
import { miniGames, slotsOf, type MiniGame, type MiniItem } from '../shared/minigames.ts'
import { Library } from '../server/library.ts'
import { solve } from '../shared/sudoku.ts'
import { rightAnswers } from '../test/solvers.ts'
import {
  choose,
  join,
  lowContrast,
  openGame,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
} from './helpers.ts'

const w = words.fr
const names: Record<MiniGame, string> = {
  sequence: 'La suite',
  odd: 'L’intrus',
  stroop: 'Couleur ou mot',
  sums: 'Calcul mental',
  count: 'Combien ?',
  positions: 'Cases mémoire',
  simon: 'Répète après moi',
  rotation: 'Même forme',
  difference: 'La différence',
  sudoku: 'Mini-sudoku',
}
/** Questions that a hard game can draw too. */
function library() {
  const { themes, packs } = smallLibrary()
  return new Library(
    themes,
    packs.map((pack) => ({
      ...pack,
      questions: { fr: pack.questions['fr']!.map((one) => ({ ...one, difficulty: 3 })) },
    })),
  )
}
/**
 * A server where that mini-game is the only one, in rounds of one question: it comes before the second round.
 */
const only = (game: MiniGame, limit = 600) =>
  withServer({
    library: library(),
    rules: {
      phases: stillPhases,
      kinds: { truefalse: { questions: 1, limit: 600 } },
      minigames: {
        limits: Object.fromEntries(miniGames.map((other) => [other, other === game ? limit : 0])),
      },
    },
  })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()

interface Shown {
  puzzle?: MiniItem[]
  givens?: number[]
}
/** What the phones have received of the last mini-game: all that a player can know. */
function watch(shown: Shown) {
  return async (phone: Page) => {
    phone.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        const message = JSON.parse(String(payload)) as { type: string; question?: Shown & { kind: string } }
        if (message.type === 'prepare' && message.question?.kind === 'mini') {
          Object.assign(shown, message.question)
        }
      }),
    )
  }
}

/** Up to the intro of the mini-game, after the first round. */
async function begin(browser: Browser, nicks: string[], difficulty = 'Normale') {
  const shown: Shown = {}
  const without = ['Jouer en équipes']
  const { host, code } = await openGame(browser, 'fr', 2, without, ['truefalse'], difficulty, true, true)
  // Nothing is looked at while it moves.
  await host.emulateMedia({ reducedMotion: 'reduce' })
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, 'fr', code, nick, watch(shown)))
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  for (const phone of phones) await button(phone, 'Vrai').click()
  await expect(host.locator('.solution')).toBeVisible()
  await next(host)
  await expect(host.getByText('D’abord, un mini-jeu')).toBeVisible()
  await next(host)
  await expect(phones[0]!.locator('header')).toContainText('Mini-jeu')
  return { host, phones, shown, code }
}
/** From the intro until the answers are open. */
async function open(host: Page, phones: Page[]) {
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await expect(host.locator('.race')).toHaveCount(0)
  // The rule again, and nothing of the game itself.
  for (const phone of phones) await expect(phone.locator('.play, .grid')).toHaveCount(0)
  await next(host)
  for (const phone of phones) await expect(phone.locator('.pass')).toBeEnabled()
}

const answers = (phone: Page) => phone.locator('.play button')
/** Taps the right answers of the items that are left; `each` is called before each item. */
async function play(phone: Page, items: MiniItem[], each?: (item: MiniItem) => Promise<unknown>) {
  for (const [i, item] of items.entries()) {
    await expect(phone.locator('.play li').nth(i)).toHaveClass(/now/)
    await each?.(item)
    for (const value of rightAnswers(item)) await answers(phone).nth(value).click()
  }
}

/** Everything to tap is on the screen, at least 48 px high and wide, on the smallest phone. */
async function reachable(phone: Page, name: string) {
  for (const size of [
    { width: 320, height: 568 },
    { width: 568, height: 320 },
  ]) {
    await phone.setViewportSize(size)
    const wrong = await phone.evaluate(() =>
      [...document.querySelectorAll('.play button, .question .pass')].flatMap((one) => {
        const { left, top, right, bottom, width, height } = one.getBoundingClientRect()
        const seen = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
        const label = one.getAttribute('aria-label') ?? one.textContent
        return seen && width >= 47.9 && height >= 47.9 ? [] : [`${label} ${left} ${top} ${width} ${height}`]
      }),
    )
    expect(wrong, `${name}, ${size.width} × ${size.height}`).toEqual([])
    const broken = await phone.locator('.play .number').evaluateAll((all) =>
      all.flatMap((one) => {
        const range = document.createRange()
        range.selectNodeContents(one)
        const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)))
        return lines.size > 1 ? [one.textContent] : []
      }),
    )
    expect(broken, name).toEqual([])
  }
  await phone.setViewportSize({ width: 320, height: 568 })
}

/** The main screen of a computer or of a television shows it all. */
async function still(host: Page) {
  await host.setViewportSize({ width: 1920, height: 1080 })
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
}

/** On both screens, in both modes. */
async function readable(...pages: Page[]) {
  for (const page of pages) {
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      expect(await page.evaluate(lowContrast), colorScheme).toEqual([])
    }
  }
}

for (const game of miniGames) {
  const test = only(game)
  test(`[MINI-21] [MINI-25] ${game}, from its rule to its ranking`, async ({ browser }) => {
    test.setTimeout(120_000)
    const { host, phones, shown } = await begin(browser, ['Ana', 'Bob'], 'Difficile')
    const [ana, bob] = phones as [Page, Page]
    await ana.setViewportSize({ width: 320, height: 568 })
    for (const page of [host, ana]) await expect(page.locator('h1')).toHaveText(names[game])
    await expect(host.getByText('Exemple')).toBeVisible()
    await still(host)
    await whole(host, `mini-${game}-intro-host`)
    await whole(ana, `mini-${game}-intro`)
    await readable(host, ana)
    await open(host, [ana, bob])
    await still(host)
    await whole(host, `mini-${game}-host`)
    await whole(ana, `mini-${game}`)
    await readable(host, ana)

    if (game === 'sudoku') {
      const givens = shown.givens!
      const solution = solve(givens)[0]!
      for (const [i, value] of givens.entries()) {
        if (value) continue
        await ana.locator('.grid button').nth(i).click()
        await button(ana.locator('.pad').page(), String(solution[i])).last().click()
      }
      await ana.getByRole('button', { name: /^Envoyer/ }).click()
    } else {
      await play(ana, shown.puzzle!, (item) => reachable(ana, `${game} ${JSON.stringify(item)}`))
    }
    // Sent by itself after the last answer.
    await expect(ana.getByText(w.sent)).toBeVisible()
    const total = game === 'sudoku' ? 20 : shown.puzzle!.reduce((sum, item) => sum + slotsOf(item), 0)
    await expect(host.locator('.race li').first()).toContainText(`${total}/${total}`)
    await button(bob, w.pass).click()

    await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
    await expect(ana.locator('.solution')).toContainText(
      game === 'sudoku' ? '20/20 cases justes' : `${total} sur ${total}`,
    )
    await expect(bob.locator('.verdict')).toContainText('Pas de réponse')
    const race = host.locator('.race li')
    await expect(race.first()).toContainText('Ana')
    await expect(race.first()).toContainText(/1\d\d pts/)
    await expect(race.last()).toContainText(`0/${total}`)
    await still(host)
    await whole(host, `mini-${game}-reveal-host`)
    await whole(ana, `mini-${game}-reveal`)
    await readable(host, ana, bob)
    await next(host)
    await expect(ana.locator('header')).toContainText('Manche 2/2')
    await expect(ana.getByText('Mini-jeu')).toHaveCount(0)
  })
}

only('odd')('[MINI-22] on the setup page, then in the rules', async ({ browser, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/new')
  await button(page, 'FR').click()
  await expect(button(page, w.create)).toBeEnabled()
  const box = page.getByLabel(w.games)
  await expect(box).toBeChecked()
  await box.hover()
  await expect(page.getByRole('tooltip')).toHaveText(/petit jeu d’une minute au plus.*entre deux manches.*Jamais deux fois le même/)
  await page.mouse.move(0, 0)
  const minutes = async () =>
    Number(/Environ (\d+) min/.exec(await page.getByText(/Environ/).innerText())![1])
  await choose(page, 'fr', ['truefalse'], true)
  const longer = await minutes()
  await box.uncheck()
  expect(await minutes()).toBeLessThan(longer)

  for (const games of [true, false]) {
    const { code } = await openGame(browser, 'fr', 1, [], ['truefalse'], undefined, true, games)
    const visitor = await browser.newPage({ locale: 'fr-FR' })
    await visitor.goto(`/${code}`)
    await expect(visitor.locator('.rules')).toBeVisible()
    await expect(visitor.getByText('Des mini-jeux surprises')).toHaveCount(games ? 1 : 0)
  }
})

const steps = (phone: Page) => phone.locator('.play li')
only('odd', 25)('[MINI-23] a reload, then the limit', async ({ browser }) => {
  const { host, phones, shown } = await begin(browser, ['Ana'])
  const [ana] = phones as [Page]
  await open(host, phones)
  await play(ana, shown.puzzle!.slice(0, 2))
  await expect(host.locator('.race li')).toContainText('2/5')
  await ana.reload()
  await expect(steps(ana).nth(2)).toHaveClass(/now/)
  await expect(ana.locator('.play .done')).toHaveCount(2)
  await expect(ana.locator('.solution')).toContainText('2 sur 5', { timeout: 30_000 })
  await expect(ana.locator('.verdict')).toContainText('+40')
  await expect(host.locator('.race li')).toContainText('2/5')
})

for (const game of ['positions', 'simon'] as const) {
  only(game)(`[MINI-23] ${game} is shown again after a pause, not once started`, async ({ browser }) => {
    const { host, phones, shown } = await begin(browser, ['Ana'])
    const [ana] = phones as [Page]
    const [first] = shown.puzzle!
    const total = slotsOf(first!)
    const status = ana.locator('.play [role=status]')
    const lit = ana.locator('.play .lit')
    // One light after the other, or all of them.
    const lights = game === 'simon' ? 1 : total
    await open(host, phones)
    await expect(status).toHaveText('Regarde bien…')
    await expect(lit).toHaveCount(lights)
    await button(host, w.pause).click()
    await expect(ana.locator('.play')).toHaveCount(0)
    await button(host, 'Reprendre').click()
    await expect(status).toHaveText('Regarde bien…')
    await expect(lit).toHaveCount(lights)
    await expect(status).toHaveText(`À toi : 0/${total}`)
    await expect(lit).toHaveCount(0)
    await answers(ana).nth(rightAnswers(first!)[0]!).click()
    await expect(status).toHaveText(`À toi : 1/${total}`)
    await ana.reload()
    await expect(status).toBeVisible()
    expect(await status.innerText()).toBe(`À toi : 1/${total}`)
    await expect(answers(ana).first()).toBeEnabled()
  })
}

only('simon')('[MINI-32] the first light leaves time to look down', async ({ browser }) => {
  const { host, phones, shown } = await begin(browser, ['Ana'])
  const [ana] = phones as [Page]
  /** Between the pads and their first light, in milliseconds. */
  const lead = () =>
    ana.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let came = 0
          const look = () => {
            if (document.querySelector('.play .waits') && !came) came = performance.now()
            if (document.querySelector('.play .lit')) return resolve(performance.now() - came)
            requestAnimationFrame(look)
          }
          look()
        }),
    )
  const first = lead()
  await open(host, phones)
  expect(await first).toBeGreaterThan(1500)
  await expect(ana.locator('.play [role=status]')).toContainText('À toi')
  const second = lead()
  for (const pad of rightAnswers(shown.puzzle![0]!)) await answers(ana).nth(pad).click()
  expect(await second).toBeLessThan(1000)
})

only('sums')('[MINI-24] a double tap answers one item only', async ({ browser }) => {
  const { host, phones } = await begin(browser, ['Ana'])
  const [ana] = phones as [Page]
  await open(host, phones)
  for (const done of [1, 2, 3]) {
    // No item is fresh any more.
    await expect(ana.locator('.play [inert]')).toHaveCount(0)
    const { x, y, width, height } = (await answers(ana).first().boundingBox())!
    await ana.mouse.dblclick(x + width / 2, y + height / 2)
    await expect(ana.locator('.play [inert]')).toHaveCount(0)
    await expect(ana.locator('.play .done')).toHaveCount(done)
  }
})

only('odd')('[MINI-29] announced in the ranking, and to who uses an action', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, ['Jouer en équipes'], ['truefalse'], undefined, true, true)
  const [ana, bob] = [await join(browser, 'fr', code, 'Ana'), await join(browser, 'fr', code, 'Bob')]
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  await button(ana, 'Vrai').click()
  await button(bob, w.pass).click()
  await expect(ana.getByText('Pour le mini-jeu qui arrive')).toBeVisible()
  await expect(ana.getByText('Pour la prochaine question')).toHaveCount(0)
  await next(host)
  for (const page of [host, ana, bob]) {
    await expect(page.getByText('D’abord, un mini-jeu : L’intrus')).toBeVisible()
  }
  await whole(host, 'mini-ranking-host')
  await whole(ana, 'mini-ranking')
  await next(host)
  await expect(host.locator('h1')).toHaveText('L’intrus')
})
