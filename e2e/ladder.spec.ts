import { expect, type Browser, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import {
  join,
  kindNames,
  openGame,
  realLibrary,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
  type Lang,
} from './helpers.ts'

const rules = { phases: stillPhases, kinds: { ladder: { questions: 5, limit: 60 } } }
const test = withServer({ library: smallLibrary(), rules })

const next = (host: Page, lang: Lang = 'fr') =>
  host.getByRole('button', { name: words[lang].next, exact: true }).click()
const choice = (page: Page, label: string) => page.locator('.choice', { hasText: label })
const lifeline = (phone: Page, name: string) => phone.getByRole('button', { name, exact: true })

async function begin(browser: Browser, nicks: string[], lang: Lang = 'fr', team?: number) {
  const { host, code } = await openGame(browser, lang, 1, [], ['ladder'])
  const phones: Page[] = []
  for (const [i, nick] of nicks.entries()) {
    const phone = await join(browser, lang, code, nick)
    phones.push(phone)
    if (team && i === 0) {
      await phone.getByRole('textbox').fill('Les Rouges')
      await phone.getByRole('textbox').press('Enter')
    } else if (team && i < team) {
      await phone.getByRole('button', { name: 'Les Rouges' }).click()
    }
  }
  await host.getByRole('button', { name: words[lang].start }).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames[lang].ladder)
  return { host, phones }
}
async function unlock(host: Page, phones: Page[], lang: Lang = 'fr') {
  await next(host, lang)
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host, lang)
  for (const phone of phones) await expect(phone.locator('.choice:enabled').first()).toBeVisible()
}

test('[LADDER-29] three lifelines, one who climbs and one who stops', async ({ browser }) => {
  const { host, phones } = await begin(browser, ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  for (const label of ['Danube', 'Rhin', 'Elbe', 'Oder']) {
    await expect(host.locator('.items li', { hasText: label })).toBeVisible()
    for (const phone of phones) await expect(choice(phone, label)).toBeVisible()
  }
  await expect(host.locator('.ladder li')).toHaveCount(5)
  await expect(host.locator('.ladder')).toContainText('Pour 50 points')
  await expect(host.locator('.ladder')).toContainText('2 encore en course')

  await lifeline(ana, 'Coup d’œil').click()
  await ana.getByRole('dialog').getByRole('button', { name: 'Bob' }).click()
  await expect(ana.getByText('Bob n’a pas encore répondu')).toBeVisible()
  await lifeline(ana, 'La salle').click()
  await expect(ana.getByText('La salle : 0/1 réponses')).toBeVisible()
  await lifeline(ana, '50:50').click()
  await expect(ana.locator('.choice:visible')).toHaveCount(2)
  for (const name of ['Coup d’œil', 'La salle', '50:50']) await expect(lifeline(ana, name)).toBeDisabled()
  await expect(bob.locator('.choice:visible')).toHaveCount(4)

  await choice(bob, 'Danube').click()
  await expect(ana.getByText(/^Bob : [A-D]$/)).toBeVisible()
  await expect(choice(ana, 'Danube')).toContainText('100 %')
  await expect(ana.getByText('La salle : 1/1 réponses')).toBeVisible()
  await choice(ana, 'Danube').click()
  for (const phone of phones) {
    await expect(phone.locator('.verdict')).toContainText('Bonne réponse')
    await expect(phone.getByText('Tu continues : 50 pts en poche')).toBeVisible()
  }

  await unlock(host, phones)
  for (const name of ['Coup d’œil', 'La salle', '50:50']) await expect(lifeline(ana, name)).toBeDisabled()
  await expect(lifeline(bob, '50:50')).toBeEnabled()
  // Two taps: it is final.
  await bob.getByRole('button', { name: 'Je m’arrête avec 50 pts' }).click()
  await bob.getByRole('button', { name: 'Sûr ? Je garde 50 pts et je m’arrête' }).click()
  await expect(bob.getByText('Tu t’arrêtes')).toBeVisible()
  await choice(ana, 'Danube').click()
  await expect(ana.getByText('Tu continues : 100 pts en poche')).toBeVisible()
  await expect(bob.getByText('Tu quittes l’échelle avec 50 pts')).toBeVisible()
  await expect(host.locator('.fallen')).toContainText('Bob s’arrête avec 50')
  await expect(host.locator('.fallen')).not.toContainText('Ana')

  await unlock(host, phones)
  await expect(bob.getByText('Tu es dans le public : 10 pts par bonne réponse.')).toBeVisible()
  await expect(bob.locator('.lifelines')).toHaveCount(0)
  await expect(host.locator('.ladder')).toContainText('1 encore en course')
})

test('[LADDER-30] a team decides together', async ({ browser }) => {
  const { host, phones } = await begin(browser, ['Ana', 'Bob'], 'fr', 2)
  const [ana, bob] = phones as [Page, Page]
  await unlock(host, phones)
  await expect(ana.getByText('À toi de décider')).toBeVisible()
  await expect(bob.getByText('Ana décide : donne ton avis')).toBeVisible()
  await expect(bob.locator('.lifelines')).toHaveCount(0)
  await expect(bob.getByRole('button', { name: 'Je ne sais pas' })).toBeVisible()
  await choice(bob, 'Danube').click()
  await expect(ana.getByText(/^Bob : [A-D]$/)).toBeVisible()
  await choice(ana, 'Danube').click()
  await unlock(host, phones)
  await expect(bob.getByText('À toi de décider')).toBeVisible()
  await expect(ana.getByText('Bob décide : donne ton avis')).toBeVisible()
})

/** The question of the packs that takes the most room, in each language, at every step. */
function longest(): Library {
  const { themes, packs } = realLibrary()
  const pick = (lang: string) =>
    packs
      .flatMap(({ questions }) => questions[lang] ?? [])
      .flatMap((q) => (q.type === 'choice' ? [q] : []))
      .map((q) => ({ q, size: [q.text, q.answer, ...q.wrong].join().length }))
      .sort((a, b) => b.size - a.size)
      .slice(0, 1)
      .flatMap(({ q }) => [1, 2, 3, 4, 5].map((n) => ({ ...q, key: `${q.key}-${n}`, difficulty: 1 })))
  return new Library(themes, [{ ...packs[0]!, questions: { fr: pick('fr'), en: pick('en') } }])
}
const real = withServer({ library: longest(), rules })

for (const lang of ['fr', 'en'] as const) {
  real(`[UI-01] the longest questions of the rising ladder, in ${lang}`, async ({ browser }) => {
    real.setTimeout(90_000)
    const { host, phones } = await begin(browser, ['Ana', 'Bob'], lang)
    const [ana, bob] = phones as [Page, Page]
    const look = async (name: string) => {
      await whole(host, `ladder-${name}-${lang}-host`)
      await whole(ana, `ladder-${name}-${lang}`)
      await whole(bob, `ladder-${name}-${lang}-bob`)
    }
    await look('intro')
    await unlock(host, phones, lang)
    await look('question')
    await ana.locator('.lifelines button').nth(2).click()
    await expect(ana.getByRole('dialog')).toBeVisible()
    await whole(ana, `ladder-peek-${lang}`)
    await ana.getByRole('dialog').getByRole('button', { name: 'Bob' }).click()
    await ana.locator('.lifelines button').nth(1).click()
    await ana.locator('.lifelines button').nth(0).click()
    await bob.locator('.choice').first().click()
    await expect(ana.locator('.seen')).toContainText('1/1')
    await look('lifelines')
    const stop = ana.locator('section.question .pass')
    await stop.click()
    await look('stopping')
    await stop.click()
    await expect(ana.locator('.verdict')).toBeVisible()
    await look('reveal')
  })
}

real('[UI-02] every answer of the ladder in reach on a small phone', async ({ browser }) => {
  real.setTimeout(90_000)
  const { host, phones } = await begin(browser, ['Ana', 'Bob', 'Cleo', 'Dan'], 'fr', 3)
  const [ana, bob, cleo, dan] = phones as [Page, Page, Page, Page]
  const found: string[] = []
  const look = async (phone: Page, name: string) => {
    for (const [width, height] of [[320, 568], [568, 320]] as const) {
      await phone.setViewportSize({ width, height })
      const out = await phone.evaluate(() => {
        scrollTo(0, 0)
        const { clientWidth, clientHeight } = document.documentElement
        return [...document.querySelectorAll('button, a, input')].flatMap((target) => {
          if (!target.checkVisibility({ visibilityProperty: true })) return []
          const { top, left, right, bottom, width, height } = target.getBoundingClientRect()
          const answer = target.closest('section') && !target.matches('.pass')
          const inside = top >= 0 && left >= 0 && right <= clientWidth && bottom <= clientHeight
          const label = target.textContent.trim()
          return [
            ...(answer && !inside ? [`${label}: ends at ${right}, ${bottom}`] : []),
            ...(width < 48 || height < 48 ? [`${label}: only ${width} x ${height}`] : []),
          ]
        })
      })
      found.push(...out.map((line) => `${name}, ${width}: ${line}`))
      const shots = process.env['SHOTS']
      if (shots) await phone.screenshot({ path: `${shots}/ladder-reach-${name}-${width}.png` })
    }
  }
  await unlock(host, phones)
  await look(ana, 'candidate')
  await expect(ana.locator('.lifelines button')).toHaveCount(3)
  await look(bob, 'adviser')
  await lifeline(ana, 'Coup d’œil').click()
  await look(ana, 'targets')
  await ana.getByRole('dialog').getByRole('button', { name: 'Dan' }).click()
  await lifeline(ana, 'La salle').click()
  await expect(ana.getByText('La salle : 0/1 réponses')).toBeVisible()
  await bob.locator('.choice').first().click()
  await cleo.locator('.choice').last().click()
  await dan.locator('.choice').first().click()
  await expect(ana.locator('.seen span')).toHaveCount(4)
  await look(ana, 'lifelines')
  expect(found).toEqual([])
})
