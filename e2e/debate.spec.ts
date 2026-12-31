import { expect, test, type Browser, type Page } from '@playwright/test'
import { lowContrast, whole } from './helpers.ts'

const site = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//
const drawing =
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#357"/></svg>'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const tier = (page: Page, i: number) => page.locator('.row').nth(i)
const tiles = (page: Page) => page.locator('.tile')
/** The name on the card to rank. */
const now = (page: Page) => page.getByRole('group', { name: 'Personnage à classer' }).locator('b')

interface Asked {
  pictures?: boolean
  locale?: string
}
async function debate(browser: Browser, { pictures = true, locale = 'fr-FR' }: Asked = {}) {
  const context = await browser.newContext({ locale, viewport: { width: 1920, height: 1080 } })
  await context.route(site, (route) =>
    pictures ? route.fulfill({ contentType: 'image/svg+xml', body: drawing }) : route.abort(),
  )
  const page = await context.newPage()
  await page.goto('/debate')
  await page.getByRole('dialog').getByRole('button').click()
  return page
}
async function fill(page: Page, count: number) {
  for (let i = 0; i < count; i++) await button(page, `Mettre en ${'SABCD'[i % 5]}`).click()
}

test('[DEBATE-01] from the setup to the debate: rules first, no game, no phone', async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  const asked: string[] = []
  page.on('request', (request) => asked.push(`${request.method()} ${new URL(request.url()).pathname}`))
  const sockets: string[] = []
  page.on('websocket', (socket) => sockets.push(socket.url()))
  await page.goto('/new')
  await page.getByRole('link', { name: 'Plutôt un débat' }).click()
  const rules = page.getByRole('dialog')
  await expect(rules).toContainText('Sont bannis les personnages dont la puissance est essentiellement absolue')
  await expect(rules).toContainText('personnage entier')
  await button(page, 'C’est parti').click()
  await expect(rules).toBeHidden()
  await expect(now(page)).toBeVisible()
  await expect(page.locator('nav')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('téléphone')
  expect(asked.filter((one) => one.includes('qr'))).toEqual([])
  expect(asked.filter((one) => one.startsWith('POST'))).toEqual([])
  expect(sockets).toEqual([])
  await button(page, 'Règles').click()
  await expect(rules).toBeVisible()
})

test('[DEBATE-05] rank by tapping and by dragging, set aside, undo', async ({ browser }) => {
  const page = await debate(browser)
  const first = (await now(page).textContent())!
  await fill(page, 5)
  await expect(tier(page, 0)).toContainText(first)
  await tier(page, 0).locator('.tile').click()
  await button(page, 'Mettre en D').click()
  await expect(tier(page, 4).locator('.tile')).toHaveCount(2)
  await expect(tier(page, 0).locator('.tile')).toHaveCount(0)

  await tier(page, 4).locator('.tile').last().dragTo(tier(page, 1))
  await expect(tier(page, 1)).toContainText(first)
  const second = (await now(page).textContent())!
  await page.getByRole('group', { name: 'Personnage à classer' }).dragTo(tier(page, 2))
  await expect(tier(page, 2)).toContainText(second)
  await expect(tiles(page)).toHaveCount(6)
  // The empty part of a row takes the card too.
  const third = (await now(page).textContent())!
  const row = (await tier(page, 3).boundingBox())!
  await page.mouse.click(row.x + row.width - 20, row.y + row.height / 2)
  await expect(tier(page, 3)).toContainText(third)
  await button(page, 'Annuler').click()

  await button(page, 'Annuler').click()
  await expect(now(page)).toHaveText(second)
  await button(page, 'Écarter').click()
  await expect(now(page)).not.toHaveText(second)
  await expect(tiles(page)).toHaveCount(5)
  await tier(page, 1).locator('.tile').last().click()
  await button(page, 'Écarter la carte choisie').click()
  await expect(tiles(page)).toHaveCount(4)

  // Another way to rank is another game, which can be undone too.
  const question = page.getByLabel('Question du débat')
  await button(page, 'Autre question').click()
  await expect(question).not.toHaveValue('Le plus puissant')
  await question.fill('Qui a le meilleur chapeau ?')
  await button(page, 'Duel').click()
  await expect(tiles(page)).toHaveCount(0)
  await button(page, 'Annuler').click()
  await expect(tiles(page)).toHaveCount(4)
  await expect(question).toHaveValue('Qui a le meilleur chapeau ?')

  // At the end of the pile, a card of the board can still leave.
  await button(page, 'Personnages').click()
  for (const kind of ['Films', 'Séries', 'Mangas', 'BD et comics', 'Romans', 'Jeux vidéo']) {
    await page.getByLabel(kind).uncheck()
  }
  await page.getByLabel('Ajouter les vôtres').fill('Kratos')
  await button(page, 'Appliquer').click()
  await button(page, 'Mettre en S').click()
  await expect(button(page, 'Écarter')).toHaveCount(0)
  await tiles(page).click()
  await button(page, 'Écarter la carte choisie').click()
  await expect(tiles(page)).toHaveCount(0)
})

test('[DEBATE-06] a blind top 10, then duels, found again after a reload', async ({ browser }) => {
  const page = await debate(browser)
  await button(page, 'À l’aveugle').click()
  for (let i = 1; i <= 9; i++) await button(page, `Place ${i}`).click()
  const names = () => tiles(page).locator('b').allTextContents()
  const [a, b] = await names()
  await tiles(page).nth(0).click()
  await tiles(page).nth(1).click()
  await expect(page.getByText('Échanges restants : 1')).toBeVisible()
  expect((await names()).slice(0, 2)).toEqual([b, a])
  // Dropped on a taken place, a card does not choose the one already there.
  const last = (await now(page).textContent())!
  await page.getByRole('group', { name: 'Personnage à classer' }).dragTo(tiles(page).nth(0))
  await expect(tiles(page).nth(0)).toHaveAttribute('aria-pressed', 'false')
  await expect(now(page)).toHaveText(last)
  // Only the card on show is set aside, even with another one chosen.
  await tiles(page).nth(0).click()
  await button(page, 'Écarter').click()
  await expect(now(page)).not.toHaveText(last)
  await expect(tiles(page)).toHaveCount(9)
  await button(page, 'Place 10').click()
  await expect(page.getByText('Le top 10 est complet')).toBeVisible()
  await expect(button(page, 'Écarter')).toHaveCount(0)
  await page.reload()
  await expect(tiles(page)).toHaveCount(10)
  await expect(page.getByRole('dialog')).toBeHidden()

  await button(page, 'Duel').click()
  const fighters = page.locator('.fighter')
  const champion = (await fighters.first().locator('b').textContent())!
  await fighters.first().click()
  await fighters.first().click()
  await expect(page.getByText('Victoires de suite à gauche : 2')).toBeVisible()
  await expect(fighters.first()).toContainText(champion)
  const challenger = (await fighters.last().locator('b').textContent())!
  await fighters.last().click()
  await expect(fighters.first()).toContainText(challenger)
})

test('[DEBATE-09] choose the kinds, add characters', async ({ browser }) => {
  const page = await debate(browser)
  const before = await now(page).textContent()
  await button(page, 'Personnages').click()
  await button(page, 'Appliquer').click()
  await expect(now(page)).toHaveText(before!)
  await fill(page, 3)
  const change = async () => {
    await button(page, 'Personnages').click()
    for (const kind of ['Films', 'Séries', 'Mangas', 'BD et comics', 'Romans', 'Jeux vidéo']) {
      await page.getByLabel(kind).uncheck()
    }
    await page.getByLabel('Ajouter les vôtres').fill('Kratos | God of War\n<b>Link</b>')
    await button(page, 'Appliquer').click()
    await expect(tiles(page)).toHaveCount(0)
  }
  await change()
  await button(page, 'Annuler').click()
  await expect(tiles(page)).toHaveCount(3)
  await change()
  const seen: (string | null)[] = []
  for (let i = 0; i < 2; i++) {
    seen.push(await now(page).textContent())
    await button(page, 'Mettre en S').click()
  }
  expect(seen.toSorted()).toEqual(['<b>Link</b>', 'Kratos'])
  await expect(page.getByText('Plus de personnages.')).toBeVisible()
  await page.reload()
  await expect(tiles(page)).toHaveCount(2)
})

test('[DEBATE-11] a picture and its source, or the initials when it does not load', async ({ browser }) => {
  for (const pictures of [true, false]) {
    const page = await debate(browser, { pictures })
    // Most characters have a picture, not all of them.
    const card = page.getByRole('group', { name: 'Personnage à classer' })
    const source = card.getByRole('link', { name: 'Image : Wikipédia' })
    let shown = 0
    for (let i = 0; i < 12; i++) {
      await expect(now(page)).toBeVisible()
      if (pictures && (await source.count()) > 0) {
        await expect.poll(() => card.locator('img').evaluate((one: HTMLImageElement) => one.naturalWidth)).toBe(300)
        shown++
      } else await expect(card.locator('.initials')).toBeVisible()
      await button(page, 'Écarter').click()
    }
    if (pictures) expect(shown).toBeGreaterThan(8)
    await page.context().close()
  }
})

test('[DEBATE-13] a change of characters or of language in the middle of a debate', async ({ browser }) => {
  const page = await debate(browser)
  const change = async (own: string) => {
    await button(page, 'Personnages').click()
    await page.getByLabel('Ajouter les vôtres').fill(own)
    await button(page, 'Appliquer').click()
  }
  await button(page, 'Personnages').click()
  for (const kind of ['Films', 'Séries', 'Mangas', 'BD et comics', 'Romans', 'Jeux vidéo']) {
    await page.getByLabel(kind).uncheck()
  }
  // Yoda, and Dark Vador under his English name, are in the list already.
  await page.getByLabel('Ajouter les vôtres').fill('Kratoss\nYoda\nDarth Vader')
  await button(page, 'Appliquer').click()
  await button(page, 'Duel').click()
  await expect(page.locator('.last')).toBeVisible()
  await change('Kratoss\nLink')
  const champion = (await page.locator('.fighter b').first().textContent())!
  await page.locator('.fighter').first().click()
  await expect(page.locator('.last')).toContainText('Victoires de suite')
  await change('Kratos\nZelda')
  await expect(page.locator('.fighter')).toHaveCount(2)
  await button(page, 'Annuler').click()
  await expect(page.locator('.last')).toBeVisible()
  await expect(page.locator('.current b')).toHaveText(champion)
  await button(page, 'Personnages').click()
  await expect(page.getByLabel('Ajouter les vôtres')).toHaveValue('Kratoss\nLink')
  await button(page, 'Fermer').click()

  await button(page, 'EN').click()
  const question = page.getByLabel('Question of the debate')
  await expect(question).toHaveValue('The most powerful')
  await question.fill('Le meilleur chapeau')
  await button(page, 'FR').click()
  await expect(page.getByLabel('Question du débat')).toHaveValue('Le meilleur chapeau')
})

test('[DEBATE-14] a slow site of pictures, then a page that does not come', async ({ browser }) => {
  const page = await debate(browser)
  const card = page.getByRole('group', { name: 'Personnage à classer' })
  const width = () => card.locator('img').evaluateAll((all: HTMLImageElement[]) => all.map((one) => one.naturalWidth))
  // A few characters have no picture.
  while ((await width()).length === 0) await button(page, 'Écarter').click()
  await expect.poll(width).toEqual([300])
  await page.context().route(site, () => {})
  // The next picture was asked in advance: the one after it is not there.
  for (let i = 0; i < 2 || (await width()).length === 0; i++) await button(page, 'Écarter').click()
  expect(await width()).toEqual([0])

  await page.context().route(/Debate-[^/]*\.js/, (route) => route.abort())
  await page.reload()
  await expect(page.getByText('Le serveur ne répond pas')).toBeVisible()
})

for (const [locale, modes] of [
  ['fr-FR', ['Tier list', 'À l’aveugle', 'Duel']],
  ['en-GB', ['Tier list', 'Blind', 'Duel']],
] as const) {
  test(`[DEBATE-12] nothing is cut nor hard to read, from a phone to a television, ${locale}`, async ({ browser }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      const page = await debate(browser, { locale })
      await page.emulateMedia({ colorScheme })
      for (const name of locale === 'fr-FR' ? ['Règles', 'Personnages'] : ['Rules', 'Characters']) {
        await button(page, name).click()
        await whole(page, `debate-host-${locale}-${colorScheme}-${name.replace(/\W/g, '')}`)
        expect(await page.evaluate(lowContrast)).toEqual([])
        await page.keyboard.press('Escape')
      }
      for (const mode of modes) {
        if (mode !== 'Tier list') await button(page, mode).click()
        const rank = page.locator('.rank')
        for (let i = 0; i < (mode === 'Duel' ? 0 : 9); i++) await rank.nth(i % (mode === 'Tier list' ? 5 : 10)).click()
        await whole(page, `debate-host-${locale}-${colorScheme}-${mode.replace(/\W/g, '')}`)
        expect(await page.evaluate(lowContrast)).toEqual([])
      }
      await page.context().close()
    }
  })
}
