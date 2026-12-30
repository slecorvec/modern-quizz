import { expect, type Browser, type Page } from '@playwright/test'
import type { Kind } from '../shared/types.ts'
import {
  join,
  kindNames,
  openGame,
  smallAnswers,
  smallFits,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
} from './helpers.ts'

/** The rounds taken from television shows: avoid the intruder, this one or that one, the chain. */
const w = words.fr
const next = (host: Page) => host.getByRole('button', { name: w.next, exact: true }).click()
const button = (phone: Page, name: string) => phone.getByRole('button', { name, exact: true })
const send = (phone: Page) => phone.getByRole('button', { name: /^Envoyer/ })
const small = { width: 320, height: 568 }

/** One question in each round, and phases that wait for the admin. */
const server = (limits: Partial<Record<Kind, unknown>>) =>
  withServer({ library: smallLibrary(), rules: { phases: stillPhases, kinds: limits } })
const test = server({
  list: { questions: 1, limit: 60 },
  pair: { questions: 1, limit: 60 },
  chain: { limit: 60, each: 60 },
})
const short = server({
  list: { questions: 1, limit: 15 },
  chain: { limit: 4, each: 3 },
})

async function begin(browser: Browser, kind: Kind, nicks: string[]) {
  const { host, code } = await openGame(browser, 'fr', 1, [], [kind])
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, 'fr', code, nick))
  for (const phone of phones) await phone.setViewportSize(small)
  await host.getByRole('button', { name: w.start }).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames.fr[kind])
  return { host, phones }
}
async function unlock(host: Page, phones: Page[]) {
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  for (const phone of phones) await expect(button(phone, w.pass)).toBeEnabled()
}
const tapped = (phone: Page) => phone.locator('.picks [aria-pressed=true]')

short('[LIST-05] tap those that fit, send or let the time run out', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'list', ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  await next(host)
  await unlock(host, phones)
  await expect(host.locator('.items li')).toHaveCount(6)
  const all = await ana.locator('.picks button').allInnerTexts()
  expect(all.map((text) => text.trim()).toSorted()).toEqual([...smallFits, 'Léman'].toSorted())
  for (const one of await ana.locator('.picks button').all()) await expect(one).toBeInViewport({ ratio: 1 })

  await expect(send(ana)).toBeDisabled()
  for (const name of ['Loire', 'Seine', 'Rhône']) await button(ana, name).click()
  // The mark is read by nobody but seen by everybody.
  await expect(ana.locator('.picks i').filter({ hasText: '✓' })).toHaveCount(3)
  await button(ana, 'Seine').click()
  await expect(tapped(ana)).toHaveCount(2)
  await send(ana).click()
  await expect(ana.getByText(w.sent)).toBeVisible()

  for (const name of ['Meuse', 'Garonne']) await button(bob, name).click()
  await bob.reload()
  await expect(tapped(bob)).toHaveCount(2)
  for (const name of ['Meuse', 'Garonne']) {
    await expect(button(bob, name)).toHaveAttribute('aria-pressed', 'true')
  }

  await expect(host.locator('.solution')).toBeVisible({ timeout: 25_000 })
  for (const phone of [ana, bob]) {
    await expect(phone.locator('.verdict')).toContainText('En partie juste')
    await expect(phone.locator('.tapped li')).toHaveCount(2)
  }
  await expect(cleo.locator('.verdict')).toContainText('Pas de réponse')
  await expect(cleo.locator('.tapped')).toHaveCount(0)
})

test('[LIST-06] the reveal of a list', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'list', ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await next(host)
  await unlock(host, phones)
  await whole(ana, 'list-question')
  for (const name of smallFits) await button(ana, name).click()
  await send(ana).click()
  for (const name of ['Loire', 'Léman']) await button(bob, name).click()
  await send(bob).click()

  await expect(host.locator('.solution .intruder')).toHaveText('L’intrus : Léman')
  for (const name of smallFits) await expect(host.locator('.solution')).toContainText(name)
  const line = (name: string) => host.locator('.spread li').filter({ hasText: name })
  await expect(host.locator('.spread li')).toHaveCount(6)
  await expect(line('Loire')).toHaveText(/^✓\s*Loire\s*2$/)
  await expect(line('Meuse')).toHaveText(/^✓\s*Meuse\s*1$/)
  await expect(line('Léman')).toHaveText(/^✗\s*Léman\s*1$/)
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  await expect(ana.locator('.tapped')).not.toContainText('✗')
  await expect(ana.locator('.tapped li')).toHaveCount(5)
  await expect(bob.locator('.verdict')).toContainText('Raté')
  await expect(bob.locator('.tapped li').filter({ hasText: 'Loire' })).toContainText('✓')
  await expect(bob.locator('.tapped li').filter({ hasText: 'Léman' })).toContainText('✗')
  await whole(host, 'list-reveal-host')
  await whole(bob, 'list-reveal')
})

test('[PAIR-07] this one, that one or both, on the screens', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'pair', ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  for (const page of [host, ana]) await expect(page.getByText('Mer ou Montagne')).toBeVisible()
  await whole(host, 'pair-intro-host')
  await whole(ana, 'pair-intro')
  await next(host)
  await unlock(host, phones)
  await expect(ana.locator('.choices button')).toHaveText([/Mer$/, /Montagne$/, /Les deux$/])
  await expect(host.locator('.items li')).toHaveText([/Mer$/, /Montagne$/, /Les deux$/])
  for (const one of await ana.locator('.choices button').all()) {
    expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(76)
    await expect(one).toBeInViewport({ ratio: 1 })
  }
  await whole(host, 'pair-question-host')
  await whole(ana, 'pair-question')
  await button(ana, 'Les deux').click()
  await button(bob, 'Mer').click()

  await expect(host.locator('.solution')).toContainText('Les deux')
  await expect(host.locator('.spread li')).toHaveText([/Mer\s*1$/, /Montagne\s*0$/, /Les deux\s*1$/])
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  await expect(bob.locator('.solution')).toContainText('Les deux')
  await expect(bob.locator('.reveal')).toContainText('Ta réponse : Mer')
  await whole(host, 'pair-reveal-host')
  await whole(bob, 'pair-reveal')
})

const field = (phone: Page) => phone.getByRole('textbox')
async function type(phone: Page, answers: string[]) {
  for (const answer of answers) {
    await field(phone).fill(answer)
    await field(phone).press('Enter')
  }
}

short('[CHAIN-06] follow the questions, then type the answers', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'chain', ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await next(host)
  for (let n = 1; n <= 6; n++) {
    for (const page of [host, ana]) {
      await expect(page.locator('.step')).toHaveText(`Question facile ${n} ?`)
    }
    await expect(field(ana)).toHaveCount(0)
  }
  for (const phone of phones) await expect(field(phone)).toBeVisible()
  for (const page of [host, ana]) await expect(page.locator('#app')).not.toContainText('Question facile')

  const before = button(ana, 'Avant')
  await expect(before).toBeDisabled()
  await type(ana, ['Danube', 'Vénus', 'Bleu'])
  await expect(ana.getByText('Réponse 4 sur 6')).toBeVisible()
  await before.click()
  await before.click()
  await expect(field(ana)).toHaveValue('Vénus')
  await type(ana, ['Mars', 'Bleu', 'Quatre', 'Lundi', 'Rome'])
  await expect(ana.getByText(w.sent)).toBeVisible()

  await type(bob, ['Danube', 'Mars'])
  await bob.reload()
  await expect(bob.getByText('Réponse 3 sur 6')).toBeVisible()
  await expect(bob.locator('form ol li').first()).toContainText('Danube')

  await expect(host.locator('.solution')).toBeVisible({ timeout: 35_000 })
  await expect(ana.locator('.solution')).toContainText('5/6 bien placés')
  await expect(bob.locator('.solution')).toContainText('2/6 bien placés')
})

test('[CHAIN-07] the reveal of a chain', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'chain', ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await next(host)
  await expect(ana.locator('.step')).toBeVisible()
  await whole(host, 'chain-reading-host')
  await whole(ana, 'chain-reading')
  await unlock(host, phones)
  await type(ana, smallAnswers.slice(0, 5))
  await whole(host, 'chain-typing-host')
  await whole(ana, 'chain-typing')
  await type(ana, ['Paris'])
  await type(bob, ['Danube', 'Vénus', 'Bleu', 'Quatre', 'Lundi', 'Paris'])

  const lines = (page: Page) => page.locator('.solution .found li')
  await expect(lines(host)).toHaveText(
    smallAnswers
      .slice(0, 6)
      .map((answer, i) => new RegExp(`Question facile ${i + 1} \\?\\s*${answer}\\s*trouvée par ${i === 1 ? 1 : 2}$`)),
  )
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  await expect(ana.locator('.solution')).toContainText('6/6 bien placés')
  await expect(bob.locator('.verdict')).toContainText('En partie juste')
  await expect(lines(bob).nth(1)).toHaveText(/^✗.*Question facile 2 \?\s*Mars\s*\(Vénus\)\s*$/)
  await expect(lines(bob).nth(2)).toHaveText(/^✓.*Question facile 3 \?\s*Bleu\s*$/)
  await whole(host, 'chain-reveal-host')
  await whole(bob, 'chain-reveal')
})

test('[CHAIN-15] the rules of the three rounds', async ({ browser }) => {
  const read = async (without: string[], kinds: Kind[]) => {
    const { code } = await openGame(browser, 'fr', 1, without, kinds)
    const visitor = await browser.newPage({ locale: 'fr-FR', viewport: small })
    await visitor.goto(`/${code}`)
    await expect(visitor.locator('.rules')).toBeVisible()
    await whole(visitor, `rules-${kinds.length}`)
    return (await visitor.locator('.rules').innerText()).replace(/\s+/g, ' ')
  }
  const [list, pair, chain] = (['list', 'pair', 'chain'] as const).map((kind) => `« ${kindNames.fr[kind]} »`)
  const all = await read([], ['list', 'pair', 'chain'])
  for (const said of [
    `jusqu’à 50 % de points en plus. Pas de bonus dans ${chain}.`,
    `Se tromper coûte 25 points dans ${list} et ${pair}.`,
    `Chaque erreur enlève 25 % du gain dans ${list}.`,
    `Une réponse pour l’équipe dans ${pair} :`,
    'la meilleure réponse de l’équipe compte pour tous',
  ]) {
    expect(all).toContain(said)
  }
  expect(await read(['Jouer en équipes'], ['chain'])).not.toMatch(/vitesse|tromper|équipe/)
})
