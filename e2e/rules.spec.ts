import { expect, type Page } from '@playwright/test'
import {
  join,
  kindNames,
  openGame,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
} from './helpers.ts'

const w = words.fr
const names = kindNames.fr
const kinds = { risk: { questions: 1 }, truefalse: { questions: 1 }, hints: { questions: 1 } }
const phases = { ...stillPhases, reading: 0.5 }
const test = withServer({ library: smallLibrary(), rules: { phases, kinds } })
const custom = withServer({ library: smallLibrary(), rules: { phases, kinds, penalty: 40 } })

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()
const rules = (page: Page) => page.locator('.rules')
const text = async (page: Page) => (await rules(page).innerText()).replace(/\s+/g, ' ')

/** What the button of the header shows; closed again afterwards. */
async function opened(phone: Page) {
  await button(phone, 'Règles').click()
  await expect(phone.getByRole('dialog', { name: 'Règles' })).toBeVisible()
  const shown = await text(phone)
  await button(phone, 'Fermer').click()
  await expect(rules(phone)).toHaveCount(0)
  return shown
}
async function question(host: Page, phone: Page) {
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await next(host)
  await expect(button(phone, w.pass)).toBeEnabled()
}

test('[UI-10] the rules where one joins, then behind a button', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse', 'hints'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  await visitor.goto(`/${code}`)
  await expect(rules(visitor)).toBeVisible()
  const first = await text(visitor)
  for (const said of [
    /La vitesse compte : jusqu’à 50 % de points en plus/,
    /Se tromper coûte 25 points dans « Vrai ou faux »\. Passer ne coûte rien/,
    /Dernière manche : gains et pertes doublés/,
    /la meilleure réponse de l’équipe compte pour tous/,
    /Chaque erreur enlève 25 % du gain dans « Vrai ou faux » et « Questions pour un champion »/,
    /Si personne n’a juste et que quelqu’un se trompe : −25 points, une seule fois/,
    /L’équipe dernière choisit le prochain thème et gagne une action gratuite/,
    /pendant les résultats, pour la question suivante\. Une par équipe : le premier qui touche décide/,
    /Doubler : votre gain × 2/,
    /Voler : la moitié du gain d’une équipe devant/,
    /Bloquer : annule le gain d’une équipe devant/,
    /La mise est perdue dans tous les cas\. Elle monte à chaque usage, et coûte moins cher aux équipes de derrière/,
  ]) {
    expect(first).toMatch(said)
  }
  // Only the rounds switched on are named.
  expect(first).not.toContain(names.risk)
  await whole(visitor, 'join-rules')

  expect(await opened(ana)).toBe(first)
  await button(ana, 'Règles').click()
  await whole(ana, 'rules')
  await button(ana, 'Fermer').click()
  await question(host, ana)
  // The game goes on behind.
  await button(ana, 'Règles').click()
  await expect(rules(ana)).toBeVisible()
  await next(host)
  await expect(host.getByText(w.answer)).toBeVisible()
  expect(await text(ana)).toBe(first)
  await button(ana, 'Fermer').click()
  await expect(ana.getByText(w.answer)).toBeVisible()
  expect(await opened(ana)).toBe(first)
  await next(host)
  await expect(host.locator('.podium')).toBeVisible()
  expect(await opened(ana)).toBe(first)
})

test('[UI-11] the rules only speak of what is switched on', async ({ browser }) => {
  const without = ['Jouer en équipes', 'Dernière manche doublée']
  const { code } = await openGame(browser, 'fr', 1, without, ['hints'])
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  await visitor.goto(`/${code}`)
  await expect(rules(visitor)).toBeVisible()
  expect(await text(visitor)).not.toMatch(/tromper|équipe|Action|mise|Dernière|vitesse/i)

  const { code: teams } = await openGame(browser, 'fr', 1, ['Actions entre équipes'], ['risk'])
  await visitor.goto(`/${teams}`)
  await expect(rules(visitor)).toContainText('L’équipe dernière choisit le prochain thème.')
  expect(await text(visitor)).toContain(`dans « ${names.risk} »`)
  expect(await text(visitor)).not.toMatch(/action|mise|Voler/i)
})

custom('[UI-11] the values are those of the rules file', async ({ browser }) => {
  const { code } = await openGame(browser, 'fr', 1, [], ['risk'])
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  await visitor.goto(`/${code}`)
  await expect(rules(visitor)).toContainText('Se tromper coûte 40 points')
  await expect(rules(visitor)).toContainText('−40 points, une seule fois')
})

const time = /Répondu en \d+(,\d)? s/
const bonus = (n: number) => `Bonus de rapidité : +${n}`

test('[SCREEN-06] the time of each player, and what speed brought', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, ['Dernière manche doublée'], ['truefalse'])
  const [ana, bob, cleo] = [
    await join(browser, 'fr', code, 'Ana'),
    await join(browser, 'fr', code, 'Bob'),
    await join(browser, 'fr', code, 'Cleo'),
  ] as const
  await question(host, ana)
  // Every statement of this library is true.
  await button(ana, 'Vrai').click()
  await button(bob, 'Faux').click()
  await button(cleo, w.pass).click()
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  await expect(ana.locator('.verdict')).toContainText(time)
  const points = Number((await ana.locator('.verdict p').innerText()).slice(1))
  expect(points).toBeGreaterThan(50)
  await expect(ana.locator('.verdict')).toContainText(bonus(points - 50))
  await expect(bob.locator('.verdict')).toContainText(time)
  await expect(cleo.locator('.verdict')).toContainText('Pas de réponse')
  await expect(cleo.locator('.verdict')).not.toContainText('Répondu')
  for (const phone of [bob, cleo]) await expect(phone.getByText('Bonus de rapidité')).toHaveCount(0)
})

test('[SCREEN-06] in a team, the bonus is that of the answer that counts', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, ['Dernière manche doublée'], ['risk'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await ana.getByLabel('Nom de l’équipe').fill('Les Bleus')
  await button(ana, 'Créer l’équipe').click()
  await bob.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await question(host, ana)
  for (const [phone, choice] of [
    [ana, 'Danube'],
    [bob, 'Rhin'],
  ] as const) {
    await phone.getByRole('button', { name: '4 choix' }).click()
    await button(phone, choice).click()
  }
  for (const phone of [ana, bob]) {
    await expect(phone.locator('.verdict')).toContainText(time)
    await expect(phone.locator('.verdict')).not.toContainText('Bonus')
    const total = Number(/\+(\d+)/.exec(await phone.locator('.mates > b').innerText())![1])
    await expect(phone.locator('.mates')).toContainText(bonus(total - 75))
  }
})

test('[SCREEN-07] an absent player in the ranking', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await question(host, ana)
  await bob.close()
  const line = host.locator('aside li').filter({ hasText: 'Bob' }).locator('span')
  await expect(line).toHaveText(/^\s*Bob \(absent\)\s*$/, { timeout: 10_000 })
  await expect(line.getByText('(absent)')).toHaveCSS('font-style', 'italic')
  await button(host, 'EN').click()
  await expect(line).toHaveText(/^\s*Bob \(away\)\s*$/)
})
