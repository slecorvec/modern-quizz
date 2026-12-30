import { expect, type Page } from '@playwright/test'
import { join, openGame, smallLibrary, stillPhases, whole, withServer, words, type Lang } from './helpers.ts'
import type { Kind } from '../shared/types.ts'

const test = withServer({
  library: smallLibrary(['fr', 'en']),
  rules: { phases: stillPhases, kinds: { risk: { questions: 2, limit: 600 }, hints: { questions: 1 } } },
})
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
const small = { width: 320, height: 568 }

test('[POT-12] a pot round of choose your risk, in French', async ({ browser }) => {
  test.setTimeout(90_000)
  const { host, code } = await openGame(browser, 'fr', 1, [], ['risk'], undefined, true, false, false, ['pot'])
  await host.emulateMedia({ reducedMotion: 'reduce' })
  await host.setViewportSize({ width: 1920, height: 1080 })
  const phones: Page[] = []
  for (const nick of ['Anastasia-Louise', 'Bob', 'Cleo']) {
    const phone = await join(browser, 'fr', code, nick)
    await phone.setViewportSize(small)
    phones.push(phone)
  }
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  const next = () => button(host, words.fr.next).click()
  await button(host, words.fr.start).click()
  const title = 'Cagnotte : 300 points à partager'
  for (const page of [host, ...phones]) await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expect(ana.getByText('150 au plus chacun')).toBeVisible()
  await whole(host, 'pot-intro-host')
  await whole(ana, 'pot-intro-phone')
  await next()
  await next()
  await expect(host.locator('header')).toContainText('Cagnotte')
  await expect(host.locator('.items li')).toHaveCount(4)
  await expect(ana.getByText(title)).toBeVisible()
  const boxes = await ana.locator('.choice').evaluateAll((all) =>
    all.map((one) => {
      const { top, bottom, height } = one.getBoundingClientRect()
      return top >= 0 && bottom <= innerHeight && height >= 48
    }),
  )
  expect(boxes).toEqual([true, true, true, true])
  await whole(host, 'pot-question-host')
  await whole(ana, 'pot-question-phone')
  await button(ana, 'Danube').click()
  await button(bob, 'Danube').click()
  await button(cleo, 'Rhin').click()
  for (const page of [host, ...phones]) {
    await expect(page.getByText('2 bonnes réponses : 150 points chacun')).toBeVisible()
  }
  await expect(ana.locator('.verdict')).toContainText('+150')
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  await whole(host, 'pot-reveal-host')
  await whole(ana, 'pot-reveal-phone')
  await next()
  await next()
  for (const phone of phones) await button(phone, 'Rhin').click()
  await expect(host.getByText('Personne ne touche la cagnotte')).toBeVisible()
  await next()
  await expect(ana.locator('main li', { hasText: 'Cagnotte' })).toHaveCount(1)
})

test('[POT-13] four hints in English, the setting and the rules', async ({ browser }) => {
  test.setTimeout(90_000)
  const open = (lang: Lang, kinds: Kind[], on: boolean) =>
    openGame(browser, lang, 1, [], kinds, undefined, true, false, false, on ? ['pot'] : [])
  const { host, code } = await open('en', ['hints'], true)
  const phones: Page[] = []
  for (const nick of ['Ana', 'Bob', 'Cleo']) phones.push(await join(browser, 'en', code, nick))
  const next = () => button(host, words.en.next).click()
  await button(host, words.en.start).click()
  await expect(host.getByRole('heading', { name: 'Pot: 300 points to share' })).toBeVisible()
  await next()
  await next()
  await expect(phones[0]!.getByRole('button', { name: 'Send' })).toHaveText('Send')
  await phones[0]!.getByRole('textbox').fill('Napoléon')
  await button(phones[0]!, 'Send').click()
  for (const phone of phones.slice(1)) await button(phone, words.en.pass).click()
  await expect(host.getByText('1 right answer: 150 points')).toBeVisible()

  for (const on of [true, false]) {
    const page = await browser.newPage({ locale: 'en-GB', viewport: { width: 1600, height: 760 } })
    await page.goto('/new')
    const box = page.getByLabel(words.en.pot, { exact: true })
    await expect(box).toBeChecked()
    await expect(page.locator('label', { has: box })).toHaveAttribute('data-tip', /300 points are shared.*at least three/)
    const duration = () => page.getByText(/About \d+ min/).innerText()
    const before = await duration()
    await box.setChecked(on)
    expect(await duration()).toBe(before)
    await page.getByRole('button', { name: words.en.create }).click()
    await page.waitForURL(/\/host\/[A-Z]{4}$/)
    const visitor = await browser.newPage({ locale: 'en-GB', viewport: small })
    await visitor.goto(`/${page.url().slice(-4)}`)
    const rules = visitor.locator('.rules')
    await expect(rules).toContainText('A wrong answer')
    if (on) await expect(rules).toContainText('One pot round: at each question, those who are right share 300 points')
    else await expect(rules).not.toContainText('pot')
  }
})
