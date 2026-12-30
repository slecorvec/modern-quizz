import { expect, type Browser, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Kind } from '../shared/types.ts'
import {
  fits,
  join,
  kindNames,
  openGame,
  realLibrary,
  shoot,
  smallLibrary,
  stillPhases,
  withServer,
  words,
} from './helpers.ts'

const rules = { phases: stillPhases, kinds: { ladder: { questions: 5, limit: 60 }, truefalse: { limit: 60 } } }
const test = withServer({ library: smallLibrary(), rules })

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
const choice = (page: Page, label: string) => page.locator('.choice', { hasText: label })
const once = 'Une réponse pour l’équipe : la majorité gagne, le premier vote départage.'

/** Ana, Bob and Cleo in a team, Dan alone, on small phones, at the first question of a round. */
async function begin(browser: Browser, kind: Kind) {
  const { host, code } = await openGame(browser, 'fr', 1, [], [kind])
  const phones: Page[] = []
  for (const nick of ['Ana', 'Bob', 'Cleo', 'Dan']) {
    const phone = await join(browser, 'fr', code, nick)
    await phone.setViewportSize({ width: 320, height: 568 })
    phones.push(phone)
    if (nick === 'Ana') {
      await phone.getByRole('textbox').fill('Les Rouges')
      await phone.getByRole('textbox').press('Enter')
    } else if (nick !== 'Dan') await button(phone, 'Les Rouges').click()
  }
  await button(host, words.fr.start).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames.fr[kind])
  await button(host, words.fr.next).first().click()
  await expect(host.locator('h1.question')).toBeVisible()
  await button(host, words.fr.next).first().click()
  for (const phone of phones) await expect(phone.locator('.choice:enabled').first()).toBeVisible()
  return { host, phones: phones as [Page, Page, Page, Page] }
}
const mate = (phone: Page, nick: string) => phone.locator('.fellows li', { hasText: nick })

test('[VOTE-11] one answer for the team, on every screen', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'truefalse')
  const [ana, bob, cleo, dan] = phones
  for (const phone of [ana, bob, cleo]) await expect(phone.getByText(once)).toBeVisible()
  await expect(dan.getByText(once)).toHaveCount(0)
  await fits(ana, 'vote-question')

  await choice(dan, 'Vrai').click()
  await choice(ana, 'Vrai').click()
  await expect(mate(ana, 'Bob')).toContainText('en attente')
  await choice(bob, 'Faux').click()
  await expect(mate(ana, 'Bob')).toContainText('Faux')
  await expect(mate(bob, 'Ana')).toContainText('Vrai')
  await expect(cleo.locator('.fellows')).toHaveCount(0)
  await fits(ana, 'vote-given')
  await choice(cleo, 'Faux').click()

  for (const phone of [ana, bob, cleo]) {
    await expect(phone.locator('.verdict')).toContainText('Raté')
    await expect(phone.locator('.decided')).toContainText('L’équipe a répondu : Faux')
  }
  await expect(ana.locator('.decided')).toContainText('Ta réponse : Vrai')
  await expect(bob.locator('.decided')).toContainText('Ta réponse : Faux')
  await expect(dan.locator('.verdict')).toContainText('Bonne réponse')
  await expect(dan.locator('.decided')).toHaveCount(0)
  await expect(dan.getByText('Ta réponse : Vrai')).toBeVisible()
  await expect(host.locator('.teams-said li')).toHaveText([/✗\s+Les Rouges\s+Faux/])
  await expect(host.locator('.spread li').nth(0)).toContainText('2')
  await fits(ana, 'vote-reveal')
  await fits(host, 'vote-reveal-host')
})

test('[LADDER-45] a team votes on the rising ladder', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'ladder')
  const [ana, bob, cleo, dan] = phones
  for (const phone of [ana, bob, cleo]) {
    await expect(phone.getByText(once)).toBeVisible()
    await expect(phone.locator('.lifelines button:enabled')).toHaveCount(3)
    await expect(button(phone, 'On arrête avec 0 pts')).toBeEnabled()
    await expect(button(phone, words.fr.pass)).toBeEnabled()
  }
  await expect(dan.getByText(once)).toHaveCount(0)
  await expect(button(dan, words.fr.pass)).toHaveCount(0)
  await fits(ana, 'ladder-vote')

  await choice(dan, 'Danube').click()
  // One of the two that the 50:50 removes: it keeps "Rhin", the first of the wrong ones.
  await choice(ana, 'Elbe').click()
  await expect(mate(ana, 'Bob')).toContainText('en attente')
  await button(bob, '50:50').click()
  await expect(ana.getByText('Le 50:50 a retiré ton choix : vote encore.')).toBeVisible()
  await expect(bob.getByText('Le 50:50 a retiré ton choix')).toHaveCount(0)
  for (const phone of [ana, bob, cleo]) await expect(phone.locator('.choice:visible')).toHaveCount(2)
  await fits(ana, 'ladder-vote-again')
  await choice(ana, 'Danube').click()

  await button(bob, 'On arrête avec 0 pts').click()
  await shoot(bob, 'ladder-vote-stop')
  await button(bob, 'Sûr ? Je vote l’arrêt').click()
  await expect(mate(ana, 'Bob')).toContainText('on arrête')
  await expect(mate(bob, 'Ana')).toContainText('Danube')
  await button(cleo, words.fr.pass).click()

  for (const phone of [ana, bob, cleo]) {
    await expect(phone.locator('.verdict')).toContainText('Bonne réponse')
    await expect(phone.locator('.decided')).toContainText('L’équipe a répondu : Danube')
  }
  await expect(bob.locator('.decided')).toContainText('Ta réponse : on arrête')
  await expect(cleo.locator('.decided')).not.toContainText('Ta réponse')
  await expect(host.locator('.fallen')).toHaveCount(0)
  await fits(bob, 'ladder-vote-reveal')
})

/** The longest statement of the packs. */
function longest(): Library {
  const { themes, packs } = realLibrary()
  const [first] = packs
    .flatMap(({ questions }) => questions['fr'] ?? [])
    .filter(({ type }) => type === 'truefalse')
    .sort((a, b) => b.text.length - a.text.length)
  return new Library(themes, [{ ...packs[0]!, questions: { fr: [first!, { ...first!, key: 'again' }] } }])
}
const real = withServer({ library: longest(), rules })

real('[UI-02] a team in true or false, on a small phone', async ({ browser }) => {
  const { phones } = await begin(browser, 'truefalse')
  for (const [width, height] of [[320, 568], [568, 320]] as const) {
    await phones[0].setViewportSize({ width, height })
    await shoot(phones[0], `vote-reach-${width}`)
    for (const label of ['Vrai', 'Faux']) {
      await expect(choice(phones[0], label)).toBeInViewport({ ratio: 1 })
    }
  }
})
