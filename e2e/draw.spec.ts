import { expect, type Browser, type Page } from '@playwright/test'
import {
  join,
  kindNames,
  smallLibrary,
  smallThemes,
  stillPhases,
  whole,
  withServer,
  words,
} from './helpers.ts'

const w = words.fr
/** Phases that wait for the admin, and themes of which each question has its own. */
const test = withServer({
  library: smallLibrary(),
  rules: { phases: { ...stillPhases, reading: 1 }, kinds: { truefalse: { questions: 3 } } },
})
const next = (host: Page) => host.getByRole('button', { name: w.next, exact: true }).click()
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** A game made on the setup page, as it is offered: "true or false" alone, in a few rounds. */
async function create(browser: Browser, rounds: number, change?: (host: Page) => Promise<unknown>) {
  const context = await browser.newContext({
    locale: 'fr-FR',
    viewport: { width: 1280, height: 720 },
  })
  const host = await context.newPage()
  await host.goto('/new')
  await expect(host.getByRole('button', { name: w.create })).toBeEnabled()
  for (let n = 8; n > rounds; n--) await host.getByRole('button', { name: w.rounds }).click()
  for (const name of Object.values(kindNames.fr)) {
    await host.getByLabel(name).setChecked(name === kindNames.fr.truefalse)
  }
  await change?.(host)
  await host.getByRole('button', { name: w.create }).click()
  await host.waitForURL(/\/host\/[A-Z]{4}$/)
  return { host, code: host.url().slice(-4) }
}

async function team(phone: Page, name: string) {
  await phone.getByLabel('Nom de l’équipe').fill(name)
  await button(phone, 'Créer l’équipe').click()
}

/** Every phone gives the same answer to the running question. */
async function answer(host: Page, phones: Page[], text: 'Vrai' | 'Faux') {
  for (const phone of phones) await button(phone, text).click()
  await expect(host.locator('.solution')).toBeVisible()
}

test('[DRAW-10] each question of a round has its own theme', async ({ browser }) => {
  test.setTimeout(120_000)
  const { host, code } = await create(browser, 2)
  const phones: Page[] = []
  for (const nick of ['Ana', 'Bob', 'Cleo', 'Dan']) phones.push(await join(browser, 'fr', code, nick))
  const [ana, bob, cleo, dan] = phones as [Page, Page, Page, Page]
  await team(ana, 'Les Rouges')
  await bob.getByRole('button', { name: 'Rejoindre Les Rouges' }).click()
  await team(cleo, 'Les Bleus')
  await dan.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await button(ana, 'Règles').click()
  await expect(ana.getByRole('dialog')).toContainText('Le dernier du classement a ses actions gratuites.')
  await expect(ana.getByRole('dialog')).not.toContainText('thème')
  await button(ana, 'Fermer').click()
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames.fr.truefalse)
  for (const page of [host, ana]) {
    const said = await page.locator('#app').innerText()
    expect(smallThemes.filter((theme) => said.includes(theme))).toEqual([])
  }

  const seen = new Set<string>()
  for (let i = 0; i < 3; i++) {
    await next(host)
    // The question before stays on screen with its solution until the server has moved on.
    await expect(host.locator('.solution')).toHaveCount(0)
    await expect(host.locator('h1.question')).toBeVisible()
    const theme = (await host.locator('h1.question').innerText()).split(',')[0]!
    seen.add(theme)
    const shown = async () => {
      await expect(host.locator('header .theme')).toHaveText(theme)
      for (const phone of phones) await expect(phone.locator('header small')).toHaveText(theme)
    }
    await shown()
    await expect(button(ana, 'Vrai')).toBeEnabled()
    if (i === 0) await whole(ana, 'draw-question')
    if (i === 0) await whole(host, 'draw-host-question')
    for (const phone of [ana, bob]) await button(phone, 'Vrai').click()
    for (const phone of [cleo, dan]) await button(phone, 'Faux').click()
    await expect(host.locator('.solution')).toBeVisible()
    await shown()
  }
  expect(seen.size).toBe(3)

  await next(host)
  await expect(host.getByText(/Prochaine manche/)).toBeVisible()
  await expect(cleo.getByText(/actions gratuites/)).toBeVisible()
  for (const phone of phones) await expect(phone.locator('section button')).toHaveCount(0)
  await expect(host.getByText(/choisit le prochain thème/)).toHaveCount(0)
  await next(host)
  await expect(host.locator('.big h1')).toHaveText(kindNames.fr.truefalse)
  await expect(host.locator('.theme')).toHaveCount(0)
})

test('[DRAW-11] one theme per round, on demand', async ({ browser }) => {
  const { host, code } = await create(browser, 2, (page) => page.getByLabel(w.oneTheme).check())
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  const theme = host.locator('main .theme')
  await expect(theme).toBeVisible()
  expect(smallThemes).toContain(await theme.innerText())
  await expect(ana.locator('.theme')).toHaveText(await theme.innerText())
  for (let i = 0; i < 2; i++) {
    await next(host)
    await expect(button(ana, 'Vrai')).toBeEnabled()
    await answer(host, [ana], 'Vrai')
  }
  await next(host)
  await expect(host.getByText('Ana choisit le prochain thème')).toBeVisible()
  await expect(ana.locator('.risks button')).toHaveCount(3)
})

test('[ADAPT-09] the main screen says that the difficulty moves', async ({ browser }) => {
  const { host, code } = await create(browser, 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  const moves = /la difficulté (monte|baisse)/
  for (const [text, said] of [['Vrai', 'monte'], ['Faux', 'baisse'], ['Vrai', null]] as const) {
    await next(host)
    await expect(button(ana, text)).toBeEnabled()
    await answer(host, [ana], text)
    if (said) await expect(host.locator('main').getByText(moves)).toContainText(said)
    else await expect(host.getByText(moves)).toHaveCount(0)
    await expect(ana.locator('.reveal')).toBeVisible()
    await expect(ana.getByText(moves)).toHaveCount(0)
    if (said === 'monte') await whole(host, 'adapt-host-reveal')
  }
})
