import { expect, type Page } from '@playwright/test'
import { join, openGame, smallLibrary, stillPhases, whole, withServer, words } from './helpers.ts'

/** Rounds of two statements, all true, and phases that wait for the admin. */
const test = withServer({
  library: smallLibrary(['fr', 'en']),
  rules: { phases: stillPhases, kinds: { truefalse: { questions: 2, limit: 600 } } },
})
const w = words.fr
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })

test('[TOKEN-14] a round with a token, in French', async ({ browser }) => {
  test.setTimeout(90_000)
  const { host, code } = await openGame(browser, 'fr', 2, [], ['truefalse'], undefined, true, false, false, ['tokens'])
  await host.emulateMedia({ reducedMotion: 'reduce' })
  await host.setViewportSize({ width: 1920, height: 1080 })
  const ana = await join(browser, 'fr', code, 'Anastasia-Louise')
  const bob = await join(browser, 'fr', code, 'Bob')
  for (const phone of [ana, bob]) await phone.setViewportSize({ width: 320, height: 568 })
  const next = () => button(host, w.next).click()
  await button(host, w.start).click()

  const place = button(ana, 'Poser un jeton bonus')
  await expect(place).toContainText('Tes gains de la manche × 1,5')
  await expect(place).toContainText('Jetons restants : 3')
  await whole(ana, 'token-offer-phone')
  await place.click()
  await expect(ana.getByRole('status')).toContainText('Jeton posé : gains × 1,5')
  await whole(ana, 'token-placed-phone')
  await button(ana, 'Le reprendre').click()
  await expect(place).toContainText('Jetons restants : 3')
  await place.click()
  await expect(host.locator('main')).not.toContainText('Jeton')
  await next()
  await expect(ana.locator('header')).toContainText('×1,5')
  await expect(bob.locator('header')).not.toContainText('×')
  await next()
  await whole(ana, 'token-question-phone')
  await button(ana, 'Vrai').click()
  await button(bob, 'Faux').click()
  await expect(host.locator('.tokens')).toContainText(/Jeton bonus, gains × 1,5 :\s*Anastasia-Louise/)
  await expect(host.locator('.tokens')).not.toContainText('Bob')
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  await whole(host, 'token-reveal-host')
  await next()
  await next()
  for (const phone of [ana, bob]) await button(phone, 'Vrai').click()
  await expect(host.locator('.solution')).toBeVisible()
  await expect(host.locator('.tokens')).toHaveCount(0)
  await next()
  await expect(ana.getByText('Jetons restants : 2.')).toBeVisible()
  await whole(ana, 'token-ranking-phone')

  // The last round, doubled: both are in the header.
  await next()
  await place.click()
  await next()
  await expect(ana.locator('header')).toContainText(/×2\s*×1,5/)
  await whole(ana, 'token-double-phone')
})

test('[TOKEN-14] eight names, then how many others', async ({ browser }) => {
  test.setTimeout(90_000)
  const { host, code } = await openGame(browser, 'fr', 1, ['Jouer en équipes'], ['truefalse'], undefined, true, false, false, ['tokens'])
  await host.setViewportSize({ width: 1920, height: 1080 })
  const nicks = Array.from({ length: 9 }, (_, i) => `Joueur-Numero-${i + 1}`)
  const phones = await Promise.all(nicks.map((nick) => join(browser, 'fr', code, nick)))
  await button(host, w.start).click()
  for (const phone of phones) await button(phone, 'Poser un jeton bonus').click()
  await button(host, w.next).click()
  await button(host, w.next).click()
  for (const phone of phones) await button(phone, 'Vrai').click()
  const named = await host.locator('.tokens').innerText()
  expect(nicks.filter((nick) => named.includes(nick))).toHaveLength(8)
  await expect(host.locator('.tokens')).toContainText('1')
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  await whole(host, 'token-many-host')
})

test('[TOKEN-15] the setting, and the rules in English', async ({ browser }) => {
  for (const on of [false, true]) {
    const page = await browser.newPage({ locale: 'en-GB', viewport: { width: 1600, height: 760 } })
    await page.goto('/new')
    const box = page.getByLabel(words.en.tokens, { exact: true })
    await expect(box).not.toBeChecked()
    await expect(page.locator('label', { has: box })).toHaveAttribute('data-tip', /3 tokens each for the game.*by 1.5/)
    const duration = () => page.getByText(/About \d+ min/).innerText()
    const before = await duration()
    await box.setChecked(on)
    expect(await duration()).toBe(before)
    await page.getByRole('button', { name: words.en.create }).click()
    await page.waitForURL(/\/host\/[A-Z]{4}$/)
    const visitor = await browser.newPage({ locale: 'en-GB', viewport: { width: 320, height: 568 } })
    await visitor.goto(`/${page.url().slice(-4)}`)
    const rules = visitor.locator('.rules')
    await expect(rules).toContainText('A wrong answer')
    if (on) {
      await expect(rules).toContainText('3 bonus tokens for the game, one per round')
      await expect(rules).toContainText('your gains are × 1.5')
      await whole(visitor, 'token-rules-phone')
    } else await expect(rules).not.toContainText('token')
  }
})
