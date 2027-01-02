import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import {
  join,
  lowContrast,
  openGame,
  realLibrary,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
  type Lang,
} from './helpers.ts'

/** Rounds of one statement, all true, and phases that wait for the admin. */
const rules = {
  phases: stillPhases,
  kinds: { truefalse: { questions: 1, limit: 600 }, risk: { limit: 600 } },
  duel: { choice: 600 },
}
const test = withServer({ library: smallLibrary(['fr', 'en']), rules })

/** The four same choices, below the longest question of the packs, in any language. */
function longest(): Library {
  const text = realLibrary()
    .packs.flatMap(({ questions }) => Object.values(questions).flat())
    .filter(({ type }) => type === 'choice')
    .reduce((long, one) => (one.text.length > long.length ? one.text : long), '')
  const { themes, packs } = smallLibrary()
  const fr = packs[0]!.questions['fr']!.map((one) => (one.type === 'choice' ? { ...one, text } : one))
  return new Library(themes, [{ ...packs[0]!, questions: { fr } }])
}
const long = withServer({ library: longest(), rules })
const w = words.fr
const small = { width: 320, height: 568 }
const button = (page: Page | Locator, name: string) => page.getByRole('button', { name, exact: true })
const status = (page: Page, text: string | RegExp) => page.getByRole('status').filter({ hasText: text })

/** On both screens, in both modes. */
async function readable(...pages: Page[]) {
  for (const page of pages) {
    // A finger goes through the theme of the header: the measure must not.
    await page.addStyleTag({ content: '.own-theme { pointer-events: auto !important }' })
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      expect(await page.evaluate(lowContrast), colorScheme).toEqual([])
    }
  }
}
/** The main screen of a television shows it all. */
async function still(host: Page) {
  await host.setViewportSize({ width: 1920, height: 1080 })
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
}
/** The four choices, as they are on the smallest phone: all there, high enough for a finger. */
async function reachable(phone: Page) {
  const boxes = await phone.locator('.choice').evaluateAll((all) =>
    all.map((one) => {
      const { top, bottom, height } = one.getBoundingClientRect()
      return top >= 0 && bottom <= innerHeight && height >= 48
    }),
  )
  expect(boxes).toEqual([true, true, true, true])
}

async function open(browser: Browser, lang: Lang, without: string[] = []) {
  const game = await openGame(browser, lang, 2, without, ['truefalse'], undefined, true, false, true)
  await game.host.emulateMedia({ reducedMotion: 'reduce' })
  return game
}
/** Up to the reveal of the only question of the first round, answered by those who are said to be right. */
async function first(host: Page, lang: Lang, phones: Page[], right: Page[]) {
  const next = () => button(host, words[lang].next).click()
  await button(host, words[lang].start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await next()
  await expect(host.locator('h1.question')).toBeVisible()
  await next()
  for (const phone of phones) {
    const yes = lang === 'fr' ? 'Vrai' : 'True'
    await button(phone, right.includes(phone) ? yes : words[lang].pass).click()
  }
  await expect(host.locator('.solution')).toBeVisible()
}

test('[DUEL-23] a duel in French, from the button to its winner', async ({ browser }) => {
  test.setTimeout(120_000)
  const { host, code } = await open(browser, 'fr', ['Jouer en équipes', 'Actions entre joueurs'])
  const phones: Page[] = []
  for (const nick of ['Anastasia-Louise', 'Bob', 'Cleo']) {
    const phone = await join(browser, 'fr', code, nick)
    await phone.setViewportSize(small)
    phones.push(phone)
  }
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  const next = () => button(host, w.next).click()
  await first(host, 'fr', phones, [bob, cleo])
  await next()

  // The ranking: only the last one has the button.
  await expect(button(ana, 'Lancer un duel')).toBeVisible()
  const advantages = ana.locator('.card').filter({ hasText: 'tes avantages' })
  await expect(button(advantages, 'Lancer un duel')).toBeVisible()
  const top = async (one: Locator) => (await one.boundingBox())!.y
  expect(await top(button(ana, 'Lancer un duel'))).toBeLessThan(await top(ana.locator('.huge')))
  for (const phone of [bob, cleo]) {
    await expect(phone.locator('.huge')).toBeVisible()
    await expect(button(phone, 'Lancer un duel')).toHaveCount(0)
  }
  await whole(ana, 'duel-offer-phone')
  await button(ana, 'Lancer un duel').click()
  const list = ana.getByRole('dialog', { name: 'Contre qui ?' })
  await expect(list).toContainText('le premier de vous deux qui trouve gagne 200 points')
  await expect(list.getByRole('button')).toHaveCount(3)
  await whole(ana, 'duel-list-phone')
  await readable(ana)
  await list.getByRole('button', { name: 'Bob' }).click()
  await expect(list).toHaveCount(0)
  const asked = 'Anastasia-Louise défie Bob en duel'
  for (const page of [host, ...phones]) await expect(page.getByText(asked)).toBeVisible()
  await still(host)
  await whole(host, 'duel-ranking-host')
  await next()

  // The intro: the one who asked for it chooses.
  for (const page of [host, bob, cleo]) {
    await expect(page.getByText('Anastasia-Louise choisit le thème')).toBeVisible()
  }
  await expect(ana.getByRole('heading', { name: 'Choisis le thème du duel' })).toBeVisible()
  await expect(ana.locator('.risks button')).toHaveCount(3)
  await expect(bob.locator('.risks button')).toHaveCount(0)
  await expect(host.locator('main .duel')).toContainText('Anastasia-Louise')
  // The time to choose, not that of any intro.
  await expect(host.locator('.timer')).toContainText(/5\d\d|600/)
  await still(host)
  await whole(host, 'duel-choice-host')
  await whole(ana, 'duel-choice-phone')
  await whole(bob, 'duel-chosen-for-phone')
  await readable(host, ana, bob)
  const theme = await ana.locator('.risks button').first().innerText()
  await ana.locator('.risks button').first().click()
  for (const page of [host, ...phones]) {
    await expect(page.getByText('choisit le thème')).toHaveCount(0)
    await expect(page.locator('header').getByText(theme)).toBeVisible()
    await expect(page.locator('header').getByText('Duel', { exact: true })).toBeVisible()
  }
  await whole(host, 'duel-intro-host')
  await whole(cleo, 'duel-intro-phone')
  await next()

  // The question.
  await expect(host.locator('h1.question')).toBeVisible()
  await expect(host.locator('main .duel')).toContainText('Bob')
  await next()
  for (const phone of phones) await expect(phone.locator('.choice').first()).toBeEnabled()
  for (const phone of [ana, bob]) {
    await expect(phone.getByText('Tu joues le duel : 200 points pour le premier qui trouve.')).toBeVisible()
  }
  await expect(cleo.getByText('Tu joues pour les points normaux, sans risque.')).toBeVisible()
  for (const phone of phones) await reachable(phone)
  await expect(host.locator('.items li')).toHaveCount(4)
  await expect(host.locator('main .duel')).not.toContainText('A répondu')
  await button(ana, 'Rhin').click()
  await expect(host.locator('main .duel .side').first()).toContainText('A répondu')
  await expect(host.locator('main .duel .side').last()).not.toContainText('A répondu')
  await expect(cleo.locator('.duel')).toHaveCount(0)
  await still(host)
  await whole(host, 'duel-question-host')
  await whole(cleo, 'duel-question-phone')
  await readable(host, cleo)
  await button(bob, 'Danube').click()
  await button(cleo, 'Danube').click()

  // The reveal.
  await expect(host.locator('.solution')).toBeVisible()
  await expect(host.locator('main .duel .side').last()).toContainText('Gagne le duel')
  await expect(host.locator('main .duel .side').first()).not.toContainText('Gagne le duel')
  await expect(status(bob, 'Tu gagnes le duel !')).toBeVisible()
  await expect(bob.locator('.verdict')).toContainText('+200')
  for (const phone of [ana, cleo]) await expect(status(phone, 'Bob gagne le duel')).toBeVisible()
  await still(host)
  await whole(host, 'duel-reveal-host')
  await whole(bob, 'duel-reveal-phone')
  await readable(host, ana, bob)
  await next()
  await expect(host.locator('header')).toContainText('Manche 2/2')
  await expect(host.locator('main .duel')).toHaveCount(0)
  await button(host, 'Arrêter').click()
  await button(host, 'Oui').click()
  await expect(host.locator('.figures')).toContainText('1 duel')
  await expect(ana.locator('dl')).toContainText(/Duels\s*1 perdu/)
  await expect(bob.locator('dl')).toContainText(/Duels\s*1 gagné/)
  await expect(cleo.locator('dl')).not.toContainText('Duels')
})

test('[DUEL-24] in English, in teams, with an action bought before', async ({ browser }) => {
  test.setTimeout(120_000)
  const { host, code } = await open(browser, 'en')
  const phones: Page[] = []
  const [reds, blues] = ['RedsMagnificents', 'BluesFantastical']
  for (const [team, founder, other] of [
    [reds, 'Ana', 'Abe'],
    [blues, 'Bob', 'Bea'],
  ] as const) {
    const one = await join(browser, 'en', code, founder)
    const two = await join(browser, 'en', code, other)
    await one.getByLabel('Team name').fill(team)
    await one.getByRole('button', { name: 'Create the team' }).click()
    await two.getByRole('button', { name: `Join ${team}` }).click()
    await expect(two.getByRole('heading', { name: team })).toBeVisible()
    phones.push(one, two)
  }
  for (const phone of phones) await phone.setViewportSize(small)
  const [ana, abe, bob, bea] = phones as [Page, Page, Page, Page]
  const next = () => button(host, words.en.next).click()
  await first(host, 'en', phones, [bob, bea])

  // An action during the last reveal of the round, before the ranking and the duel.
  const own = (phone: Page) => phone.locator('.action')
  const none = 'No effect during a duel.'
  await expect(own(bob)).toContainText(none)
  await own(bob).getByRole('button', { name: /^Double/ }).click()
  await expect(own(bea).filter({ hasText: 'by Bob' })).toContainText(none)
  await next()
  await button(abe, 'Ask for a duel').click()
  const list = abe.getByRole('dialog', { name: 'Against whom?' })
  await expect(list).toContainText('the first team that is right wins 200 points')
  await list.getByRole('button', { name: blues }).click()
  for (const page of [host, ...phones]) {
    await expect(page.getByText(`${reds} challenges ${blues} to a duel`)).toBeVisible()
  }
  await expect(button(ana, 'Ask for a duel')).toHaveCount(0)
  await expect(own(bob)).toContainText(none)
  await next()
  await expect(own(bob)).toContainText(none)
  for (const phone of [ana, abe]) {
    await expect(phone.getByRole('heading', { name: 'Choose the theme of the duel' })).toBeVisible()
  }
  await still(host)
  await whole(host, 'duel-teams-choice-host')
  await whole(ana, 'duel-teams-choice-phone')
  await abe.locator('.risks button').last().click()
  await expect(ana.locator('.risks')).toHaveCount(0)
  await next()
  await expect(host.locator('h1.question')).toBeVisible()
  await next()
  await expect(ana.locator('.choice').first()).toBeEnabled()
  await expect(ana.getByText('Your team plays the duel: 200 points')).toBeVisible()
  for (const phone of phones) {
    await expect(phone.getByText('One answer for the team: the most voted one')).toBeVisible()
  }
  await reachable(ana)
  await button(ana, 'Danube').click()
  // Not the whole team yet.
  await expect(host.getByText('1/4 answers')).toBeVisible()
  await expect(host.locator('main .duel')).not.toContainText('Has answered')
  await button(abe, 'Rhin').click()
  await expect(host.locator('main .duel .side').first()).toContainText('Has answered')
  await still(host)
  await whole(host, 'duel-teams-question-host')
  await button(bob, 'Danube').click()
  await button(bea, 'Danube').click()
  await expect(host.locator('.solution')).toBeVisible()
  for (const phone of [ana, abe]) await expect(status(phone, 'Your team wins the duel!')).toBeVisible()
  await expect(status(bob, `${reds} wins the duel`)).toBeVisible()
  // One vote each: the first one decides.
  await expect(abe.locator('.mates')).toContainText('+200')
  await expect(abe.locator('.decided')).toContainText('The team answered : Danube')
  await expect(abe.locator('.decided')).toContainText('Your answer : Rhin')
  // Still there, for the next question.
  await expect(own(bob).filter({ hasText: 'For the next question' })).toBeVisible()
  await expect(own(bob)).not.toContainText(none)
  await still(host)
  await whole(host, 'duel-teams-reveal-host')
  await whole(ana, 'duel-teams-reveal-phone')
  await readable(ana, bob)
})

long('[DUEL-28] a team gives one answer in a duel, on every phone', async ({ browser }) => {
  long.setTimeout(120_000)
  const { host, code } = await open(browser, 'fr')
  const visitor = await browser.newPage({ locale: 'fr-FR', viewport: small })
  await visitor.goto(`/${code}`)
  const told = 'un duel que ton équipe joue : la plus votée'
  await expect(visitor.locator('.rules')).toContainText(told)
  await whole(visitor, 'duel-vote-rules-phone')
  const [reds, blues] = ['Les Rouges', 'Les Bleus']
  const phones: Page[] = []
  for (const [nick, team, founds] of [
    ['Ana', reds, true],
    ['Abe', reds, false],
    ['Alf', reds, false],
    ['Bob', null, false],
    ['Cleo', blues, true],
    ['Cid', blues, false],
  ] as const) {
    const phone = await join(browser, 'fr', code, nick)
    await phone.setViewportSize(small)
    phones.push(phone)
    if (!team) continue
    if (founds) {
      await phone.getByRole('textbox').fill(team)
      await phone.getByRole('textbox').press('Enter')
    } else await phone.getByRole('button', { name: team }).click()
    await expect(phone.getByRole('heading', { name: team })).toBeVisible()
  }
  const [ana, abe, alf, bob, cleo, cid] = phones as [Page, Page, Page, Page, Page, Page]
  const team = [ana, abe, alf]
  const next = () => button(host, w.next).click()
  await first(host, 'fr', phones, [bob, cleo, cid])
  await next()
  await button(ana, 'Lancer un duel').click()
  await ana.getByRole('dialog').getByRole('button', { name: 'Bob' }).click()
  await next()
  await alf.locator('.risks button').first().click()
  await expect(ana.locator('.risks')).toHaveCount(0)
  await next()
  await expect(host.locator('h1.question')).toBeVisible()
  await next()

  const once = 'Une réponse pour l’équipe : la plus votée, le premier vote départage.'
  for (const phone of phones) await expect(phone.locator('.choice').first()).toBeEnabled()
  for (const phone of team) await expect(phone.getByText(once)).toBeVisible()
  for (const phone of [bob, cleo, cid]) await expect(phone.getByText(once)).toHaveCount(0)
  await whole(ana, 'duel-vote-phone')
  for (const phone of phones) {
    await reachable(phone)
    await phone.setViewportSize({ width: 568, height: 320 })
    await reachable(phone)
    await phone.setViewportSize(small)
  }

  const mate = (nick: string) => ana.locator('.fellows li', { hasText: nick })
  await button(ana, 'Danube').click()
  await expect(mate('Abe')).toContainText('en attente')
  await button(abe, 'Rhin').click()
  await expect(mate('Abe')).toContainText('Rhin')
  await whole(ana, 'duel-votes-phone')
  await button(alf, 'Rhin').click()
  for (const phone of [bob, cleo, cid]) await button(phone, w.pass).click()

  await expect(host.locator('.solution')).toBeVisible()
  for (const phone of team) {
    await expect(phone.locator('.verdict')).toContainText('Raté')
    await expect(phone.locator('.decided')).toContainText('L’équipe a répondu : Rhin')
  }
  await expect(ana.locator('.decided')).toContainText('Ta réponse : Danube')
  await expect(alf.locator('.decided')).toContainText('Ta réponse : Rhin')
  for (const phone of [bob, cleo]) await expect(phone.locator('.decided')).toHaveCount(0)
  for (const phone of phones) await expect(status(phone, 'Personne ne gagne le duel')).toBeVisible()
  await whole(ana, 'duel-vote-reveal-phone')
  await readable(ana)
})

test('[DUEL-25] the setting, and the rules that the players read', async ({ browser }) => {
  for (const on of [true, false]) {
    const page = await browser.newPage({ locale: 'fr-FR', viewport: { width: 1600, height: 760 } })
    await page.goto('/new')
    const box = page.getByLabel(w.duels, { exact: true })
    await expect(box).toBeChecked()
    await expect(page.locator('label', { has: box })).toHaveAttribute('data-tip', /pas comptés dans la durée/)
    const duration = () => page.getByText(/Environ \d+ min/).innerText()
    await page.getByLabel(w.games).uncheck()
    const before = await duration()
    await box.uncheck()
    expect(await duration()).toBe(before)
    await box.setChecked(on)
    await page.getByRole('button', { name: w.create }).click()
    await page.waitForURL(/\/host\/[A-Z]{4}$/)
    const visitor = await browser.newPage({ locale: 'fr-FR', viewport: small })
    await visitor.goto(`/${page.url().slice(-4)}`)
    const rules = visitor.locator('.rules')
    await expect(rules).toContainText('Le dernier du classement')
    if (on) {
      await expect(rules).toContainText('Un duel pour le dernier : après chaque manche, il peut défier quelqu’un devant lui')
      await expect(rules).toContainText('gagne 200 points')
      await expect(rules).toContainText('Pendant un duel, une action attend la question d’après')
      await whole(visitor, 'duel-rules-phone')
    } else await expect(rules).not.toContainText(/duel/i)
  }
})
