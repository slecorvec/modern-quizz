import { expect, type Browser, type Page } from '@playwright/test'
import { join, lowContrast, openGame, smallLibrary, stillPhases, whole, withServer, words, type Lang } from './helpers.ts'

const w = words.fr
const { plan: _, ...phases } = stillPhases
const kinds = { truefalse: { questions: 1, limit: 600 }, risk: { questions: 1, limit: 600 } }
const test = withServer({ library: smallLibrary(), rules: { phases, kinds, duel: { choice: 600 } } })
/** With the real questions: every kind of round. */
const real = withServer({ rules: { phases } })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()
const steps = (page: Page) => page.locator('.programme > li')
const goes = (page: Page) => page.locator('.bar button')
const alone = ['Jouer en équipes', 'Actions entre joueurs']
/** The main screen of a television shows it all. */
async function still(host: Page) {
  await host.setViewportSize({ width: 1920, height: 1080 })
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  expect(await host.locator('main').evaluate((main) => main.scrollHeight - main.clientHeight)).toBeLessThan(2)
}
async function readable(...pages: Page[]) {
  for (const page of pages) {
    // A finger goes through the theme of the header: the measure must not.
    await page.addStyleTag({ content: '.own-theme { pointer-events: auto !important }' })
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      expect(await page.evaluate(lowContrast), colorScheme).toEqual([])
    }
  }
}
/** A team of two: a team of one plays as a lone player. */
async function team(browser: Browser, lang: Lang, code: string) {
  const ana = await join(browser, lang, code, 'Ana')
  await ana.getByRole('textbox').last().fill('Rouges')
  await ana.getByRole('textbox').last().press('Enter')
  const bob = await join(browser, lang, code, 'Bob')
  await bob.getByRole('button', { name: `${lang === 'en' ? 'Join' : 'Rejoindre'} Rouges` }).click()
  await expect(ana.getByText('Bob')).toBeVisible()
  return ana
}
/** Players who only connect. Not from a page: a browser delays the connections opened in a burst. */
function crowd(host: Page, code: string, count: number, ready: number) {
  return Array.from({ length: count }, (_, i) => {
    const socket = new WebSocket(`${new URL(host.url()).origin.replace('http', 'ws')}/ws`)
    const say = (message: object) => socket.send(JSON.stringify(message))
    let page = 0
    socket.onopen = () => {
      say({ type: 'hello', role: 'player', code })
      say({ type: 'join', nick: `Mademoiselle M${i}`.slice(0, 16) })
    }
    socket.onmessage = ({ data }) => {
      const { view } = JSON.parse(String(data)) as { view?: { ready: { page: number } | null } }
      if (i >= ready || !view?.ready || view.ready.page === page) return
      page = view.ready.page
      say({ type: 'go', page, on: true })
    }
    return socket
  })
}

test('[PLAN-01] the programme of the game, on both screens', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 4, [], ['truefalse', 'risk'], undefined, true, true)
  const ana = await team(browser, 'fr', code)
  await button(host, w.start).click()
  await expect(host.getByRole('heading', { name: 'Au programme' })).toBeVisible()
  await expect(ana.getByRole('heading', { name: 'Au programme' })).toBeVisible()
  for (const page of [host, ana]) {
    await expect(steps(page)).toHaveCount(7)
    const mini = await steps(page).evaluateAll((all) => all.map((one) => one.classList.contains('mini')))
    expect(mini.filter(Boolean)).toHaveLength(3)
    expect(mini.at(0)).toBe(false)
    await expect(steps(page).filter({ hasText: 'Mini-jeu' }).locator('p:not(.team)')).toHaveCount(3)
    await expect(steps(page).last()).toContainText('×2')
    await expect(page.locator('.programme .double')).toHaveCount(1)
    await expect(page.getByText('Vrai ou faux ?')).toHaveCount(1)
  }
  await expect(host.getByText('Équipe : vote à la majorité.')).toBeVisible()
  await expect(host.getByText('Équipe : la meilleure réponse, −25 % par erreur.')).toBeVisible()
  await expect(ana.getByText(/^Équipe :/)).toHaveCount(0)
  await still(host)
  await whole(host, 'plan-host')
  await whole(ana, 'plan-phone')
  await readable(host, ana)
  await next(host)
  await expect(host.getByText('Manche 1/4')).toBeVisible()
  await expect(steps(host)).toHaveCount(0)
})

real('[PLAN-06] twenty rounds and the mini-games on one screen', async ({ browser }) => {
  test.setTimeout(150_000)
  for (const lang of ['fr', 'en'] as const) {
    const { host, code } = await openGame(browser, lang, 20, [], ['risk', 'truefalse', 'hints', 'estimate', 'timeline', 'list', 'pair', 'chain', 'flags', 'letters', 'ladder', 'witness', 'film'], undefined, true, true)
    const ana = await team(browser, lang, code)
    // The names of those who are ready take two lines.
    const others = crowd(host, code, 8, 0)
    await expect(host.getByText(lang === 'fr' ? '10 joueurs' : '10 players')).toBeVisible()
    await button(host, words[lang].start).click()
    await expect(steps(host).first()).toBeVisible()
    expect(await steps(host).count()).toBeGreaterThan(25)
    await still(host)
    await expect(steps(host).last()).toBeInViewport({ ratio: 1 })
    await whole(host, `plan-long-host-${lang}`)
    await whole(ana, `plan-long-phone-${lang}`)
    await expect(async () => {
      if ((await host.locator('.trail').count()) === 0) await button(host, words[lang].next).click()
      await expect(host.locator('.trail')).toBeVisible({ timeout: 300 })
    }).toPass()
    await still(host)
    await expect(host.locator('.trail .over')).toHaveCount(1)
    await expect(host.locator('.trail [aria-current]')).toHaveCount(1)
    await whole(host, `trail-host-${lang}`)
    for (const socket of others) socket.close()
    await host.context().close()
  }
})

test('[READY-05] two phones, and the one that is not ready', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, alone, ['truefalse'], undefined, true)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await button(host, w.start).click()
  // The programme too is ended by the players.
  await goes(ana).click()
  await expect(goes(bob)).toContainText('1/2')
  await expect(host.locator('.ready li.yes')).toHaveText(/Ana/)
  await goes(bob).click()
  await expect(host.getByText('Manche 1/2')).toBeVisible()
  await expect(goes(ana)).toHaveCount(0)
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  await button(ana, 'Vrai').click()
  await button(bob, 'Vrai').click()
  await expect(host.locator('.solution')).toBeVisible()
  await expect(host.locator('.ready')).toContainText('Prêts : 0/2')
  await goes(ana).click()
  const line = (nick: string) => host.locator('.ready li', { hasText: nick })
  await expect(line('Ana')).toContainText('✓')
  await expect(line('Bob')).toContainText('…')
  const colour = (nick: string) => line(nick).evaluate((one) => getComputedStyle(one).borderColor)
  expect(await colour('Ana')).not.toBe(await colour('Bob'))
  await expect(goes(ana)).toHaveAttribute('aria-pressed', 'true')
  for (const phone of [ana, bob]) {
    await expect(goes(phone)).toContainText('1/2')
    await expect(goes(phone)).toBeInViewport({ ratio: 1 })
  }
  await still(host)
  await whole(host, 'ready-host')
  await whole(ana, 'ready-phone')
  await readable(host, ana, bob)
  await goes(ana).click()
  await expect(host.locator('.ready')).toContainText('Prêts : 0/2')
  // Nothing during a pause.
  await button(host, w.pause).click()
  await expect(goes(ana)).toHaveCount(0)
  await button(host, w.resume).click()
  await goes(ana).click()
  await goes(bob).click()
  await expect(host.locator('.solution')).toHaveCount(0)
  await expect(host.locator('.trail')).toBeVisible()
})

test('[READY-06] thirty players', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, alone, ['truefalse'], undefined, true)
  const sockets = crowd(host, code, 30, 5)
  await expect(host.getByText('30 joueurs')).toBeVisible()
  await button(host, w.start).click()
  await expect(host.locator('.ready')).toContainText('Prêts : 5/30')
  await expect(host.locator('.ready li')).toHaveCount(6)
  await expect(host.locator('.ready li.yes')).toHaveCount(0)
  await expect(host.locator('.ready li').last()).toHaveText('et 20 de plus')
  await still(host)
  await whole(host, 'ready-crowd-host')
  for (const socket of sockets) socket.close()
})

test('[PACE-04] the breaks, changed during the game', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, alone, ['truefalse'], undefined, true)
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  await next(host)
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  await button(ana, 'Vrai').click()
  await expect(host.locator('.solution')).toBeVisible()
  const left = async () => Number(/\d+/.exec(await host.locator('.timer').innerText())![0])
  const before = await left()
  await button(host, 'Rythme').click()
  const dialog = host.getByRole('dialog', { name: 'Rythme' })
  const line = (name: string) => dialog.locator('.break', { hasText: name })
  const [reveal, ranking] = [line('question'), line('jeux')]
  const first = await reveal.locator('output').innerText()
  const second = await ranking.locator('output').innerText()
  await reveal.getByRole('button').last().click()
  await expect(reveal.locator('output')).not.toHaveText(first)
  await expect(ranking.locator('output')).toHaveText(second)
  await expect.poll(left).toBeGreaterThan(before)
  await reveal.getByRole('button').first().click()
  await expect(reveal.locator('output')).toHaveText(first)
  await expect.poll(left).toBeLessThanOrEqual(before)
  await ranking.getByRole('button').first().click()
  await expect(ranking.locator('output')).not.toHaveText(second)
  await ranking.getByRole('button').last().click()
  await expect(ranking.locator('output')).toHaveText(second)
  await whole(host, 'pace-host')
  await readable(host)
  await button(dialog as unknown as Page, 'Fermer').click()
  await expect(dialog).toHaveCount(0)
})

test('[PLAN-08] where the game is, all along', async ({ browser }) => {
  test.setTimeout(120_000)
  const { host, code } = await openGame(browser, 'fr', 2, alone, ['truefalse'], undefined, true, true, true)
  const phones = [await join(browser, 'fr', code, 'Ana'), await join(browser, 'fr', code, 'Bob'), await join(browser, 'fr', code, 'Cleo')]
  const ana = phones[0]!
  await ana.setViewportSize({ width: 320, height: 568 })
  const header = (page: Page) => page.locator('header').first()
  const both = async (...texts: string[]) => {
    for (const page of [host, ana]) for (const text of texts) await expect(header(page)).toContainText(text)
  }
  await button(host, w.start).click()
  await both('2 manches')
  await next(host)
  await both('Manche 1/2', 'Question 1/1')
  await next(host)
  await both('Manche 1/2', 'Question 1/1')
  await next(host)
  // Ana is the last one: the duel is hers.
  await button(ana, w.pass).click()
  for (const phone of phones.slice(1)) await button(phone, 'Vrai').click()
  await expect(host.locator('.solution')).toBeVisible()
  await both('Manche 1/2', 'Question 1/1')
  await button(host, w.pause).click()
  await both('Manche 1/2')
  await button(host, w.resume).click()
  await next(host)
  await expect(host.locator('.trail')).toBeVisible()
  await both('Manche 1/2')
  await button(ana, 'Lancer un duel').click()
  await ana.getByRole('dialog', { name: 'Contre qui ?' }).getByRole('button', { name: 'Bob' }).click()
  const seen: string[] = []
  for (let i = 0; i < 30 && (await host.locator('.podium').count()) === 0; i++) {
    const text = await header(ana).innerText()
    for (const word of ['Mini-jeu', 'Duel']) {
      if (!text.includes(word) || seen.includes(word)) continue
      seen.push(word)
      await both('Manche 1/2', word)
      await whole(ana, `header-${word}-phone`)
      await whole(host, `header-${word}-host`)
    }
    if (text.includes('Manche 2/2')) break
    await next(host)
    await host.waitForTimeout(300)
  }
  expect(seen.toSorted()).toEqual(['Duel', 'Mini-jeu'])
  await both('Manche 2/2')
})
