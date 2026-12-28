import { expect, test, type Page } from '@playwright/test'
import { openGame, realLibrary, smallLibrary, whole, withServer, words } from './helpers.ts'

test.use({ locale: 'fr-FR' })

const w = words.fr
const kinds = ['Tout le monde veut prendre sa place', 'Vrai ou faux', 'Questions pour un champion']

async function openSetup(page: Page) {
  await page.goto('/admin')
  await page.getByLabel(w.password).fill('e2e secret')
  await page.getByRole('button', { name: w.enter }).click()
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
}

/** The game cannot start, and the screen says why; once the choice is undone, it can. */
async function refused(page: Page) {
  await expect(page.getByRole('button', { name: w.create })).toBeDisabled()
  await expect(page.getByText(/Pas assez de questions/)).toBeVisible()
  await expect(page.getByText(/Environ \d+ min/)).toBeHidden()
}

test('[SETUP-01] a created game and the access survive a reload', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const start = host.getByRole('button', { name: w.start })
  await expect(start).toBeVisible()
  await host.reload()
  await expect(start).toBeVisible()
  await expect(host.getByLabel(w.password)).toBeHidden()

  await host.goto('/admin')
  await host.reload()
  await expect(host.getByRole('button', { name: w.create })).toBeEnabled()
  await expect(host.getByLabel(w.password)).toBeHidden()
  await host.locator(`a[href="/host/${code}"]`).click()
  await expect(start).toBeVisible()
})

test('[SETUP-02] the settings offered, and their first values', async ({ page }) => {
  await openSetup(page)
  await expect(page.getByLabel('Nombre de manches')).toHaveText('8')
  await expect(page.getByRole('radio', { name: 'Normale' })).toBeChecked()

  const { themes, packs } = realLibrary()
  const offered = {
    'Types de manches': kinds,
    Thèmes: themes.map(({ fr }) => fr),
    'Packs de questions': packs.map(({ title }) => title),
  }
  const boxes = Object.entries(offered).flatMap(([title, names]) =>
    names.map((name) => page.getByRole('group', { name: title }).getByLabel(name)),
  )
  boxes.push(page.getByLabel('Jouer en équipes'), page.getByLabel('Dernière manche doublée'))
  for (const box of boxes) {
    const before = await box.isChecked()
    await box.setChecked(!before)
    await box.setChecked(before)
  }

  const shown = page.getByRole('group', { name: 'Packs de questions' })
  for (const { title, licence, attribution } of packs) {
    await expect(shown.locator('label', { hasText: title })).toContainText(licence)
    if (attribution) await expect(page.getByText(attribution)).toBeVisible()
  }
  expect(packs.filter(({ attribution }) => attribution).length).toBeGreaterThanOrEqual(3)
})

test('[SETUP-07] no kind, then no theme: the game cannot start', async ({ page }) => {
  await openSetup(page)
  for (const kind of kinds) await page.getByLabel(kind).uncheck()
  await refused(page)
  for (const kind of kinds) await page.getByLabel(kind).check()
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
  const themes = page.getByRole('group', { name: 'Thèmes' })
  for (const { fr } of realLibrary().themes) await themes.getByLabel(fr).uncheck()
  await refused(page)
})

for (const [lang, locale] of [
  ['fr', 'fr-FR'],
  ['en', 'en-GB'],
] as const) {
  test(`[UI-01] the screens before the lobby, in ${lang}`, async ({ browser }) => {
    const { code } = await openGame(browser, lang, 1)
    const page = await browser.newPage({ locale })
    const screens = { home: '/', join: `/${code}`, login: '/admin' }
    for (const [name, address] of Object.entries(screens)) {
      await page.goto(address)
      await expect(page.locator('main input')).toBeVisible()
      await whole(page, `${name}-${lang}`)
    }
    await page.getByLabel(words[lang].password).fill('e2e secret')
    await page.getByRole('button', { name: words[lang].enter }).click()
    await expect(page.getByRole('button', { name: words[lang].create })).toBeEnabled()
    await whole(page, `setup-${lang}`)
  })
}

const twoPacks = withServer({ library: smallLibrary(['fr', 'en']) })
twoPacks('[SETUP-02] the language of the questions can be set', async ({ page }) => {
  await openSetup(page)
  const group = page.getByRole('group', { name: 'Langue des questions' })
  await expect(group.getByRole('radio', { name: 'Français' })).toBeChecked()
  await expect(group.getByRole('radio', { name: 'Anglais' })).toBeEnabled()
})

twoPacks('[SETUP-07] English once its only pack is switched off', async ({ page }) => {
  await openSetup(page)
  await page.getByRole('radio', { name: 'Anglais' }).check()
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
  await page.getByLabel('Pack en').uncheck()
  await refused(page)
})

const usual = withServer({})
usual('[SETUP-04] the duration follows the number of rounds', async ({ page }) => {
  await openSetup(page)
  await page.getByLabel(kinds[0]!).uncheck()
  await page.getByLabel(kinds[2]!).uncheck()
  const minutes = async () =>
    Number(/Environ (\d+) min/.exec(await page.getByText(/Environ/).innerText())![1])
  expect(Math.abs((await minutes()) - 30)).toBeLessThanOrEqual(1)
  for (let n = 8; n > 4; n--) await page.getByRole('button', { name: w.rounds }).click()
  expect(Math.abs((await minutes()) - 15)).toBeLessThanOrEqual(1)
})
