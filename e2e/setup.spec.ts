import { expect, test, type Locator, type Page } from '@playwright/test'
import { join, kindNames, openGame, realLibrary, smallLibrary, whole, withServer, words } from './helpers.ts'

test.use({ locale: 'fr-FR' })

const w = words.fr
const kinds = Object.values(kindNames.fr)

async function openSetup(page: Page) {
  await page.goto('/new')
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
}

/** The game cannot start, and the screen says why; once the choice is undone, it can. */
async function refused(page: Page) {
  await expect(page.getByRole('button', { name: w.create })).toBeDisabled()
  await expect(page.getByText(/Pas assez de questions/)).toBeVisible()
  await expect(page.getByText(/Environ \d+ min/)).toBeHidden()
}

test('[SETUP-09] a newcomer has two choices only', async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await page.goto('/')
  await expect(page.getByRole('link')).toHaveText([w.newGame])
  await expect(page.getByRole('textbox')).toHaveCount(1)
  await expect(page.getByLabel('Code de la partie')).toBeVisible()
  // The third button changes the language of the page.
  await expect(page.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
  await expect(page.locator('main form button, main > a')).toHaveCount(2)
})

test('[SETUP-01] the browser that created a game stays its admin', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const start = host.getByRole('button', { name: w.start })
  await expect(start).toBeVisible()
  await host.reload()
  await expect(start).toBeVisible()

  const context = host.context()
  await host.close()
  const back = await context.newPage()
  await back.goto('/')
  await expect(back.locator('input[type=password]')).toHaveCount(0)
  await back.getByRole('link', { name: `Revenir à ma partie ${code}` }).click()
  await join(browser, 'fr', code, 'Ana')
  await back.getByRole('button', { name: w.start }).click()
  await expect(back.getByRole('button', { name: w.pause })).toBeVisible()

  // Once the game is over, there is nothing left to go back to.
  await back.getByRole('button', { name: 'Arrêter' }).click()
  await back.getByRole('button', { name: 'Oui' }).click()
  await back.getByRole('button', { name: 'Fermer la partie' }).click()
  await back.getByRole('button', { name: 'Oui' }).click()
  await back.getByRole('link', { name: 'Nouvelle partie' }).click()
  await expect(back.getByRole('button', { name: w.create })).toBeEnabled()
  await back.goto('/')
  await expect(back.getByRole('link')).toHaveText([w.newGame])
})

test('[SETUP-02] the settings offered, and their first values', async ({ page }) => {
  await openSetup(page)
  const [teams, actions, double] = [
    'Jouer en équipes',
    'Actions entre joueurs',
    'Dernière manche doublée',
  ].map((name) => page.getByLabel(name)) as [Locator, Locator, Locator]
  await expect(page.getByLabel('Nombre de manches')).toHaveText('8')
  await expect(page.getByRole('radio', { name: 'Normale' })).toBeChecked()
  await expect(teams).toBeChecked()
  await expect(actions).toBeChecked()
  await expect(double).toBeChecked()

  const { themes, packs } = realLibrary()
  const offered = {
    'Types de manches': kinds,
    Thèmes: themes.map(({ fr }) => fr),
    'Packs de questions': packs.map(({ title }) => title),
  }
  for (const kind of kinds) {
    await expect(page.getByLabel(kind)).toBeChecked({ checked: kind !== kindNames.fr.ladder })
  }
  const boxes = Object.entries(offered).flatMap(([title, names]) =>
    names.map((name) => page.getByRole('group', { name: title }).getByLabel(name)),
  )
  boxes.push(teams, actions, double)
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

for (const [locale, create] of [
  ['fr-FR', words.fr.create],
  ['en-GB', words.en.create],
] as const) {
  test(`[SETUP-14] the whole setup at once on a laptop, in ${locale}`, async ({ browser }) => {
    const page = await browser.newPage({ locale, viewport: { width: 1600, height: 760 } })
    await page.goto('/new')
    await expect(page.getByRole('button', { name: create })).toBeInViewport({ ratio: 1 })
    await expect(page.locator('footer')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(760)
  })
}

const months =
  'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ')
test('[SETUP-15] the duration at the top, the sources at the bottom', async ({ page }) => {
  await openSetup(page)
  const sourced = realLibrary().packs.filter(({ attribution }) => attribution)
  const footer = page.locator('footer p')
  await expect(footer).toHaveCount(sourced.length)
  for (const { attribution, extracted } of sourced) {
    const [year, month, day] = extracted!.split('-').map(Number)
    const line = footer.filter({ hasText: attribution! })
    await expect(line).toContainText(`Questions extraites le ${day} ${months[month! - 1]} ${year}.`)
  }
  for (const width of [1600, 390]) {
    await page.setViewportSize({ width, height: 800 })
    const line = page.locator('.line', { has: page.getByLabel('Nombre de manches') })
    await expect(line).toContainText(/Environ \d+ min/)
    const top = async (target: Locator) => (await target.boundingBox())!
    const first = page.locator('section fieldset').first()
    expect((await top(line)).y).toBeLessThan((await top(first)).y)
    const { y, height } = await top(page.locator('section'))
    expect((await top(page.locator('footer'))).y).toBeGreaterThanOrEqual(y + height)
  }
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

for (const refusal of ['any access', 'writing'] as const) {
  test(`[SETUP-11] a browser that refuses to keep data: ${refusal}`, async ({ page }) => {
    await page.addInitScript((refusal) => {
      const refuse = () => {
        throw new DOMException('Refused by the test', 'SecurityError')
      }
      if (refusal === 'writing') Storage.prototype.setItem = refuse
      else Object.defineProperty(window, 'localStorage', { get: refuse })
    }, refusal)
    const sent: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST') sent.push(request.url())
    })
    await openSetup(page)
    await page.getByRole('button', { name: w.create }).click()
    await expect(page.getByRole('alert')).toContainText('Ce navigateur refuse de garder des données')
    await expect(page).toHaveURL(/\/new$/)
    expect(sent).toEqual([])
  })
}

for (const [lang, locale] of [
  ['fr', 'fr-FR'],
  ['en', 'en-GB'],
] as const) {
  test(`[UI-01] the screens before the lobby, in ${lang}`, async ({ browser }) => {
    const { code } = await openGame(browser, lang, 1)
    const page = await browser.newPage({ locale })
    const screens = { home: '/', join: `/${code}` }
    for (const [name, address] of Object.entries(screens)) {
      await page.goto(address)
      await expect(page.locator('main input')).toBeVisible()
      await whole(page, `${name}-${lang}`)
    }
    await page.goto('/new')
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

test('[SETUP-13] sudoku alone, without a theme or a pack', async ({ page, browser }) => {
  await openSetup(page)
  const { sudoku } = kindNames.fr
  for (const kind of kinds) if (kind !== sudoku) await page.getByLabel(kind).uncheck()
  await expect(page.locator('label', { hasText: sudoku })).toContainText('sans thème')
  await page.getByRole('button', { name: 'Aucun', exact: true }).click()
  const packs = page.getByRole('group', { name: 'Packs' }).getByRole('checkbox')
  await expect(packs).not.toHaveCount(0)
  for (const pack of await packs.all()) await pack.uncheck()
  await expect(page.getByText(/Environ \d+ min/)).toBeVisible()
  await page.getByRole('button', { name: w.create }).click()
  await page.waitForURL(/\/host\/[A-Z]{4}$/)
  await join(browser, 'fr', page.url().slice(-4), 'Ana')
  await page.getByRole('button', { name: w.start }).click()
  await expect(page.locator('.big h1')).toHaveText(sudoku)
})

const usual = withServer({})
usual('[SETUP-04] the duration follows the number of rounds', async ({ page }) => {
  await openSetup(page)
  for (const kind of kinds) if (kind !== kindNames.fr.truefalse) await page.getByLabel(kind).uncheck()
  const minutes = async () =>
    Number(/Environ (\d+) min/.exec(await page.getByText(/Environ/).innerText())![1])
  expect(Math.abs((await minutes()) - 30)).toBeLessThanOrEqual(1)
  for (let n = 8; n > 4; n--) await page.getByRole('button', { name: w.rounds }).click()
  expect(Math.abs((await minutes()) - 15)).toBeLessThanOrEqual(1)
})
