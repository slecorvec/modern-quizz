import { expect, type Page } from '@playwright/test'
import type { Kind } from '../shared/types.ts'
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
const kinds = {
  risk: { questions: 1 },
  truefalse: { questions: 1 },
  hints: { questions: 1 },
  // As many as this library allows.
  ladder: { questions: 5 },
}
const phases = { ...stillPhases, reading: 0.5 }
const test = withServer({ library: smallLibrary(), rules: { phases, kinds } })
const custom = withServer({
  library: smallLibrary(),
  rules: { phases, kinds, penalty: 40, actions: { stolen: 0.25 } },
})

const setting = 'Actions entre joueurs'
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
  const { host, code } = await openGame(browser, 'fr', 2, [], ['truefalse', 'hints'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  await visitor.goto(`/${code}`)
  await expect(rules(visitor)).toBeVisible()
  const first = await text(visitor)
  for (const said of [
    /La vitesse compte : jusqu’à 50 % de points en plus, sauf dans « Questions pour un champion » où ils baissent avec le temps/,
    /Se tromper coûte 25 points dans « Vrai ou faux »\. Passer ne coûte rien/,
    /Dernière manche : gains et pertes doublés/,
    /la meilleure réponse de l’équipe compte pour tous/,
    /Chaque erreur enlève 25 % du gain dans « Questions pour un champion »\./,
    /Une réponse pour l’équipe dans « Vrai ou faux » : la plus votée, le premier vote départage\. Passer laisse le choix aux autres/,
    /Le dernier du classement choisit le prochain thème, ou la prochaine manche quand elle n’a pas de thème, et retrouve ses trois actions à chaque manche/,
    /Actions envers les autres joueurs À acheter pendant les résultats, pour la question suivante, une à la fois\. En équipe, le premier qui touche décide/,
    /Doubler : gain × 2/,
    /Voler : 50 % du gain d’un adversaire devant, à condition de marquer/,
    /Bloquer : annule le gain d’un adversaire devant/,
    /Chacune sert une seule fois par partie\. Pour le dernier du classement, chacune est gratuite une fois par manche/,
    /La mise est perdue dans tous les cas\. Elle est plus faible pour ceux de derrière/,
  ]) {
    expect(first).toMatch(said)
  }
  // Only the rounds switched on are named.
  expect(first).not.toContain('Seulement des erreurs')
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
  await button(host, 'Arrêter').click()
  await host.getByRole('dialog').getByRole('button').first().click()
  await expect(host.locator('.podium')).toBeVisible()
  expect(await opened(ana)).toBe(first)
})

test('[UI-11] the rules only speak of what is switched on', async ({ browser }) => {
  const without = ['Jouer en équipes', setting, 'Dernière manche doublée']
  const { code } = await openGame(browser, 'fr', 1, without, ['hints'])
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  await visitor.goto(`/${code}`)
  await expect(rules(visitor)).toBeVisible()
  expect(await text(visitor)).toMatch(
    /^Règles La vitesse compte : les points baissent avec le temps\.$/,
  )

  const { code: teams } = await openGame(browser, 'fr', 1, [setting], ['risk'])
  await visitor.goto(`/${teams}`)
  await expect(rules(visitor)).toContainText('Le dernier du classement choisit le prochain thème, ou la prochaine manche quand elle n’a pas de thème.')
  expect(await text(visitor)).toContain(`dans « ${names.risk} »`)
  expect(await text(visitor)).not.toMatch(/action|mise|Voler/i)
  // One round, with the box checked.
  expect(await text(visitor)).not.toContain('Dernière manche')

  const { code: alone } = await openGame(browser, 'fr', 1, ['Jouer en équipes'], ['risk'])
  await visitor.goto(`/${alone}`)
  await expect(rules(visitor)).toContainText('Le dernier du classement choisit le prochain thème')
  await expect(rules(visitor)).toContainText('Actions envers les autres joueurs')
  expect(await text(visitor)).not.toMatch(/équipe/i)
})

test('[UI-12] the rules of the rising ladder', async ({ browser }) => {
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  const read = async (without: string[], kinds: Kind[]) => {
    const { code } = await openGame(browser, 'fr', 2, without, kinds)
    await visitor.goto(`/${code}`)
    await expect(rules(visitor)).toBeVisible()
    return text(visitor)
  }
  const own = `« ${names.ladder} » : pas de bonus de vitesse. Une erreur ramène au dernier palier sûr, s’arrêter garde les points.`
  const vote = `Une réponse pour l’équipe dans « ${names.truefalse} » et « ${names.ladder} » : la plus votée, le premier vote départage. Passer laisse le choix aux autres.`
  const actions = `Pas d’actions dans « ${names.ladder} ».`

  const whole = await read([], ['truefalse', 'ladder'])
  for (const said of [own, vote, actions, 'jusqu’à 50 % de points en plus.']) {
    expect(whole).toContain(said)
  }
  expect(whole).not.toMatch(/la meilleure réponse|Chaque erreur/)
  const quiet = await read([setting], ['truefalse', 'ladder'])
  expect(quiet).toContain(vote)
  expect(quiet).not.toMatch(/action/i)
  // With flags as the only round where a team can lose.
  expect(await read([], ['truefalse', 'flags'])).toContain('Seulement des erreurs : −25 points, une seule fois')
  const alone = await read(['Jouer en équipes', 'Dernière manche doublée'], ['ladder'])
  expect(alone).toBe(`Règles ${own}`)
})

custom('[UI-11] the values are those of the rules file', async ({ browser }) => {
  const { code } = await openGame(browser, 'fr', 1, [], ['risk'])
  const visitor = await browser.newPage({ locale: 'fr-FR' })
  await visitor.goto(`/${code}`)
  await expect(rules(visitor)).toContainText('Se tromper coûte 40 points')
  await expect(rules(visitor)).toContainText('−40 points, une seule fois')
  await expect(rules(visitor)).toContainText(/Voler : 25\s% du gain/)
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

const red = 'rgb(192, 18, 31)'

test('[SCREEN-07] an absent player and an absent team in the rankings', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, [], ['truefalse', 'risk'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  const cleo = await join(browser, 'fr', code, 'Cleo')
  await cleo.getByLabel('Nom de l’équipe').fill('Les Bleus')
  await button(cleo, 'Créer l’équipe').click()
  const dan = await join(browser, 'fr', code, 'Dan')
  await dan.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await expect(cleo.getByText('Dan')).toBeVisible()
  await question(host, ana)
  for (const phone of [bob, cleo, dan]) await phone.close()
  const line = (list: string, name: string) =>
    host.locator(`${list} li`).filter({ hasText: name }).locator('span').filter({ hasText: name })
  for (const [word, lang] of [
    ['absent', 'EN'],
    ['away', 'FR'],
  ] as const) {
    for (const name of ['Bob', 'Les Bleus']) {
      const shown = line('aside', name)
      await expect(shown).toHaveText(new RegExp(`${name} \\(${word}\\)\\s*$`), { timeout: 10_000 })
      await expect(shown.getByText(`(${word})`)).toHaveCSS('font-style', 'italic')
      await expect(shown).toHaveCSS('color', red)
    }
    await button(host, lang).click()
  }
  await expect(line('aside', 'Ana')).toHaveText(/^\s*Ana\s*$/)
  await expect(line('aside', 'Ana')).not.toHaveCSS('color', red)
  await next(host)
  await expect(host.getByText(w.answer)).toBeVisible()
  await next(host)
  for (const name of ['Bob', 'Les Bleus']) {
    await expect(line('.columns', name)).toHaveText(new RegExp(`${name} \\(absent\\)\\s*$`))
  }
  await button(host, 'Arrêter').click()
  await host.getByRole('dialog').getByRole('button').first().click()
  const podium = host.locator('.podium li')
  for (const name of ['Bob', 'Les Bleus']) {
    const shown = podium.filter({ hasText: name }).locator('span')
    await expect(shown).toHaveText(new RegExp(`${name} \\(absent\\)\\s*$`))
    await expect(shown.getByText('(absent)')).toHaveCSS('font-style', 'italic')
    await expect(shown.getByText('(absent)')).toHaveCSS('color', red)
    await expect(shown).toHaveCSS('color', red)
  }
  await expect(podium.filter({ hasText: 'Ana' })).not.toContainText('absent')
})

test('[ADMIN-20] who is there, during a pause', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  const cleo = await join(browser, 'fr', code, 'Cleo')
  await bob.getByLabel('Nom de l’équipe').fill('Les Bleus')
  await button(bob, 'Créer l’équipe').click()
  await cleo.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await expect(bob.getByText('Cleo')).toBeVisible()
  const { context, url } = { context: bob.context(), url: bob.url() }
  await bob.close()
  const card = host.locator('.teams li')
  await expect(card).toHaveText(/Les Bleus\s+Bob \(absent\)\s*, Cleo\s*$/, { timeout: 10_000 })
  await expect(card.getByText('Bob')).toHaveCSS('color', red)
  await expect(card.getByText('Cleo')).not.toHaveCSS('color', red)
  await question(host, ana)
  const players = host.locator('.crowd li')
  const shows = async (...expected: string[]) => {
    await expect(players).toHaveText(
      expected.map((text) => new RegExp(`^\\s*${RegExp.escape(text)}\\s*$`)),
      { timeout: 10_000 },
    )
    for (const [i, text] of expected.entries()) {
      const absent = text.includes('(absent)')
      await expect(players.nth(i)).toHaveCSS('color', absent ? red : /^(?!rgb\(192, 18, 31\))/)
      if (absent) await expect(players.nth(i).locator('i')).toHaveCSS('font-style', 'italic')
      await expect(players.nth(i).locator('svg')).toHaveCount(text.startsWith('Ana') ? 0 : 1)
    }
  }
  await expect(players).toHaveCount(0)
  await button(host, 'Pause').click()
  await shows('Bob (absent)', 'Ana', 'Cleo')
  await whole(host, 'host-pause')

  const back = await context.newPage()
  await back.goto(url)
  await shows('Ana', 'Bob', 'Cleo')
  await ana.close()
  await shows('Ana (absent)', 'Bob', 'Cleo')

  await button(host, 'Reprendre').click()
  await expect(host.getByRole('timer')).toBeVisible()
  await expect(players).toHaveCount(0)
  await next(host)
  await expect(host.getByText(w.answer)).toBeVisible()
  await expect(players).toHaveCount(0)
  await button(host, 'Pause').click()
  await shows('Ana (absent)', 'Bob', 'Cleo')
  await expect(host.getByText(w.answer)).toBeVisible()
})

test('[ADMIN-21] many players, during a pause at the reveal', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  await host.setViewportSize({ width: 1920, height: 1080 })
  const ana = await join(browser, 'fr', code, 'Ana')
  // Not from a page: a browser delays the connections opened in a burst.
  const sockets = Array.from({ length: 39 }, (_, i) => {
    const socket = new WebSocket(`${new URL(host.url()).origin.replace('http', 'ws')}/ws`)
    const say = (message: object) => socket.send(JSON.stringify(message))
    socket.onopen = () => {
      say({ type: 'hello', role: 'player', code })
      say({ type: 'join', nick: `Joueur numéro ${i + 1}` })
    }
    return socket
  })
  await expect(host.getByText('40 joueurs')).toBeVisible()
  await question(host, ana)
  await next(host)
  await button(host, 'Pause').click()
  await expect(host.locator('.crowd li')).toHaveCount(40)
  await expect(host.locator('.solution')).toBeInViewport({ ratio: 1 })
  await expect(button(host, 'Reprendre')).toBeInViewport({ ratio: 1 })
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  for (const socket of sockets) socket.close()
})
