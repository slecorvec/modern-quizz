import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Question } from '../shared/types.ts'
import { join, kindNames, lowContrast, openGame, shoot, smallLibrary, smallThemes, stillPhases, whole, withServer, words, type Lang } from './helpers.ts'

/** The small library, and a picture for the mystery star: what it shows does not matter here. */
function starred() {
  const media = mkdtempSync(path(tmpdir(), 'quiz-last-'))
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  writeFileSync(path(media, 'star.png'), Buffer.from(pixel, 'base64'))
  const langs = ['fr', 'en']
  const known = smallLibrary(langs)
  const star: Question = {
    ...{ key: 'stars/curie', type: 'picture', theme: 'people', difficulty: 1, text: 'Qui est cette personne ?' },
    ...{ answer: 'Marie Curie', file: 'star.png', credit: 'Ada, CC BY 4.0' },
  }
  const pack = { name: 'stars', title: 'Étoiles', author: 'A', licence: 'CC0', media }
  const questions = Object.fromEntries(langs.map((lang) => [lang, [star]]))
  return new Library(known.themes, [...known.packs, { ...pack, questions }])
}
const rules = { phases: stillPhases, kinds: { truefalse: { questions: 1 }, risk: { questions: 1 }, flags: { questions: 1 } } }
const test = withServer({ library: starred(), rules })
const button = (page: Page | Locator, name: string | RegExp) => page.getByRole('button', { name })
const next = (host: Page, lang: Lang = 'fr') => button(host, words[lang].next).click()
const card = (phone: Page) => phone.locator('section > .card').filter({ hasText: /avantages|advantages/ })

/** The ranking of the first round: those who are said to be right have points, the others none. */
async function ranked(browser: Browser, lang: Lang, nicks: string[], right: number[], prepare?: (phones: Page[]) => Promise<void>) {
  const without = prepare ? [] : ['Jouer en équipes']
  const { host, code } = await openGame(browser, lang, 4, without, ['truefalse'], undefined, false, false, true, ['star'])
  await host.emulateMedia({ reducedMotion: 'reduce' })
  await host.setViewportSize({ width: 1920, height: 1080 })
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, lang, code, nick))
  await prepare?.(phones)
  await button(host, words[lang].start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  for (const _ of [1, 2]) await next(host, lang)
  for (const [i, phone] of phones.entries()) {
    await button(phone, right.includes(i) ? (lang === 'fr' ? 'Vrai' : 'True') : words[lang].pass).click()
  }
  await expect(host.locator('.solution')).toBeVisible()
  await next(host, lang)
  await expect(host.locator('.star')).toBeVisible()
  return { host, phones }
}

/** What a finger would touch there: nothing else covers any part of it, and all of it is on screen. */
const bare = (one: Locator) =>
  one.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect()
    const at = (from: number, to: number) => [from + 4, (from + to) / 2, to - 4]
    return (
      left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight &&
      at(left, right).every((x) => at(top, bottom).every((y) => element.contains(document.elementFromPoint(x, y))))
    )
  })
const still = (host: Page) => host.evaluate(() => document.documentElement.scrollHeight)
const inside = (host: Page) => host.locator('main').evaluate((main) => main.scrollHeight - main.clientHeight)

for (const [width, height] of [[320, 568], [360, 640], [390, 664]] as const) {
  test(`[FLOW-29] the advantages of the last one come first, ${width} x ${height}`, async ({ browser }) => {
    const { phones } = await ranked(browser, 'fr', ['Anastasia-Louise', 'Bob', 'Cleo'], [1, 2], async (all) => {
      for (const phone of all) await phone.setViewportSize({ width, height })
    })
    const [ana, bob] = phones as [Page, Page]
    const title = ana.getByRole('heading', { name: 'Tu es dernier : tes avantages' })
    await expect(title).toBeVisible()
    await expect(ana.locator('.bar')).toBeVisible()
    await shoot(ana, `last-first-${width}`)
    const first = card(ana).getByRole('button').first()
    await expect(first).toBeEnabled()
    expect(await ana.evaluate(() => scrollY)).toBe(0)
    expect(await bare(title)).toBe(true)
    expect(await bare(first)).toBe(true)
    expect(smallThemes).toContain(await first.innerText())

    // Above the rank and the star; the duel after the theme, the actions after the duel.
    const tops = [title, first, button(ana, 'Lancer un duel'), ana.getByText('Tes trois actions sont de nouveau là'), ana.locator('.huge'), ana.getByRole('heading', { name: 'Étoile mystérieuse' })]
    const places = []
    for (const one of tops) places.push((await one.boundingBox())!.y)
    expect(places).toEqual(places.toSorted((a, b) => a - b))
    await expect(card(bob)).toHaveCount(0)

    const duel = button(ana, 'Lancer un duel')
    await duel.scrollIntoViewIfNeeded()
    expect(await bare(duel)).toBe(true)
    await duel.tap()
    await expect(ana.getByRole('dialog', { name: 'Contre qui ?' })).toBeVisible()
  })
}

test('[FLOW-30] every screen says who is last, and what is left to it', async ({ browser }) => {
  const { host, phones } = await ranked(browser, 'fr', ['Anastasia-Louise', 'Bob', 'Cleo'], [1, 2])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  const others = [host, bob, cleo]
  const said = async (text: string) => {
    for (const screen of others) {
      await expect(screen.getByText(`Dernière place : Anastasia-Louise. Peut encore ${text}.`, { exact: true })).toBeVisible()
    }
    await expect(ana.getByText(/Dernière place/)).toHaveCount(0)
    expect(await still(host)).toBe(1080)
    expect(await inside(host)).toBeLessThan(2)
  }
  await said('choisir le prochain thème, lancer un duel et réutiliser ses trois actions')
  await whole(ana, 'last-card-phone')
  await whole(bob, 'last-told-phone')
  await whole(host, 'last-ranking-host')
  for (const colorScheme of ['dark', 'light'] as const) {
    await ana.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    expect(await ana.evaluate(lowContrast), colorScheme).toEqual([])
  }

  const theme = card(ana).locator('.risks button').nth(1)
  const name = await theme.innerText()
  await theme.click()
  await said('lancer un duel et réutiliser ses trois actions')
  for (const screen of [host, ...phones]) await expect(screen.getByRole('heading', { name })).toBeVisible()
  await expect(card(ana)).toContainText(name)
  await button(ana, 'Lancer un duel').click()
  await ana.getByRole('dialog').getByRole('button', { name: 'Cleo' }).click()
  await said('réutiliser ses trois actions')
  for (const screen of [host, ...phones]) await expect(screen.getByText('Anastasia-Louise défie Cleo en duel')).toBeVisible()
  await expect(card(ana)).toContainText('défie Cleo en duel')
  await expect(card(ana)).toContainText(name)
  await expect(card(ana).getByRole('button')).toHaveCount(0)
  await whole(ana, 'last-done-phone')
  await whole(host, 'last-done-host')
})

test('[FLOW-30] the last side is a team, in English', async ({ browser }) => {
  const { host, phones } = await ranked(browser, 'en', ['Ana', 'Abe', 'Bob'], [2], async ([ana, abe]) => {
    await ana!.getByLabel('Team name').fill('Reds')
    await button(ana!, 'Create the team').click()
    await button(abe!, 'Join Reds').click()
    await expect(abe!.getByRole('heading', { name: 'Reds' })).toBeVisible()
  })
  const [ana, abe, bob] = phones as [Page, Page, Page]
  for (const phone of [ana, abe]) {
    await expect(phone.getByRole('heading', { name: 'Your team is last: its advantages' })).toBeVisible()
    await expect(card(phone)).toContainText('The three actions of your team are back for the next round, once each.')
  }
  for (const screen of [host, bob]) {
    await expect(screen.getByText('Last place: Reds. Can still choose the next theme, ask for a duel, and use the three actions again.')).toBeVisible()
  }
  await whole(abe, 'last-team-phone')
  await card(abe).locator('.risks button').first().click()
  await expect(card(ana).locator('.risks')).toHaveCount(0)
})

test('[FLOW-31] the last one chooses the next round, then its theme', async ({ browser }) => {
  test.setTimeout(90_000)
  // Two kinds with five themes come first, then the flags, which have none, then the same two again.
  const kinds = ['risk', 'truefalse', 'flags'] as const
  const { host, code } = await openGame(browser, 'fr', 5, ['Jouer en équipes'], [...kinds])
  await host.setViewportSize({ width: 1920, height: 1080 })
  const phones: Page[] = []
  for (const nick of ['Ana', 'Bob']) phones.push(await join(browser, 'fr', code, nick))
  for (const phone of phones) await phone.setViewportSize({ width: 320, height: 568 })
  await button(host, words.fr.start).click()
  const { flags } = kindNames.fr
  for (const _ of [1, 2]) {
    await expect(host.locator('.big h1')).toBeVisible()
    for (const _ of [1, 2, 3, 4]) await next(host)
    await expect(host.getByText(/Dernière place/)).toBeVisible()
    if (_ === 1) await next(host)
  }
  await expect(host.getByText(/^Dernière place : (Ana|Bob)\. Peut encore choisir la prochaine manche et/)).toBeVisible()
  const name = (await host.getByText(/^Dernière place/).innerText()).includes('Ana') ? 'Ana' : 'Bob'
  const [last, other] = (name === 'Ana' ? phones : phones.toReversed()) as [Page, Page]
  await expect(host.getByRole('heading', { name: `${name} choisit la prochaine manche` })).toBeVisible()
  await expect(card(last)).toContainText('Choisis la prochaine manche')
  const options = card(last).locator('.risks button')
  await expect(options).toHaveCount(2)
  await expect(options.first()).toContainText(flags)
  await expect(options.first()).toContainText('prévue')
  await expect(options.last()).not.toContainText('prévue')
  const chosen = (await options.last().innerText()).trim()
  expect([kindNames.fr.risk, kindNames.fr.truefalse]).toContain(chosen)
  await expect(host.locator('.choice .options')).toContainText(flags)
  await expect(host.locator('.choice .options')).toContainText(chosen)
  await expect(other.locator('section button')).toHaveCount(0)
  await expect(host.getByRole('listitem').and(host.locator('[aria-current=step]'))).toHaveAttribute('title', flags)
  await whole(last, 'last-round-phone')
  await whole(host, 'last-round-host')

  await options.last().click()
  await expect(host.getByRole('heading', { name: `${name} choisit le prochain thème` })).toBeVisible()
  await expect(host.locator('[aria-current=step]')).toHaveAttribute('title', chosen)
  for (const screen of [host, last, other]) await expect(screen.getByText(`Prochaine manche : ${chosen}`).first()).toBeVisible()
  await expect(card(last).locator('.risks button')).toHaveCount(3)
  await whole(last, 'last-round-theme-phone')
  const theme = await card(last).locator('.risks button').first().innerText()
  await card(last).locator('.risks button').first().click()
  await expect(host.getByRole('heading', { name: theme })).toBeVisible()
  await next(host)
  for (const screen of [host, last, other]) {
    await expect(screen.getByRole('heading', { name: chosen })).toBeVisible()
    await expect(screen.locator('main .theme')).toHaveText(theme)
  }
})
