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
  const lines = host.getByRole('dialog').locator('li').filter({ has: host.getByLabel('Renommer') })
  const nicks = await lines
    .getByLabel('Renommer')
    .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))
  const line = lines.nth(nicks.indexOf('Bob'))
  await line.getByLabel('Équipe', { exact: true }).selectOption('Les Rouges')
  await host.getByRole('button', { name: 'Fermer', exact: true }).click()
  for (const screen of [host, bob, cleo]) await hasTeam(screen, 'Les Rouges', ['Bob', 'Cleo'])
  for (const screen of [host, ana]) await hasTeam(screen, 'Les Bleus', ['Ana'])
  await expect(bob.getByText('Les Bleus')).toBeHidden()
})
