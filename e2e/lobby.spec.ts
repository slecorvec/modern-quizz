import { expect, test, type Page } from '@playwright/test'
import { encode } from 'uqr'
import { join, openGame, withServer, words, type Own } from './helpers.ts'

const w = words.fr

/** The squares really drawn, white border included. */
const drawn = (host: Page) =>
  host.locator('.qr svg').evaluate((svg: SVGSVGElement) => {
    const size = svg.viewBox.baseVal.width
    const rows = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
    const path = svg.querySelector('path')!.getAttribute('d')!
    for (const [, x, y] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
      rows[Number(y)]![Number(x)] = true
    }
    return rows
  })
const qrCode = (text: string) => encode(text, { ecc: 'M', border: 2 }).data

async function createTeam(phone: Page, name: string) {
  await phone.getByLabel('Nom de l’équipe').fill(name)
  await phone.getByRole('button', { name: 'Créer l’équipe' }).click()
  await expect(phone.getByRole('heading', { name })).toBeVisible()
}

/** The field of the open list of players that holds this name. */
async function named(host: Page, label: string, name: string) {
  const fields = host.getByRole('dialog').getByLabel(label)
  const values = () =>
    fields.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))
  await expect.poll(values).toContain(name)
  return fields.nth((await values()).indexOf(name))
}

/** The team, on the main screen or on a phone, has these members and no other. */
async function hasTeam(page: Page, name: string, members: string[]) {
  const team = page.locator('.teams li, .teams:not(:has(li))').filter({ hasText: name })
  for (const nick of ['Ana', 'Bob', 'Cleo']) {
    if (members.includes(nick)) await expect(team).toContainText(nick)
    else await expect(team).not.toContainText(nick)
  }
}

test('[LOBBY-01] from the QR code to the other screens', async ({ browser, baseURL }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  expect(await drawn(host)).toEqual(qrCode(`${baseURL}/${code}`))
  const bob = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await bob.goto(`${baseURL}/${code}`)
  await expect(bob.getByText(code, { exact: true })).toBeVisible()
  // The nickname is the only thing asked.
  await expect(bob.locator('input')).toHaveCount(1)
  await bob.getByLabel(w.nickname).fill('Bob')
  await bob.getByRole('button', { name: w.play }).click()
  await expect(host.getByText('Bob', { exact: true })).toBeVisible()
})

const servers: [string, Own, string | null][] = [
  ['PUBLIC_URL', { publicUrl: 'https://quiz.example.org/' }, 'https://quiz.example.org'],
  ['the address of the main screen', {}, null],
  ['the other name of the main screen', { name: 'localhost' }, null],
]
for (const [title, own, expected] of servers) {
  withServer(own)(`[LOBBY-02] the QR code holds ${title}`, async ({ browser, baseURL }) => {
    const { host, code } = await openGame(browser, 'fr', 1)
    await expect(host.locator('.qr svg')).toBeVisible()
    await expect.poll(() => drawn(host)).toEqual(qrCode(`${expected ?? baseURL}/${code}`))
  })
}

test('[LOBBY-04] a taken nickname, then a free one', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  await join(browser, 'fr', code, 'Ana')
  const phone = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await phone.goto(`/${code}`)
  await phone.getByLabel(w.nickname).fill('Ana')
  await phone.getByRole('button', { name: w.play }).click()
  await expect(phone.getByRole('alert')).toHaveText('Ce pseudo est déjà pris.')
  await phone.getByLabel(w.nickname).fill('Bob')
  await phone.getByRole('button', { name: w.play }).click()
  await expect(phone.getByRole('heading', { name: 'Bob' })).toBeVisible()
  await expect(phone.getByRole('alert')).toBeHidden()
  await expect(host.locator('.crowd li')).toHaveText(['Ana', 'Bob'])
})

test('[TEAM-01] [TEAM-05] teams form on the phones, then the admin moves a player', async ({
  browser,
}) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  const cleo = await join(browser, 'fr', code, 'Cleo')
  await createTeam(ana, 'Les Bleus')
  await bob.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  for (const screen of [host, ana, bob, cleo]) await hasTeam(screen, 'Les Bleus', ['Ana', 'Bob'])

  await createTeam(cleo, 'Les Rouges')
  await host.getByRole('button', { name: 'Joueurs' }).click()
  const line = (await named(host, 'Renommer', 'Bob')).locator('xpath=ancestor::li')
  await line.getByLabel('Équipe', { exact: true }).selectOption('Les Rouges')
  await host.getByRole('button', { name: 'Fermer', exact: true }).click()
  for (const screen of [host, bob, cleo]) await hasTeam(screen, 'Les Rouges', ['Bob', 'Cleo'])
  for (const screen of [host, ana]) await hasTeam(screen, 'Les Bleus', ['Ana'])
  await expect(bob.getByText('Les Bleus')).toBeHidden()
})

test('[TEAM-17] the admin renames a team, not with a taken name', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  const cleo = await join(browser, 'fr', code, 'Cleo')
  await createTeam(ana, 'Les Bleus')
  await bob.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await expect(bob.getByRole('heading', { name: 'Les Bleus' })).toBeVisible()
  await createTeam(cleo, 'Les Rouges')

  const rename = async (from: string, to: string) => {
    const field = await named(host, 'Nom de l’équipe', from)
    await field.fill(to)
    await field.press('Enter')
  }
  const renamed = async () => {
    for (const screen of [host, ana, bob]) await hasTeam(screen, 'Les Verts', ['Ana', 'Bob'])
    for (const screen of [host, cleo]) await hasTeam(screen, 'Les Rouges', ['Cleo'])
    for (const screen of [host, ana, bob, cleo]) {
      await expect(screen.getByText('Les Bleus')).toHaveCount(0)
    }
  }
  await host.getByRole('button', { name: 'Joueurs' }).click()
  await rename('Les Bleus', 'Les Verts')
  await renamed()
  await rename('Les Verts', 'les rouges')
  const dialog = host.getByRole('dialog')
  await expect(dialog.getByText('Ce nom d’équipe est déjà pris.')).toBeVisible()
  await renamed()
})

const refusals = {
  fr: {
    noGame: 'Aucune partie avec ce code.',
    noPlayer: 'Ce code de secours n’existe pas.',
    gameCode: 'Code de la partie',
    haveCode: 'J’ai un code de secours',
    recovery: 'Code de secours',
    recover: 'Reprendre ma place',
    close: ['Fermer la partie', 'Oui', 'Nouvelle partie'],
  },
  en: {
    noGame: 'There is no game with this code.',
    noPlayer: 'This recovery code does not exist.',
    gameCode: 'Game code',
    haveCode: 'I have a recovery code',
    recovery: 'Recovery code',
    recover: 'Take my place back',
    close: ['Close the game', 'Yes', 'New game'],
  },
}
for (const lang of ['fr', 'en'] as const) {
  test(`[LOBBY-06] an unknown game, a closed one, a wrong recovery code, in ${lang}`, async ({
    browser,
  }) => {
    const said = refusals[lang]
    const { host, code } = await openGame(browser, lang, 1)
    const ana = await join(browser, lang, code, 'Ana')
    const { host: closing, code: closed } = await openGame(browser, lang, 1)
    const [close, yes, over] = said.close as [string, string, string]
    await closing.getByRole('button', { name: close }).click()
    await closing.getByRole('button', { name: yes }).click()
    await expect(closing.getByRole('link', { name: over })).toBeVisible()

    const locale = lang === 'fr' ? 'fr-FR' : 'en-GB'
    const visitor = await (await browser.newContext({ locale })).newPage()
    const unknown = ['AAAA', 'BBBB', 'CCCC'].find((other) => ![code, closed].includes(other))!
    for (const wrong of [unknown, closed]) {
      await visitor.goto('/')
      await visitor.getByLabel(said.gameCode).fill(wrong)
      await visitor.getByLabel(said.gameCode).press('Enter')
      await expect(visitor.getByText(said.noGame)).toBeVisible()
      await expect(visitor.getByRole('textbox')).toHaveCount(0)
    }

    const real = await ana.locator('.recovery b').first().textContent()
    await visitor.goto(`/${code}`)
    await visitor.getByRole('button', { name: said.haveCode }).click()
    await visitor.getByLabel(said.recovery).fill(real === 'ABCDEF' ? 'FEDCBA' : 'ABCDEF')
    await visitor.getByRole('button', { name: said.recover }).click()
    await expect(visitor.getByRole('alert')).toHaveText(said.noPlayer)
    await expect(visitor.getByLabel(said.recovery)).toBeVisible()
    await expect(visitor.getByRole('button', { name: 'Menu' })).toHaveCount(0)
    await expect(ana.getByRole('heading', { name: 'Ana' })).toBeVisible()
    await expect(host.locator('.crowd li')).toHaveText(['Ana'])
  })
}

test('[LOBBY-08] joining from the home page, then with a wrong code', async ({ browser }) => {
  const { code } = await openGame(browser, 'fr', 1)
  const phone = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await phone.goto('/')
  await phone.getByLabel('Code de la partie').fill(code.toLowerCase())
  await phone.getByRole('button', { name: 'Rejoindre' }).click()
  await expect(phone.getByText(code, { exact: true })).toBeVisible()
  await expect(phone.getByLabel(w.nickname)).toBeVisible()

  await phone.goto('/')
  await phone.getByLabel('Code de la partie').fill(code === 'ZZZZ' ? 'YYYY' : 'ZZZZ')
  await phone.getByRole('button', { name: 'Rejoindre' }).click()
  await expect(phone.getByText('Aucune partie avec ce code.')).toBeVisible()
  await expect(phone.getByLabel(w.nickname)).toBeHidden()
  await phone.getByRole('link').click()
  await expect(phone.getByRole('link', { name: w.newGame })).toBeVisible()
})
