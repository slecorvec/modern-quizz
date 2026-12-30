import { expect, type Locator, type Page } from '@playwright/test'
import type { Settings } from '../shared/types.ts'
import { kindNames, offeredNames, whole, withServer, words } from './helpers.ts'

const test = withServer({})
test.use({ locale: 'fr-FR' })

const w = words.fr

async function openSetup(page: Page, lang: 'fr' | 'en' = 'fr') {
  await page.goto('/new')
  await expect(page.getByRole('button', { name: words[lang].create })).toBeEnabled()
}

/** The chip of a theme, once its sub-themes can be seen or not. */
function themeOf(page: Page, name: string) {
  const chip = page.locator('.theme', { has: page.locator('label').first().getByText(name, { exact: true }) })
  return {
    chip,
    box: chip.locator('> label input'),
    count: async () => Number(await chip.locator('> label small').innerText()),
    more: chip.getByRole('button'),
    subs: chip.getByRole('group').getByRole('checkbox'),
    sub: (label: string) => chip.getByRole('group').getByLabel(label),
  }
}
const mixed = (box: Locator) => box.evaluate((input) => (input as HTMLInputElement).indeterminate)
const numbers = (page: Page, names: readonly string[]) =>
  Promise.all(names.map((name) => page.getByRole('button', { name: new RegExp(`^${name} `) }).innerText()))

/** The settings that the page sends when the game is created. */
async function created(page: Page): Promise<Settings> {
  const sent = page.waitForRequest((request) => request.method() === 'POST')
  await page.getByRole('button', { name: w.create }).click()
  const settings = (await sent).postDataJSON() as Settings
  await page.waitForURL(/\/host\/[A-Z]{4}$/)
  return settings
}

for (const [lang, locale, names] of [
  ['fr', 'fr-FR', ['Court', 'Moyen', 'Long']],
  ['en', 'en-GB', ['Short', 'Medium', 'Long']],
] as const) {
  test(`[SETUP-23] the number of questions of a game, before choosing its length, in ${lang}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ locale, baseURL: baseURL! })
    await openSetup(page, lang)
    for (const text of await numbers(page, names)) expect(text).toMatch(/\d+ questions$/)
    if (lang === 'en') {
      // One round of each of the eight kinds, without the four hints, that have no English question:
      // 8 + 10 + 5 + 4 + 10 + 4 + 8 + 2 = 51 in medium.
      expect(await numbers(page, names)).toEqual(['Short 26 questions', 'Medium 51 questions', 'Long 77 questions'])
    } else {
      // Nine kinds, 28, 55 and 83 questions in all, for eight rounds: one of the two without a theme is left
      // out, the flags, 4, 8 and 12 questions, or categories, 1, 2 and 3.
      for (const [i, [least, most]] of [[24, 27], [47, 53], [71, 80]].entries()) {
        const [, count] = /≈ (\d+) questions$/.exec((await numbers(page, names))[i]!)!
        expect(Number(count)).toBeGreaterThan(least!)
        expect(Number(count)).toBeLessThan(most!)
      }
    }
    const { truefalse, risk } = kindNames[lang]
    for (const name of offeredNames(lang)) {
      await page.getByLabel(name).setChecked(name === truefalse || name === risk)
    }
    await page.getByRole('button', { name: names[2] }).click()
    // Eight rounds of 8 or 10 questions, as many of each at most.
    for (let n = 8; n > 2; n--) await page.getByRole('button', { name: words[lang].rounds }).click()
    expect(await numbers(page, names)).toEqual([
      `${names[0]} 9 questions`,
      `${names[1]} 18 questions`,
      `${names[2]} 27 questions`,
    ])
    // A single round, and as many themes for each kind: one or the other is drawn.
    await page.getByRole('button', { name: words[lang].rounds }).click()
    await page.getByRole('button', { name: lang === 'fr' ? 'Aucun' : 'None', exact: true }).click()
    await themeOf(page, lang === 'fr' ? 'Géographie' : 'Geography').box.check()
    for (const text of await numbers(page, names)) expect(text).toMatch(/ ≈ \d+ questions$/)
    await page.getByRole('button', { name: lang === 'fr' ? 'Aucun' : 'None', exact: true }).click()
    for (const name of names) {
      await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toHaveText(new RegExp(`^${name}\\s*$`))
    }
  })
}

test('[THEME-07] sub-themes with a finger, on a small phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    ...{ baseURL: baseURL!, locale: 'fr-FR', hasTouch: true, isMobile: true },
    viewport: { width: 320, height: 568 },
  })
  const page = await context.newPage()
  await openSetup(page)
  const { chip, box, count, more, subs, sub } = themeOf(page, 'Films et séries')
  await expect(subs).toHaveCount(0)
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(more).toHaveAccessibleDescription('Films et séries')
  const everything = await count()
  await more.tap()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  const labels = chip.getByRole('group').locator('label')
  for (const target of [more, ...(await labels.all())]) {
    const { x, width, height } = (await target.boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(48)
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x + width).toBeLessThanOrEqual(320)
  }
  await expect(sub('Le reste')).toBeChecked()

  const total = await subs.count()
  await sub('Séries').tap()
  await expect(sub('Séries')).not.toBeChecked()
  await expect(more).toHaveText(`${total - 1}/${total}`)
  expect(await mixed(box)).toBe(true)
  await expect(box).not.toBeChecked()
  const series = Number(await labels.filter({ hasText: 'Séries' }).locator('small').innerText())
  expect(series).toBeGreaterThanOrEqual(20)
  expect(await count()).toBe(everything - series)
  await whole(page, 'subthemes-fr')

  // Two taps to keep only one: the theme off, then the sub-theme.
  await box.tap()
  await box.tap()
  await expect(box).not.toBeChecked()
  await sub('Séries').tap()
  await expect(more).toHaveText(`1/${total}`)
  expect(await count()).toBe(series)
  await more.tap()
  await expect(subs).toHaveCount(0)
  const { without, themes } = await created(page)
  expect(themes).toContain('screen')
  expect(without).toHaveLength(total - 1)
  expect(without).toContain('screen/rest')
  expect(without).not.toContain('screen/series')
  expect(without!.every((name) => name.startsWith('screen/'))).toBe(true)
})

test('[THEME-07] sub-themes with the keyboard alone', async ({ page }) => {
  await openSetup(page)
  const { box, more, sub } = themeOf(page, 'Films et séries')
  await box.focus()
  await page.keyboard.press('Tab')
  await expect(more).toBeFocused()
  await page.keyboard.press('Enter')
  const target = sub('Séries')
  await expect(target).toBeVisible()
  for (let i = 0; i < 30 && !(await target.evaluate((one) => one === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await page.keyboard.press('Space')
  await expect(target).not.toBeChecked()
  expect((await created(page)).without).toEqual(['screen/series'])
})

test('[THEME-08] the theme, its sub-themes and the buttons agree', async ({ page }) => {
  await openSetup(page)
  const { box, more, subs, sub } = themeOf(page, 'Films et séries')
  await more.click()
  const total = await subs.count()
  const on = () => subs.evaluateAll((all) => all.filter((one) => (one as HTMLInputElement).checked).length)

  await sub('Séries').uncheck()
  expect(await on()).toBe(total - 1)
  await box.click()
  await expect(box).toBeChecked()
  expect([await mixed(box), await on()]).toEqual([false, total])
  await box.click()
  await expect(box).not.toBeChecked()
  expect([await mixed(box), await on()]).toEqual([false, 0])

  await sub('Séries').check()
  expect([await mixed(box), await on()]).toEqual([true, 1])
  await sub('Séries').uncheck()
  await expect(box).not.toBeChecked()
  expect([await mixed(box), await on()]).toEqual([false, 0])

  await page.getByRole('button', { name: 'Tous', exact: true }).click()
  expect(await on()).toBe(total)
  await sub('Séries').uncheck()
  await page.getByRole('button', { name: 'Tous', exact: true }).click()
  await expect(box).toBeChecked()
  expect(await on()).toBe(total)

  await sub('Séries').uncheck()
  await page.getByRole('radio', { name: 'Anglais' }).check()
  await expect(box).toBeChecked()
  expect((await created(page)).without).toEqual([])
})
