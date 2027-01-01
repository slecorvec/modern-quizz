import { expect, test, type Browser, type Page } from '@playwright/test'
import { lowContrast, servedAgain, whole } from './helpers.ts'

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
  /** Of a server of the test. */
  baseURL?: string
}
async function open(browser: Browser, { pictures = true, locale = 'fr-FR', baseURL }: Asked = {}) {
  const context = await browser.newContext({ locale, ...(baseURL && { baseURL }), viewport: { width: 1920, height: 1080 } })
  await context.route(site, (route) =>
    pictures ? route.fulfill({ contentType: 'image/svg+xml', body: drawing }) : route.abort(),
  )
  const page = await context.newPage()
  await page.goto('/tier-list')
  await expect(page.locator('.votes .code')).toBeVisible()
  return page
}
/** A card of the board, by its place. */
const names = (page: Page) => tiles(page).locator('b').allTextContents()
const characters = (page: Page) => page.getByRole('button', { name: /^(?:Personnages|Characters) \(\d+\)$/ })
const kinds = ['Films', 'Séries', 'Mangas', 'BD et comics', 'Romans', 'Jeux vidéo']
const kind = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })
const address = async (page: Page) => `/${(await page.locator('.votes .code').textContent())!.slice(-5)}`
/** A phone that votes. */
async function voter(browser: Browser, page: Page, { locale = 'fr-FR', baseURL }: Asked = {}) {
  const context = await browser.newContext({ locale, ...(baseURL && { baseURL }), viewport: { width: 390, height: 844 } })
  await context.route(site, (route) => route.fulfill({ contentType: 'image/svg+xml', body: drawing }))
  const phone = await context.newPage()
  await phone.goto(await address(page))
  return phone
}
const votes = (page: Page) => page.locator('.votes')
async function fill(page: Page, count: number) {
  for (let i = 0; i < count; i++) await button(page, `Mettre en ${'SABCD'[i % 5]}`).click()
}

test('[DEBATE-01] from the home page to a character to rank, without a popup', async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  const asked: string[] = []
  page.on('request', (request) => asked.push(`${request.method()} ${new URL(request.url()).pathname}`))
  await page.goto('/')
  await page.getByRole('link', { name: 'Tier list' }).click()
  await expect(page).toHaveURL(/\/tier-list$/)
  await expect(now(page)).toBeVisible()
  await expect(votes(page).getByRole('img')).toBeVisible()
  const rules = page.getByRole('dialog')
  await expect(rules).toBeHidden()
  await button(page, 'Règles').click()
  await expect(rules.getByRole('listitem')).toHaveCount(2)
  await expect(rules).toContainText('Sont bannis les personnages dont la puissance est essentiellement absolue')
  await expect(rules).toContainText('personnage entier')
  await button(page, 'Fermer').click()
  await expect(rules).toBeHidden()
  expect(asked.filter((one) => one.startsWith('POST'))).toEqual([])

  await page.goto('/debate')
  await expect(page).toHaveURL(/\/tier-list$/)
  await expect(now(page)).toBeVisible()
  await page.goto('/new')
  await expect(page.getByRole('button', { name: 'Créer la partie' })).toBeVisible()
  await expect(page.getByText(/débat|tier list/i)).toHaveCount(0)
})

test('[DEBATE-05] rank by tapping and by dragging, set aside, undo', async ({ browser }) => {
  const page = await open(browser)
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
  const question = page.getByLabel('Question', { exact: true })
  await button(page, 'Autre question').click()
  await expect(question).not.toHaveValue('Le plus puissant')
  await question.fill('Qui a le meilleur chapeau ?')
  await button(page, 'Duel').click()
  await expect(tiles(page)).toHaveCount(0)
  await button(page, 'Annuler').click()
  await expect(tiles(page)).toHaveCount(4)
  await expect(question).toHaveValue('Qui a le meilleur chapeau ?')

  // At the end of the pile, a card of the board can still leave.
  await characters(page).click()
  for (const name of kinds) {
    await kind(page, name).uncheck()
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
  const page = await open(browser)
  await button(page, 'À l’aveugle').click()
  for (let i = 1; i <= 9; i++) await button(page, `Place ${i}`).click()
  const [a, b] = await names(page)
  await tiles(page).nth(0).click()
  await tiles(page).nth(1).click()
  await expect(page.getByText('Échanges restants : 1')).toBeVisible()
  expect((await names(page)).slice(0, 2)).toEqual([b, a])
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
  await page.getByLabel('Combattants').selectOption('4')
  const fighters = page.locator('.fighter')
  const name = (i: number) => fighters.nth(i).locator('b').textContent()
  const first = (await name(0))!
  await fighters.first().click()
  await expect(fighters.first()).not.toContainText(first)
  const second = (await name(1))!
  await fighters.last().click()
  await expect(fighters.first()).toContainText(first)
  await expect(fighters.last()).toContainText(second)
  await page.reload()
  await expect(fighters.first()).toContainText(first)
  const bracket = page.getByRole('region', { name: 'Tableau du tournoi' })
  await expect(bracket.locator('.now')).toHaveText([first, second])
  await expect(bracket.locator('.won')).toHaveText([first, second])
  await fighters.last().click()
  await expect(page.getByText('Le champion !')).toBeVisible()
  await expect(bracket.locator('.champion')).toContainText(second)
  await expect(fighters).toHaveCount(0)
})

test('[DEBATE-08] what the browser had kept when the page was the debate', async ({ browser }) => {
  const page = await open(browser)
  await page.evaluate(() => {
    const table = {
      ...{ mode: 'tiers', pile: ['Yoda', 'Gollum'], tiers: [['Dobby'], [], ['Sauron', 'Grogu'], [], []] },
      ...{ places: Array(10).fill(null), swaps: 2, champion: null, wins: 0 },
    }
    localStorage.removeItem('quiz.tierList')
    localStorage.setItem('quiz.debate', JSON.stringify({ table, question: 'Le chapeau', off: ['film'], own: 'Kratos' }))
  })
  await page.reload()
  await expect.poll(() => names(page)).toEqual(['Dobby', 'Sauron', 'Grogu'])
  await expect(now(page)).toHaveText('Yoda')
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Le chapeau')
  await characters(page).click()
  await expect(kind(page, 'Films')).not.toBeChecked()
  await expect(kind(page, 'Séries')).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('quiz.debate'))).toBeNull()
})

test('[DEBATE-09] choose the kinds, add characters', async ({ browser }) => {
  const page = await open(browser)
  const before = await now(page).textContent()
  await characters(page).click()
  await button(page, 'Appliquer').click()
  await expect(now(page)).toHaveText(before!)
  await fill(page, 3)
  const change = async () => {
    await characters(page).click()
    for (const name of kinds) {
      await kind(page, name).uncheck()
    }
    await page.getByLabel('Ajouter les vôtres').fill('Kratos | God of War\n<b>Link</b>')
    await button(page, 'Appliquer').click()
    await expect(tiles(page)).toHaveCount(0)
    await expect(button(page, 'Personnages (2)')).toBeVisible()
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
    const page = await open(browser, { pictures })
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

test('[DEBATE-13] a change of characters or of language in the middle of a tier list', async ({ browser }) => {
  const page = await open(browser)
  const change = async (own: string) => {
    await characters(page).click()
    await page.getByLabel('Ajouter les vôtres').fill(own)
    await button(page, 'Appliquer').click()
  }
  await characters(page).click()
  for (const name of kinds) {
    await kind(page, name).uncheck()
  }
  // Yoda, and Dark Vador under his English name, are in the list already.
  await page.getByLabel('Ajouter les vôtres').fill('Kratoss\nYoda\nDarth Vader')
  await button(page, 'Appliquer').click()
  await button(page, 'Duel').click()
  // Alone, one is the champion.
  await expect(page.locator('.current b')).toHaveText('Kratoss')
  await change('Kratoss\nLink')
  const champion = (await page.locator('.fighter b').first().textContent())!
  await page.locator('.fighter').first().click()
  await expect(page.locator('.current b')).toHaveText(champion)
  await change('Kratos\nZelda')
  await expect(page.locator('.fighter')).toHaveCount(2)
  await button(page, 'Annuler').click()
  await expect(page.locator('.current b')).toHaveText(champion)
  await characters(page).click()
  await expect(page.getByLabel('Ajouter les vôtres')).toHaveValue('Kratoss\nLink')
  await button(page, 'Fermer').click()

  await button(page, 'EN').click()
  const question = page.getByLabel('Question', { exact: true })
  await expect(question).toHaveValue('The most powerful')
  await question.fill('Le meilleur chapeau')
  await button(page, 'FR').click()
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Le meilleur chapeau')
})

test('[DEBATE-14] a slow site of pictures, then a page that does not come', async ({ browser }) => {
  const page = await open(browser)
  const card = page.getByRole('group', { name: 'Personnage à classer' })
  const width = () => card.locator('img').evaluateAll((all: HTMLImageElement[]) => all.map((one) => one.naturalWidth))
  // A few characters have no picture.
  while ((await width()).length === 0) await button(page, 'Écarter').click()
  await expect.poll(width).toEqual([300])
  await page.context().route(site, () => {})
  // The next picture was asked in advance: the one after it is not there.
  for (let i = 0; i < 2 || (await width()).length === 0; i++) await button(page, 'Écarter').click()
  expect(await width()).toEqual([0])

  await page.context().route(/TierList-[^/]*\.js/, (route) => route.abort())
  await page.reload()
  await expect(page.getByText('Le serveur ne répond pas')).toBeVisible()
})

test('[TIER-05] the order inside a tier, by dragging and with the buttons', async ({ browser }) => {
  const page = await open(browser)
  for (let i = 0; i < 3; i++) await button(page, 'Mettre en S').click()
  const [a, b, c] = (await names(page)) as [string, string, string]
  await tiles(page).nth(2).dragTo(tiles(page).nth(0), { targetPosition: { x: 8, y: 40 } })
  await expect.poll(() => names(page)).toEqual([c, a, b])
  await tiles(page).nth(0).click()
  await button(page, 'Reculer dans le rang').click()
  await expect.poll(() => names(page)).toEqual([a, c, b])
  // Still chosen: one tap per step.
  await button(page, 'Reculer dans le rang').click()
  await expect.poll(() => names(page)).toEqual([a, b, c])
  await button(page, 'Avancer dans le rang').click()
  await expect.poll(() => names(page)).toEqual([a, c, b])
  await tiles(page).nth(1).click()

  // The right half of the last card, then the empty end of the row: both are its end.
  const box = (await tiles(page).nth(2).boundingBox())!
  await tiles(page).nth(0).dragTo(tiles(page).nth(2), { targetPosition: { x: box.width - 8, y: 40 } })
  await expect.poll(() => names(page)).toEqual([c, b, a])
  await tiles(page).nth(0).dragTo(tier(page, 0))
  await expect.poll(() => names(page)).toEqual([b, a, c])
  await tiles(page).nth(0).click()
  await button(page, 'Mettre en S').click()
  await expect(tiles(page).nth(0)).toHaveAttribute('aria-pressed', 'false')
  expect(await names(page)).toEqual([b, a, c])
  await tiles(page).nth(2).dragTo(tiles(page).nth(1), { targetPosition: { x: 8, y: 40 } })
  await expect.poll(() => names(page)).toEqual([b, c, a])
  await page.reload()
  await expect.poll(() => names(page)).toEqual([b, c, a])
})

test('[TIER-06] how many characters to sort', async ({ browser }) => {
  const page = await open(browser)
  await expect(page.getByText('Encore 20 à classer')).toBeVisible()
  await fill(page, 3)
  const before = await names(page)
  await page.locator('header select').selectOption('10')
  await expect(page.getByText('Encore 7 à classer')).toBeVisible()
  expect(await names(page)).toEqual(before)
  await page.locator('header select').selectOption({ label: 'Tous (175)' })
  await expect(page.getByText('Encore 172 à classer')).toBeVisible()
  expect(await names(page)).toEqual(before)

  await button(page, 'Duel').click()
  const slots = page.getByRole('region', { name: 'Tableau du tournoi' }).locator('.slot .name')
  await expect(slots).toHaveCount(16)
  const sixteen = await slots.allTextContents()
  await page.getByLabel('Combattants').selectOption('32')
  await expect(slots).toHaveCount(32)
  await button(page, 'Annuler').click()
  await expect(slots).toHaveText(sixteen)
  await expect(page.getByLabel('Combattants')).toHaveValue('16')
  await button(page, 'À l’aveugle').click()
  await expect(page.locator('header select')).toHaveCount(0)
})

test('[TIER-07] characters by genre', async ({ browser }) => {
  const page = await open(browser)
  await expect(button(page, 'Personnages (175)')).toBeVisible()
  await characters(page).click()
  const dialog = page.getByRole('dialog')
  const films = kind(page, 'Films')
  await expect(films).toBeChecked()
  await button(page, 'Genres : Films').click()
  const genres = dialog.getByRole('group', { name: 'Genres : Films' })
  const genre = genres.getByRole('checkbox', { name: 'Comédie' })
  const some = Number(await genres.locator('label', { hasText: 'Comédie' }).locator('small').textContent())
  const all = Number((await button(page, 'Genres : Films').textContent())!.split('/')[1])
  await genre.uncheck()
  await expect(films).toBeChecked({ indeterminate: true })
  await expect(button(page, 'Genres : Films')).toContainText(`${all - some}/${all}`)
  await expect(dialog.getByRole('heading')).toHaveText(`Personnages (${175 - some})`)
  // A half ticked kind is completed first, then emptied.
  await films.click()
  await expect(genre).toBeChecked()
  for (const name of kinds) await kind(page, name).uncheck()
  await expect(dialog.getByRole('heading')).toHaveText('Personnages (0)')
  await genre.check()
  await expect(films).toBeChecked({ indeterminate: true })
  await button(page, 'Appliquer').click()
  await expect(button(page, `Personnages (${some})`)).toBeVisible()
  await expect(page.getByText(`Encore ${some} à classer`)).toBeVisible()
  const known = (await import('../web/src/lib/characters.json', { with: { type: 'json' } })).default
  for (let i = 0; i < some; i++) {
    const name = await now(page).textContent()
    expect(known.find((card) => card.name === name)).toMatchObject({ kind: 'film', genre: 'comedy' })
    await button(page, 'Mettre en S').click()
  }
  await expect(page.getByText('Plus de personnages.')).toBeVisible()
})

test('[TIER-08] a bracket of 32 without scrolling, and as a list on a phone', async ({ browser }) => {
  const page = await open(browser)
  await button(page, 'Duel').click()
  await page.getByLabel('Combattants').selectOption('32')
  const bracket = page.getByRole('region', { name: 'Tableau du tournoi' })
  const height = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  const small = () =>
    bracket.locator('.name').evaluateAll((all) => Math.min(...all.map((one) => parseFloat(getComputedStyle(one).fontSize))))
  for (let i = 0; i < 32; i++) {
    if ([0, 20, 31].includes(i)) {
      expect(await height(), `after ${i} fights`).toBeLessThanOrEqual(0)
      await expect(votes(page).getByRole('img')).toBeInViewport({ ratio: 1 })
      await expect(bracket).toBeInViewport({ ratio: 1 })
      if (i < 31) await expect(page.locator('.fighter').last()).toBeInViewport({ ratio: 1 })
    }
    if (i < 31) await page.locator('.fighter').first().click()
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(bracket.locator('.bracket')).toBeVisible()
  expect(await small()).toBeGreaterThanOrEqual(11)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(bracket.locator('.bracket')).toHaveCount(0)
  await expect(bracket.getByRole('listitem')).toHaveCount(31)
})

test('[TIER-09] two phones vote, one changes its mind', async ({ browser }) => {
  const page = await open(browser)
  await expect(votes(page)).toContainText('Personne n’est connecté')
  const ana = await voter(browser, page)
  const bob = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  const elsewhere: string[] = []
  for (const phone of [ana, bob]) {
    phone.on('request', (request) => {
      if (new URL(request.url()).host !== new URL(page.url()).host) elsewhere.push(request.url())
    })
  }
  await ana.reload()
  await bob.goto('/')
  await bob.getByLabel('Code de la partie').fill((await address(page)).slice(1).toLowerCase())
  await button(bob, 'Rejoindre').click()
  const name = (await now(page).textContent())!
  const work = (await page.locator('.current .soft').first().textContent())!
  for (const phone of [ana, bob]) {
    await expect(phone.getByRole('group', { name })).toContainText(work)
    await expect(phone.locator('img, .initials')).toHaveCount(0)
  }
  await expect(votes(page)).toContainText('Votes : 0 sur 2')
  const text: string[] = []
  await page.exposeFunction('seen', (one: string) => text.push(one))
  await page.evaluate(() => {
    const box = document.querySelector('.votes')!
    new MutationObserver(() => (globalThis as unknown as { seen: (one: string) => void }).seen(box.textContent)).observe(
      box,
      { childList: true, subtree: true, characterData: true },
    )
  })
  await button(ana, 'S').click()
  await expect(button(ana, 'S')).toHaveAttribute('aria-pressed', 'true')
  await expect(votes(page)).toContainText('Votes : 1 sur 2')
  await button(bob, 'B').click()
  await button(ana, 'B').click()
  await expect(votes(page)).toContainText('Tout le monde a voté')
  await expect(tiles(page)).toHaveCount(0)
  await expect(tier(page, 2)).toContainText(name)
  const next = (await now(page).textContent())!
  expect(next).not.toBe(name)
  for (const phone of [ana, bob]) {
    await expect(phone.getByRole('group', { name: next })).toBeVisible()
    await expect(phone.locator('main > div [aria-pressed=true]')).toHaveCount(0)
  }
  await expect(votes(page)).toContainText(`${name} : B (B 2)`)
  await expect(votes(page)).toContainText('Votes : 0 sur 2')
  // Nobody knows the votes before the end, not even that there were some for S.
  expect(text.length).toBeGreaterThan(0)
  expect(text.filter((one) => /[SABCD] \d/.test(one) && !one.includes(`${name} : B`))).toEqual([])
  await button(page, 'Duel').click()
  for (const phone of [ana, bob]) await expect(phone.locator('.two button')).toHaveCount(2)
  await expect(ana.locator('img, .initials')).toHaveCount(0)
  expect(elsewhere).toEqual([])
})

test('[TIER-10] votes in a duel, then for a place', async ({ browser }) => {
  const page = await open(browser)
  const phones = [await voter(browser, page), await voter(browser, page), await voter(browser, page)]
  await button(page, 'Duel').click()
  await page.getByLabel('Combattants').selectOption('4')
  const [other, fighter] = (await page.locator('.fighter b').allTextContents()) as [string, string]
  for (const [i, phone] of phones.entries()) {
    await phone.locator('.two button', { hasText: i === 0 ? other : fighter }).click()
  }
  const bracket = page.getByRole('region', { name: 'Tableau du tournoi' })
  await expect(bracket.locator('.share')).toHaveText(['33%', '67%'])
  await expect(bracket.locator('.won')).toContainText(fighter)
  await expect(bracket.getByText(fighter, { exact: true })).toHaveCount(2)

  // The host does not wait for the third one: the two votes given stay beside the fight.
  const [left] = (await page.locator('.fighter b').allTextContents()) as [string, string]
  for (const phone of phones.slice(1)) await phone.locator('.two button', { hasText: left }).click()
  await expect(votes(page)).toContainText('Votes : 2 sur 3')
  await page.locator('.fighter').nth(1).click()
  await expect(bracket.locator('.share')).toHaveText(['33%', '67%', '100%', '0%'])
  await expect(page.locator('.fighter').nth(1)).not.toContainText(left)
  await page.locator('.fighter').nth(0).click()
  await expect(page.getByText('Le champion !')).toBeVisible()
  await expect(bracket.locator('.share')).toHaveCount(4)

  await button(page, 'À l’aveugle').click()
  await button(page, 'Place 4').click()
  const name = (await now(page).textContent())!
  const [phone] = phones as [Page]
  await expect(phone.getByRole('group', { name })).toBeVisible()
  await expect(phone.locator('.blind button')).toHaveCount(10)
  await expect(phone.locator('.blind button:disabled')).toHaveText(['4'])
  for (const one of phones) await button(one, '9').click()
  await expect(tiles(page)).toHaveCount(2)
  await expect(tiles(page).last()).toContainText(name)
  await expect(phone.locator('.blind button:disabled')).toHaveText(['4', '9'])
})

test('[TIER-21] the host picks a winner just as the votes end', async ({ browser }) => {
  const page = await open(browser)
  await button(page, 'Duel').click()
  let holding = false
  const late: string[] = []
  let give = (_: string) => {}
  await page.routeWebSocket('**/ws', (socket) => {
    give = (message) => socket.send(message)
    socket.connectToServer().onMessage((message) => (holding ? void late.push(String(message)) : give(String(message))))
  })
  await page.reload()
  const phone = await voter(browser, page)
  const [voted, picked] = (await page.locator('.fighter b').allTextContents()) as [string, string]
  await phone.locator('.two button', { hasText: voted }).click()
  await expect(votes(page)).toContainText('Votes : 1 sur 1')
  holding = true
  await expect.poll(() => late.some((message) => /"choice":0/.test(message)), { timeout: 8000 }).toBe(true)
  await page.locator('.fighter', { hasText: picked }).click()
  holding = false
  late.forEach((message) => give(message))
  const bracket = page.getByRole('region', { name: 'Tableau du tournoi' })
  await expect(bracket.locator('.won')).toContainText(picked)
  await expect(bracket.locator('.share')).toHaveText(['100%', '0%'])
})

test('[TIER-11] a tie is for the host, or for a changed vote', async ({ browser }) => {
  const page = await open(browser)
  const ana = await voter(browser, page)
  const bob = await voter(browser, page)
  for (const decided of ['host', 'phone']) {
    const name = (await now(page).textContent())!
    await expect(ana.getByRole('group', { name })).toBeVisible()
    await expect(bob.getByRole('group', { name })).toBeVisible()
    await button(ana, 'S').click()
    await button(bob, 'D').click()
    await expect(votes(page)).toContainText('Égalité : à vous de trancher.')
    await expect(votes(page)).toContainText('S 1 · D 1')
    await expect(now(page)).toHaveText(name)
    if (decided === 'host') await button(page, 'Mettre en C').click()
    else await button(bob, 'S').click()
    await expect(tier(page, decided === 'host' ? 3 : 0)).toContainText(name)
  }
  await expect(tiles(page)).toHaveCount(2)
  // One vote of two: the host does not wait for the other one.
  const name = (await now(page).textContent())!
  await expect(ana.getByRole('group', { name })).toBeVisible()
  await expect(button(page, 'Clore le vote')).toHaveCount(0)
  await button(ana, 'A').click()
  await button(page, 'Clore le vote').click()
  await expect(tier(page, 1)).toContainText(name)
})

test('[TIER-12] a countdown that decides nothing', async ({ browser }) => {
  const page = await open(browser)
  await page.evaluate(() => {
    const all = globalThis as unknown as { sounds: number }
    all.sounds = 0
    for (const one of [AudioContext, HTMLMediaElement]) {
      const proto = one.prototype as unknown as Record<string, unknown>
      for (const name of ['createOscillator', 'createBufferSource', 'play']) {
        if (name in proto) proto[name] = () => void all.sounds++
      }
    }
  })
  const phone = await voter(browser, page)
  const timers = [page, phone].map((one) => one.getByRole('timer'))
  for (const one of timers) await expect(one).toHaveText(/^(?:1:00|0:5\d)$/)
  await page.getByLabel('Temps indicatif').selectOption('30')
  for (const one of timers) await expect(one).toHaveText(/^0:(?:30|2\d)$/)
  const name = (await now(page).textContent())!
  for (const one of timers) await expect(one).toHaveText('Temps écoulé', { timeout: 40_000 })
  const moving = (one: Page) => one.evaluate(() => document.getAnimations().length)
  expect([await moving(page), await moving(phone)]).toEqual([0, 0])
  expect(await page.evaluate(() => (globalThis as unknown as { sounds: number }).sounds)).toBe(0)
  await expect(now(page)).toHaveText(name)
  await button(phone, 'A').click()
  await expect(tier(page, 1)).toContainText(name)
  await page.getByLabel('Temps indicatif').selectOption('0')
  for (const one of timers) await expect(one).toHaveCount(0)
})

test('[TIER-18] the card dragged is the one dropped, even if the votes place it meanwhile', async ({ browser }) => {
  const page = await open(browser)
  const phone = await voter(browser, page)
  const dragged = page.getByRole('group', { name: 'Personnage à classer' })
  const voted = async (choice: string, to: number) => {
    const name = (await now(page).textContent())!
    await expect(phone.getByRole('group', { name })).toBeVisible()
    const count = await tiles(page).count()
    await dragged.hover()
    await page.mouse.down()
    const row = (await tier(page, to).boundingBox())!
    await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2, { steps: 5 })
    await button(phone, choice).click()
    await expect(tiles(page)).toHaveCount(count + 1)
    const next = (await now(page).textContent())!
    await page.mouse.move(row.x + row.width / 2 + 5, row.y + row.height / 2, { steps: 2 })
    await page.mouse.up()
    return { name, next }
  }
  const { name, next } = await voted('A', 4)
  await expect(tier(page, 4)).toContainText(name)
  await expect(now(page)).toHaveText(next)
  expect(await names(page)).toEqual([name])

  await button(page, 'À l’aveugle').click()
  const blind = await voted('2', 4)
  await expect(now(page)).toHaveText(blind.next)
  await expect(tier(page, 1)).toContainText(blind.name)
  await expect(tiles(page)).toHaveCount(1)
  await expect(page.getByText('Échanges restants : 2')).toBeVisible()
  // Nothing is left of that drag: the next one is its own.
  await dragged.dragTo(tier(page, 4))
  await expect(tier(page, 4)).toContainText(blind.next)
})

test('[TIER-19] a reload of the main screen, then of a phone, keeps the votes', async ({ browser }) => {
  const page = await open(browser)
  const [ana, bob] = [await voter(browser, page), await voter(browser, page)]
  const name = (await now(page).textContent())!
  await expect(ana.getByRole('group', { name })).toBeVisible()
  await button(ana, 'B').click()
  await expect(votes(page)).toContainText('Votes : 1 sur 2')
  await page.reload()
  await expect(now(page)).toHaveText(name)
  // Long enough for the page to have proposed its character again.
  await page.waitForTimeout(600)
  await expect(votes(page)).toContainText('Votes : 1 sur 2')
  await ana.reload()
  await expect(button(ana, 'B')).toHaveAttribute('aria-pressed', 'true')
  await expect(votes(page)).toContainText('Votes : 1 sur 2')
  await button(bob, 'B').click()
  await expect(tier(page, 2)).toContainText(name)
  await expect(votes(page)).toContainText(`${name} : B (B 2)`)
})

test('[TIER-15] the server restarts during a vote: both screens come back alone', async ({ browser }) => {
  const server = await servedAgain()
  try {
    const page = await open(browser, server)
    const phone = await voter(browser, page, server)
    const code = await address(page)
    const name = (await now(page).textContent())!
    await expect(phone.getByRole('group', { name })).toBeVisible()
    await server.stop()
    await expect(votes(page)).toContainText('connexion au serveur')
    await expect(button(phone, 'D')).toBeDisabled()
    await server.start()
    await expect(votes(page)).toContainText('Votes : 0 sur 1', { timeout: 15_000 })
    expect(await address(page)).toBe(code)
    await expect(now(page)).toHaveText(name)
    await button(phone, 'D').click()
    await expect(tier(page, 4)).toContainText(name)
  } finally {
    await server.stop()
  }
})

test('[TIER-20] a second tab takes the ranking over, and the first one says so', async ({ browser }) => {
  const page = await open(browser)
  const phone = await voter(browser, page)
  const name = (await now(page).textContent())!
  await expect(phone.getByRole('group', { name })).toBeVisible()
  const second = await page.context().newPage()
  await second.goto('/tier-list')
  await expect(now(second)).toHaveText(name)
  await expect(page.getByText('ouverte dans un autre onglet')).toBeVisible()
  await expect(page.locator('.board, .votes')).toHaveCount(0)
  await button(second, 'Mettre en C').click()
  const next = (await now(second).textContent())!
  await expect(phone.getByRole('group', { name: next })).toBeVisible()
  await button(phone, 'A').click()
  await expect(tier(second, 1)).toContainText(next)

  await button(page, 'Continuer ici').click()
  await expect(tier(page, 3)).toContainText(name)
  await expect(tier(page, 1)).toContainText(next)
  await expect(tiles(page)).toHaveCount(2)
  await expect(second.getByText('ouverte dans un autre onglet')).toBeVisible()
  await expect(phone.getByRole('group', { name: (await now(page).textContent())! })).toBeVisible()
})

for (const [locale, modes] of [
  ['fr-FR', ['Tier list', 'À l’aveugle', 'Duel']],
  ['en-GB', ['Tier list', 'Blind', 'Duel']],
] as const) {
  test(`[DEBATE-12] nothing is cut nor hard to read, from a phone to a television, ${locale}`, async ({ browser }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      const page = await open(browser, { locale })
      await page.emulateMedia({ colorScheme })
      const phone = await voter(browser, page, { locale })
      await phone.emulateMedia({ colorScheme })
      for (const [name, opener] of [
        ['rules', button(page, locale === 'fr-FR' ? 'Règles' : 'Rules')],
        ['characters', characters(page)],
      ] as const) {
        await opener.click()
        if (name === 'characters') for (const one of await page.locator('.kinds button').all()) await one.click()
        await whole(page, `tier-list-host-${locale}-${colorScheme}-${name}`)
        expect(await page.evaluate(lowContrast)).toEqual([])
        await page.keyboard.press('Escape')
      }
      for (const mode of modes) {
        if (mode !== 'Tier list') await button(page, mode).click()
        const rank = page.locator('.rank')
        if (mode === 'Duel') {
          await page.locator('header select').selectOption('32')
          for (const vote of [0, 1]) {
            const fighter = (await page.locator('.fighter b').nth(vote).textContent())!
            await phone.locator('.two button', { hasText: fighter }).click()
            await expect(page.locator('.share')).toHaveCount(2 * vote + 2)
          }
          for (let i = 0; i < 20; i++) await page.locator('.fighter').nth(i % 2).click()
        }
        for (let i = 0; i < (mode === 'Duel' ? 0 : 9); i++) await rank.nth(i % (mode === 'Tier list' ? 5 : 10)).click()
        await whole(page, `tier-list-host-${locale}-${colorScheme}-${mode.replace(/\W/g, '')}`)
        expect(await page.evaluate(lowContrast)).toEqual([])
        await expect(phone.locator('main [disabled]')).toHaveCount(mode === modes[1] ? 9 : 0)
        await phone.locator('main > div [aria-pressed]:enabled').first().click()
        await expect(phone.locator('main > div [aria-pressed=true]')).toHaveCount(1)
        await whole(phone, `tier-list-phone-${locale}-${colorScheme}-${mode.replace(/\W/g, '')}`)
        expect(await phone.evaluate(lowContrast)).toEqual([])
      }
      await phone.context().close()
      await page.context().close()
    }
  })
}
