import { expect, type Browser, type Page } from '@playwright/test'
import type { PlayerView } from '../shared/messages.ts'
import {
  join,
  openGame,
  shoot,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
} from './helpers.ts'

const w = words.fr
const otherKinds = ['Tout le monde veut prendre sa place', 'Questions pour un champion']
const setting = 'Actions entre joueurs'
const title = 'Actions envers les autres joueurs'

/** Rounds of two statements, all true, and phases that wait for the admin. */
const test = withServer({
  library: smallLibrary(),
  rules: { phases: stillPhases, kinds: { truefalse: { questions: 2 } } },
})

test.use({ locale: 'fr-FR' })

/** As long as a name can be, and without any space to cut it. */
const [reds, blues, greens] = ['RougesMagnifique', 'BleusFormidables', 'VertsExtravagant'] as const
type Two = [Page, Page]

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()
const offer = (phone: Page) => phone.locator('.action:not([role=status])')
const bought = (phone: Page) => phone.locator('.action[role=status]')
const choice = (phone: Page, name: string) => offer(phone).getByRole('button', { name })
/** What each of the three buttons says of itself. */
const state = (phone: Page) => offer(phone).locator('.state')
const done = (page: Page) => page.getByRole('list', { name: 'Actions' }).getByRole('listitem')
/** The score of a team in the side column of the main screen. */
const scoreOf = async (host: Page, team: string) =>
  Number(await host.locator('aside li').filter({ hasText: team }).locator('b').last().innerText())

/** Three teams of two: Ana and Alex, Bob and Bill, Cleo and Carl, whose phone is in English. */
async function threeTeams(browser: Browser, rounds: number, without: string[] = []) {
  const { host, code } = await openGame(browser, 'fr', rounds, [...otherKinds, ...without])
  const teams: Two[] = []
  for (const [name, first, second] of [
    [reds, 'Ana', 'Alex'],
    [blues, 'Bob', 'Bill'],
    [greens, 'Cleo', 'Carl'],
  ] as const) {
    const lang = second === 'Carl' ? 'en' : 'fr'
    const founder = await join(browser, 'fr', code, first)
    const mate = await join(browser, lang, code, second)
    await founder.getByLabel('Nom de l’équipe').fill(name)
    await button(founder, 'Créer l’équipe').click()
    await mate
      .getByRole('button', { name: `${lang === 'en' ? 'Join' : 'Rejoindre'} ${name}` })
      .click()
    await expect(mate.getByRole('heading', { name })).toBeVisible()
    teams.push([founder, mate])
  }
  await host.getByRole('button', { name: w.start }).click()
  await expect(host.locator('.big h1')).toBeVisible()
  return { host, teams: teams as [Two, Two, Two], phones: teams.flat() }
}

/** The admin gives points to a team, or to a lone player, that has none. */
async function give(host: Page, team: string, points: number, label?: string) {
  await add(host, team, points, label)
  await expect.poll(() => scoreOf(host, team)).toBe(points)
}
async function add(host: Page, team: string, points: number, label = 'Nom de l’équipe') {
  await button(host, 'Joueurs').click()
  const names = host.getByRole('dialog', { name: 'Joueurs' }).getByLabel(label)
  const values = () => names.evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value))
  // The line stays the same one when the ranking changes, not its position.
  const field = (await names.nth((await values()).indexOf(team)).elementHandle())!
  const line = (await field.evaluateHandle((e) => e.closest('li')!)).asElement()!
  for (let n = points / 25; n > 0; n--) await (await line.$('button:text-is("+25")'))!.click()
  await button(host, 'Fermer').click()
}

/** From an intro or a reveal to a question that can be answered. */
async function ask(host: Page, phones: Page[]) {
  await next(host)
  await expect(host.locator('h1.question:not(.small)')).toBeVisible()
  await next(host)
  for (const phone of phones) await expect(phone.locator('.pass')).toBeEnabled()
}
/** To the reveal of a question where nobody answers. */
async function passed(host: Page, phones: Page[]) {
  await ask(host, phones)
  await Promise.all(phones.map((phone) => phone.locator('.pass').click()))
  await revealed([host, ...phones])
}
async function revealed(screens: Page[]) {
  for (const screen of screens) await expect(screen.locator('.solution')).toBeVisible()
}

test('[ACTION-29] double, steal, and what every screen tells of it', async ({ browser }) => {
  test.slow()
  const { host, teams, phones } = await threeTeams(browser, 1)
  const [[ana, alex], [bob, bill], [cleo, carl]] = teams
  await give(host, reds, 200)
  await give(host, blues, 100)
  await give(host, greens, 50)
  await passed(host, phones)

  const french = (stake: number) => [
    new RegExp(`^Doubler\\s+Mise : ${stake}\\s+gain × 2$`),
    new RegExp(`^Voler\\s+Mise : ${stake}\\s+50\\s%\\sdu gain d’un adversaire devant, à condition de marquer$`),
    new RegExp(`^Bloquer\\s+Mise : ${stake}\\s+annule le gain d’un adversaire devant$`),
  ]
  const alone = [
    french(50)[0]!,
    /^Voler\s+Personne devant\s+50\s%/,
    /^Bloquer\s+Personne devant\s+annule/,
  ]
  for (const [phone, possible, actions] of [
    [ana, 1, alone],
    [alex, 1, alone],
    [bob, 3, french(40)],
    [bill, 3, french(40)],
    [cleo, 3, french(25)],
    [
      carl,
      3,
      [
        /^Double\s+Stake: 25\s+your gain × 2$/,
        /^Steal\s+Stake: 25\s+50% of the gain of an opponent ahead, if you score$/,
        /^Block\s+Stake: 25\s+cancels the gain of an opponent ahead$/,
      ],
    ],
  ] as const) {
    await expect(offer(phone).getByRole('button')).toHaveText([...actions])
    for (const [i, action] of (await offer(phone).getByRole('button').all()).entries()) {
      await expect(action).toBeEnabled({ enabled: i < possible })
    }
  }
  await shoot(bob, 'offer-390')
  await whole(bob, 'offer-fr')
  await whole(carl, 'offer-en')

  await choice(ana, 'Doubler').click()
  await choice(cleo, 'Voler').click()
  // Everybody ahead, and nobody else; the last button goes back without buying.
  await expect(offer(cleo).getByRole('button')).toHaveText([
    new RegExp(reds),
    new RegExp(blues),
    'Retour',
  ])
  await shoot(cleo, 'target-390')
  await whole(cleo, 'target-fr')
  await choice(cleo, 'Retour').click()
  await choice(bob, 'Voler').click()
  await expect(offer(bob).getByRole('button')).toHaveText([new RegExp(reds), 'Retour'])
  await choice(bob, reds).click()

  for (const phone of [ana, alex]) {
    await expect(bought(phone)).toContainText('Doubler')
    await expect(bought(phone)).toContainText('Mise : 50')
    await expect(bought(phone)).toContainText('par Ana')
  }
  for (const phone of [bob, bill]) {
    await expect(bought(phone)).toContainText('Voler')
    await expect(bought(phone)).toContainText(reds)
    await expect(bought(phone)).toContainText('Mise : 40')
    await expect(bought(phone)).toContainText('par Bob')
  }
  for (const phone of [ana, alex, bob, bill]) await expect(offer(phone)).toHaveCount(0)
  for (const phone of [cleo, carl]) await expect(bought(phone)).toHaveCount(0)
  await expect(done(host)).toHaveCount(0)
  await shoot(bill, 'bought-390')
  await whole(bill, 'bought-fr')

  await ask(host, phones)
  const names = [reds, blues, greens]
  const scores = () => Promise.all(names.map((name) => scoreOf(host, name)))
  expect(await scores()).toEqual([200, 100, 50])
  await Promise.all([
    ...[ana, alex, bob, bill].map((phone) => button(phone, 'Vrai').click()),
    ...[cleo, carl].map((phone) => phone.locator('.pass').click()),
  ])
  await revealed([host, ...phones])

  await expect(done(host)).toHaveCount(2)
  const doubling = done(host).filter({ hasText: 'double' })
  const stealing = done(host).filter({ hasText: 'vole' })
  await expect(doubling).toHaveText(new RegExp(`${reds} double son gain : \\+\\d+\\s+Mise : 50$`))
  await expect(stealing).toHaveText(new RegExp(`${blues} vole \\d+ à ${reds}\\s+Mise : 40$`))
  const gain = Number(/: \+(\d+)/.exec(await doubling.innerText())![1])
  const stolen = Number(/vole (\d+)/.exec(await stealing.innerText())![1])
  // A right answer: 50 points, up to 75 for the quickest one.
  expect(gain).toBeGreaterThanOrEqual(50)
  expect(gain).toBeLessThanOrEqual(75)
  // Half of a gain that was doubled first.
  expect(stolen).toBe((gain + gain) / 2)

  const after = await scores()
  const changes = [after[0]! - 200, after[1]! - 100, after[2]! - 50] as const
  expect(changes[0]).toBe(-50 + gain + gain - stolen)
  const own = changes[1] + 40 - stolen
  expect(own).toBeGreaterThanOrEqual(50)
  expect(own).toBeLessThanOrEqual(75)
  expect(changes[2]).toBe(0)

  const lines = [[/double son gain/, /vole/], [/vole/], []]
  for (const [i, pair] of teams.entries()) {
    const change = changes[i]! > 0 ? `+${changes[i]}` : `${changes[i]}`
    for (const phone of pair) {
      const team = phone === carl ? 'for the team' : 'pour l’équipe'
      await expect(phone.locator('.mates > b')).toHaveText(`${change} ${team}`)
      await expect(phone.locator('header')).toContainText(`${after[i]} pts`)
      await expect(done(phone)).toHaveCount(lines[i]!.length)
      for (const line of lines[i]!)
        await expect(done(phone).filter({ hasText: line })).toHaveCount(1)
    }
  }
  // The screens of the last question offer nothing any more.
  for (const phone of phones) await expect(phone.locator('.action')).toHaveCount(0)
  await shoot(ana, 'reveal-390')
  await whole(ana, 'reveal-actions-fr')
  await shoot(host, 'host-reveal-1280')
  await whole(host, 'host-reveal-actions-fr')
})

test('[ACTION-37] a double tap buys nothing', async ({ browser }) => {
  const { host, teams, phones } = await threeTeams(browser, 1)
  const cleo = teams[2][0]
  await give(host, reds, 100)
  await give(host, blues, 50)
  await give(host, greens, 25)
  await passed(host, phones)
  await expect(choice(cleo, 'Voler')).toBeEnabled()
  // Two taps at the same place, the second one as soon as the screen has changed.
  const second = await choice(cleo, 'Voler').evaluate(async (first: HTMLButtonElement) => {
    const { x, y, width, height } = first.getBoundingClientRect()
    first.click()
    await new Promise(requestAnimationFrame)
    const under = document.elementFromPoint(x + width / 2, y + height - 5)!.closest('button')!
    under.click()
    return under.innerText.trim()
  })
  expect(second).toBe(blues)
  await expect(choice(cleo, blues)).toBeEnabled()
  await expect(offer(cleo)).toContainText('Mise : 25')
  await expect(bought(cleo)).toHaveCount(0)
  await choice(cleo, blues).click()
  await expect(bought(cleo)).toContainText(blues)
})

test('[ACTION-30] a team too poor, the leader, a team already attacked', async ({ browser }) => {
  const { host, teams, phones } = await threeTeams(browser, 1)
  const [[ana, alex], [bob], [cleo]] = teams
  await give(host, reds, 200)
  await give(host, blues, 100)
  await passed(host, phones)

  for (const action of ['Doubler', 'Voler', 'Bloquer']) {
    await expect(choice(cleo, action)).toBeDisabled()
    await expect(choice(cleo, action)).toContainText('Il faut 25 points')
  }
  for (const phone of [ana, alex]) {
    await expect(choice(phone, 'Doubler')).toBeEnabled()
    for (const attack of ['Voler', 'Bloquer']) {
      await expect(choice(phone, attack)).toBeDisabled()
      await expect(choice(phone, attack)).toContainText('Personne devant')
    }
  }
  await shoot(cleo, 'too-poor-390')

  await give(host, greens, 50)
  await choice(bob, 'Voler').click()
  await choice(bob, reds).click()
  await expect(bought(bob)).toContainText(reds)
  await choice(cleo, 'Bloquer').click()
  await choice(cleo, reds).click()
  const refusal = cleo.getByRole('alert')
  await expect(refusal).toHaveText('Cet adversaire est déjà visé : il faut choisir autre chose.')
  await expect(refusal).toBeInViewport({ ratio: 1 })
  await expect(bought(cleo)).toHaveCount(0)
  await expect(offer(cleo)).toContainText('Mise : 25')
  await shoot(cleo, 'refused-390')

  await choice(cleo, 'Bloquer').click()
  await choice(cleo, blues).click()
  await expect(bought(cleo)).toContainText('Bloquer')
  await expect(bought(cleo)).toContainText(blues)
  await expect(bought(cleo)).toContainText('Mise : 25')
  await expect(refusal).toHaveCount(0)

  await passed(host, phones)
  await expect(done(host)).toHaveCount(2)
  const lost = (team: string) => done(host).filter({ hasText: new RegExp(`^\\s*${team}`) })
  await expect(lost(blues)).toHaveText(`${blues} essaie de voler ${reds} : raté Mise : 40`)
  await expect(lost(greens)).toHaveText(`${greens} bloque ${blues} pour rien Mise : 25`)
})

test('[ACTION-31] actions at the setup, then a game without them', async ({ browser, page }) => {
  await page.goto('/new')
  const teamGame = page.getByLabel('Jouer en équipes')
  const actions = page.getByLabel(setting)
  await expect(teamGame).toBeChecked()
  await expect(actions).toBeChecked()
  await teamGame.uncheck()
  await expect(actions).toBeVisible()
  await expect(actions).toBeChecked()
  await teamGame.check()
  await expect(actions).toBeChecked()
  await actions.uncheck()
  await expect(actions).not.toBeChecked()

  const { host, phones } = await threeTeams(browser, 1, [setting])
  await give(host, reds, 100)
  await give(host, blues, 50)
  await passed(host, phones)
  for (const phone of phones) {
    await expect(phone.locator('.mates')).toBeVisible()
    await expect(phone.locator('.action')).toHaveCount(0)
    await expect(phone.getByRole('button', { name: /Doubler|Voler|Bloquer|Steal/ })).toHaveCount(0)
  }
})

test('[ACTION-32] the free actions of the last team', async ({ browser }) => {
  const { host, teams, phones } = await threeTeams(browser, 3)
  const [[ana, alex], [bob, bill], [cleo, carl]] = teams
  await give(host, reds, 100)
  await give(host, blues, 50)
  await passed(host, phones)
  await passed(host, phones)
  await choice(ana, 'Doubler').click()
  await expect(bought(alex)).toContainText('par Ana')
  await next(host)

  const told = /^(Les trois actions de ton équipe sont de nouveau là|The three actions of your team are back)/
  for (const phone of phones) await expect(phone.locator('.huge')).toBeVisible()
  for (const phone of [cleo, carl]) await expect(phone.getByText(told)).toBeInViewport({ ratio: 1 })
  for (const phone of [ana, alex, bob, bill]) await expect(phone.getByText(told)).toHaveCount(0)
  await shoot(cleo, 'ranking-free-390')
  await whole(cleo, 'ranking-free-fr')

  for (const phone of [ana, alex]) await expect(bought(phone)).toContainText('Doubler')

  await cleo.locator('.risks button').first().click()
  await expect(cleo.locator('.risks')).toHaveCount(0)
  await next(host)
  await expect(host.locator('.big h1')).toBeVisible()
  for (const phone of [ana, alex]) await expect(bought(phone)).toContainText('Mise : 50')
  await passed(host, phones)
  for (const [phone, ...states] of [
    [ana, 'Déjà utilisée', 'Personne devant', 'Personne devant'],
    [alex, 'Déjà utilisée', 'Personne devant', 'Personne devant'],
    [bob, 'Mise : 40', 'Mise : 40', 'Mise : 40'],
    [bill, 'Mise : 40', 'Mise : 40', 'Mise : 40'],
    [cleo, 'Gratuit', 'Gratuit', 'Gratuit'],
    [carl, 'Free', 'Free', 'Free'],
  ] as const) {
    await expect(state(phone)).toHaveText([...states])
  }
  // Without a single point, the last team can buy.
  await expect(cleo.locator('header')).toContainText(/\D0 pts/)
  await shoot(cleo, 'offer-free-390')
  await choice(cleo, 'Bloquer').click()
  await choice(cleo, reds).click()
  await expect(bought(cleo)).toContainText('Gratuit')
  await expect(bought(carl)).toContainText('Free')

  await ask(host, phones)
  await button(ana, 'Vrai').click()
  await Promise.all(phones.filter((phone) => phone !== ana).map((p) => p.locator('.pass').click()))
  await revealed([host, ...phones])
  // 50 points and up to half as much for the speed, all of them blocked.
  await expect(done(host)).toHaveText(
    new RegExp(`^\\s*${greens} bloque ${reds} : −(5\\d|6\\d|7[0-5]) Gratuit$`),
  )
  expect(await scoreOf(host, reds)).toBe(50)
  await expect(state(cleo)).toHaveText(['Gratuit', 'Gratuit', 'Il faut 25 points'])
})

test('[ACTION-52] each button says its state', async ({ browser }) => {
  test.slow()
  const { host, teams, phones } = await threeTeams(browser, 2)
  const [[ana], [bob], [cleo, carl]] = teams
  await give(host, reds, 300)
  await give(host, blues, 200)
  await passed(host, phones)
  await choice(bob, 'Doubler').click()
  await expect(bought(bob)).toContainText('Mise : 40')
  await passed(host, phones)
  await next(host)
  await cleo.locator('.risks button').first().click()
  await next(host)
  await passed(host, phones)

  const look = async (phone: Page, states: string[], possible: number, name: string) => {
    await phone.setViewportSize({ width: 320, height: 568 })
    await expect(state(phone)).toHaveText(states)
    const all = offer(phone).getByRole('button')
    // The buttons that have just appeared cannot be tapped yet: a possible one is waited for.
    if (possible > 0) await expect(offer(phone).locator('button:enabled')).toHaveCount(possible)
    for (const button of await all.all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    }
    await whole(phone, name)
  }
  await look(bob, ['Déjà utilisée', 'Mise : 40', 'Mise : 40'], 2, 'states-used')
  await look(ana, ['Mise : 50', 'Personne devant', 'Personne devant'], 1, 'states-first')
  await look(cleo, ['Gratuit', 'Gratuit', 'Gratuit'], 3, 'states-free')
  await look(carl, ['Free', 'Free', 'Free'], 3, 'states-free-en')
})

test('[ACTION-43] one team and two lone players', async ({ browser }) => {
  test.slow()
  const { host, code } = await openGame(browser, 'fr', 1, otherKinds)
  const phones: Page[] = []
  for (const nick of ['Ana', 'Alex', 'Lou', 'Max']) phones.push(await join(browser, 'fr', code, nick))
  const [ana, alex, lou, max] = phones as [Page, Page, Page, Page]
  await ana.getByLabel('Nom de l’équipe').fill(reds)
  await button(ana, 'Créer l’équipe').click()
  await alex.getByRole('button', { name: `Rejoindre ${reds}` }).click()
  await expect(alex.getByRole('heading', { name: reds })).toBeVisible()
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await give(host, reds, 200)
  await give(host, 'Lou', 100, 'Renommer')
  await passed(host, phones)

  for (const [phone, price] of [
    [ana, 50],
    [alex, 50],
    [lou, 40],
    [max, 25],
  ] as const) {
    await expect(offer(phone).getByRole('heading', { name: title })).toBeInViewport({ ratio: 1 })
    await expect(state(phone).first()).toHaveText(phone === max ? 'Il faut 25 points' : `Mise : ${price}`)
    // Nothing between the result and the actions.
    await expect(phone.locator('.verdict + .action')).toHaveCount(1)
  }
  await expect(choice(max, 'Doubler')).toBeDisabled()
  await whole(lou, 'offer-alone')
  await whole(ana, 'offer-team')

  await choice(lou, 'Voler').click()
  await expect(offer(lou).getByRole('button')).toHaveText([new RegExp(reds), 'Retour'])
  await choice(lou, reds).click()
  await expect(bought(lou)).toContainText(`Voler ${reds}`)
  await expect(bought(lou)).toContainText('Mise : 40')
  await expect(bought(lou)).not.toContainText('par')
  await expect(offer(lou)).toHaveCount(0)

  await ask(host, phones)
  await button(ana, 'Vrai').click()
  await button(lou, 'Vrai').click()
  for (const phone of [alex, max]) await phone.locator('.pass').click()
  await revealed([host, ...phones])
  const told = new RegExp(`Lou vole \\d+ à ${reds}\\s+Mise : 40$`)
  for (const screen of [host, ana, alex, lou]) await expect(done(screen)).toHaveText(told)
  await expect(done(max)).toHaveCount(0)
  const change = (await scoreOf(host, 'Lou')) - 100
  await expect(lou.locator('.verdict p')).toHaveText(change > 0 ? `+${change}` : `${change}`)
  await whole(lou, 'reveal-alone')
})

test('[ACTION-44] thirty targets, and more actions than lines', async ({ browser }) => {
  test.slow()
  const { host, code } = await openGame(browser, 'fr', 1, otherKinds)
  const last = await join(browser, 'fr', code, 'Dernier')
  // The one that has stopped answering.
  let silent: object | null = null
  // Not from a page: a browser delays the connections opened in a burst.
  const crowd = Array.from({ length: 39 }, (_, i) => {
    const socket = new WebSocket(`${new URL(host.url()).origin.replace('http', 'ws')}/ws`)
    const say = (message: object) => socket.send(JSON.stringify(message))
    socket.onopen = () => {
      say({ type: 'hello', role: 'player', code })
      say({ type: 'join', nick: `JoueurFormidab${i + 1}` })
    }
    // Right at every question.
    let answered = 0
    socket.onmessage = ({ data }) => {
      const { view } = JSON.parse(String(data)) as { view?: PlayerView }
      if (view?.phase !== 'question' || view.question!.id === answered) return
      answered = view.question!.id
      if (silent === one) return
      say({ type: 'answer', question: answered, answer: { mode: 'bool', value: true }, seconds: 0 })
    }
    const one = { say, close: () => socket.close() }
    return one
  })
  await expect(host.getByText('40 joueurs')).toBeVisible()
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await passed(host, [last])
  await add(host, 'Dernier', 25, 'Renommer')
  await expect(last.locator('header')).toContainText(/\D25 pts/)

  await choice(last, 'Voler').click()
  const targets = offer(last).locator('.targets button')
  await expect(targets).toHaveCount(30)
  await whole(last, 'targets-many')
  for (const width of [320, 768, 1920]) {
    await last.setViewportSize({ width, height: 700 })
    const small = await targets.evaluateAll(
      (all) =>
        all
          .map((e) => e.getBoundingClientRect())
          .filter(({ width, height }) => Math.min(width, height) < 48).length,
    )
    expect(small, `at ${width}`).toBe(0)
  }

  for (const { say } of crowd.slice(0, 9)) say({ type: 'action', do: 'double', price: 50 })
  silent = crowd[8]!
  await passed(host, [last])
  await expect(done(host)).toHaveCount(9)
  await expect(done(host).filter({ hasText: 'double son gain' })).toHaveCount(8)
  await expect(done(host).last()).toHaveText('et 1 autre')
  // Its double was worth nothing: that is the one left out.
  await expect(done(host).filter({ hasText: /JoueurFormidab9\b/ })).toHaveCount(0)
  await whole(host, 'host-many-actions')
  for (const { close } of crowd) close()
})
