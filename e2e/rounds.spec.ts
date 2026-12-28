import { expect, type Browser, type Page } from '@playwright/test'
import {
  join,
  openGame,
  smallLibrary,
  smallThemes,
  stillPhases,
  withServer,
  words,
} from './helpers.ts'

const w = words.fr
const names = {
  risk: 'Tout le monde veut prendre sa place',
  truefalse: 'Vrai ou faux',
  hints: 'Questions pour un champion',
}
type Kind = keyof typeof names
const choices = ['Danube', 'Rhin', 'Elbe', 'Oder']

/** Known questions, two in each round, and phases that wait for the admin. */
const test = withServer({
  library: smallLibrary(),
  rules: {
    phases: stillPhases,
    kinds: { risk: { questions: 2 }, truefalse: { questions: 2 }, hints: { questions: 1 } },
  },
})

const next = (host: Page) => host.getByRole('button', { name: w.next, exact: true }).click()
const button = (phone: Page, name: string) => phone.getByRole('button', { name, exact: true })

async function lobby(browser: Browser, kind: Kind, rounds: number, nicks: string[]) {
  const others = Object.values(names).filter((name) => name !== names[kind])
  const { host, code } = await openGame(browser, 'fr', rounds, others)
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, 'fr', code, nick))
  return { host, phones }
}

/** From the lobby to the reading of the first question. */
async function begin(host: Page) {
  await host.getByRole('button', { name: w.start }).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
}
const unlock = async (host: Page, phones: Page[]) => {
  await next(host)
  for (const phone of phones) await expect(button(phone, w.pass)).toBeEnabled()
}
const shows = async (page: Page, texts: string[]) => {
  const all = await page.locator('#app').innerText()
  return texts.filter((text) => all.includes(text))
}

test('[RISK-01] [RISK-05] a typed answer, and what the main screen shows', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 1, ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  await begin(host)
  expect(await shows(host, choices)).toEqual([])
  await unlock(host, phones)
  const risks = [/^\s*2 choix\s*50\s*$/, /^\s*4 choix\s*100\s*$/, /^\s*Réponse libre\s*150\s*$/]
  await expect(ana.locator('.risks button')).toHaveText(risks)
  expect(await shows(ana, choices)).toEqual([])
  await ana.getByRole('button', { name: 'Réponse libre' }).click()
  await expect(ana.getByRole('textbox')).toBeVisible()
  await expect(ana.locator('.risks, .choices')).toHaveCount(0)
  expect(await shows(ana, choices)).toEqual([])
  await ana.getByRole('textbox').fill('Volga')
  await ana.getByRole('button', { name: 'Envoyer' }).click()
  await expect(ana.getByText(w.sent)).toBeVisible()
  expect(await shows(host, [...choices, 'Volga'])).toEqual([])

  await bob.getByRole('button', { name: '4 choix' }).click()
  await button(bob, 'Rhin').click()
  await cleo.getByRole('button', { name: '2 choix' }).click()
  await button(cleo, 'Danube').click()

  await expect(host.locator('.spread li')).toHaveCount(4)
  const counts = (await host.locator('.spread li').allInnerTexts()).map((line) => {
    const name = choices.find((choice) => line.includes(choice))
    return `${name} ${/\d+$/.exec(line.trim())?.[0]}`
  })
  expect(counts.sort()).toEqual(['Danube 1', 'Elbe 0', 'Oder 0', 'Rhin 1'])
  await expect(host.locator('.typed li')).toHaveText([/Volga\s*1$/])
  const [spread, typed] = [host.locator('.spread'), host.locator('.typed')]
  expect((await spread.boundingBox())!.y).toBeLessThan((await typed.boundingBox())!.y)
  await expect(ana.locator('.reveal')).toContainText('Volga')
})

test('[RISK-01] an accepted variant is shown again as it was typed', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 1, ['Ana'])
  const ana = phones[0]!
  await begin(host)
  await unlock(host, phones)
  await ana.getByRole('button', { name: 'Réponse libre' }).click()
  await ana.getByRole('textbox').fill('Duna')
  await ana.getByRole('textbox').press('Enter')
  await expect(ana.locator('.reveal')).toContainText('Bonne réponse')
  await expect(ana.locator('.reveal')).toContainText(/\bDuna\b/)
})

test('[TF-01] a statement, two answers, one tap', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'truefalse', 1, ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await begin(host)
  for (const [answers, counts] of [
    [['Vrai', 'Faux'], ['1', '1']],
    [['Faux', 'Faux'], ['0', '2']],
  ] as const) {
    await unlock(host, phones)
    const statement = await host.locator('h1.question').innerText()
    for (const page of [host, ana, bob]) {
      await expect(page.getByRole('heading', { name: statement })).toBeVisible()
      await expect(page.locator('main')).toContainText('Vrai')
      await expect(page.locator('main')).toContainText('Faux')
    }
    await button(ana, answers[0]).click()
    await expect(ana.getByText(w.sent)).toBeVisible()
    await expect(ana.locator('section button')).toHaveCount(0)
    await expect(host.getByText(w.answer)).toBeHidden()
    await button(bob, answers[1]).click()

    await expect(host.locator('.solution strong')).toHaveText('Vrai')
    await expect(host.locator('.spread li')).toHaveText([/Vrai/, /Faux/])
    await expect(host.locator('.spread li b')).toHaveText([...counts])
    for (const page of [host, ana, bob]) {
      const solution = page.locator('.solution')
      await expect(solution).toContainText('Vrai')
      // The first question of each theme alone has an explanation.
      if (statement.endsWith('1')) await expect(solution).toContainText('Parce que')
      else await expect(solution).not.toContainText('Parce que')
    }
    if (counts[0] === '1') {
      await next(host)
      await expect(host.getByRole('heading', { name: statement })).toBeHidden()
      await expect(host.locator('h1.question')).toBeVisible()
    }
  }
})

test('[HINT-01] a new hint every ten seconds', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'hints', 1, ['Ana'])
  const screens = [host, phones[0]!]
  const hints = ['le plus dur', 'encore dur', 'plus facile', 'évident']
  await begin(host)
  for (const screen of screens) expect(await shows(screen, hints)).toEqual([])
  await unlock(host, phones)
  const start = Date.now()
  const seen: number[][] = [[], []]
  await expect(async () => {
    for (const [i, screen] of screens.entries()) {
      const shown = await shows(screen, hints)
      expect(shown).toEqual(hints.slice(0, shown.length))
      while (seen[i]!.length < shown.length) seen[i]!.push((Date.now() - start) / 1000)
    }
    expect(seen.map((times) => times.length)).toEqual([4, 4])
  }).toPass({ intervals: [200], timeout: 40_000 })
  for (const times of seen) {
    for (const [i, time] of times.entries()) expect(Math.abs(time - i * 10)).toBeLessThan(1)
  }
  for (const screen of screens) expect(await shows(screen, hints)).toEqual(hints)
})

test('[SCREEN-02] one player out of three has answered', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'truefalse', 1, ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  await begin(host)
  await unlock(host, phones)
  // Everything on a screen but the time that goes by.
  const content = (page: Page) =>
    page.locator('#app').evaluate((app) => {
      const copy = app.cloneNode(true) as Element
      for (const timer of copy.querySelectorAll('[role=timer]')) timer.remove()
      return copy.innerHTML
    })
  await expect(host.getByText('0/3')).toBeVisible()
  const others = [host, bob, cleo]
  const before = await Promise.all(others.map(content))
  await button(ana, 'Vrai').click()
  await expect(host.getByText('1/3')).toBeVisible()
  before[0] = before[0]!.replace('0/3', '1/3')
  expect(await Promise.all(others.map(content))).toEqual(before)
})

for (const [kind, right, wrong, least, most] of [
  ['risk', 'Danube', 'Rhin', 75, 113],
  ['truefalse', 'Vrai', 'Faux', 38, 56],
] as const) {
  test(`[TEAM-16] one right and one wrong in a team, ${kind}`, async ({ browser }) => {
    const { host, phones } = await lobby(browser, kind, 1, ['Ana', 'Bob', 'Cleo'])
    const [ana, bob, cleo] = phones as [Page, Page, Page]
    await ana.getByLabel('Nom de l’équipe').fill('Les Bleus')
    await ana.getByRole('button', { name: 'Créer l’équipe' }).click()
    await bob.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
    await expect(bob.getByRole('heading', { name: 'Les Bleus' })).toBeVisible()
    await begin(host)
    await unlock(host, phones)
    for (const [phone, answer] of [
      [cleo, right],
      [ana, right],
      [bob, wrong],
    ] as const) {
      if (kind === 'risk') await phone.getByRole('button', { name: '4 choix' }).click()
      await button(phone, answer).click()
    }

    await expect(host.locator('.solution')).toBeVisible()
    const line = host.locator('aside li').filter({ hasText: 'Les Bleus' })
    await expect(line.locator('b').first()).toHaveText('2')
    const score = Number(await line.locator('b').last().innerText())
    expect(score).toBeGreaterThanOrEqual(least)
    expect(score).toBeLessThanOrEqual(most)
    for (const phone of [ana, bob]) {
      await expect(phone.getByText(`+${score} pour l’équipe`)).toBeVisible()
      await expect(phone.locator('header')).toContainText(`${score} pts`)
      await expect(phone.locator('header')).toContainText('2e')
    }
    await expect(ana.locator('.reveal')).toContainText('Bonne réponse')
    await expect(ana.locator('.reveal')).toContainText(right)
    await expect(bob.locator('.reveal')).toContainText('Raté')
    await expect(bob.locator('.reveal')).toContainText(wrong)
  })
}

test('[FLOW-11] the last player chooses the next theme', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 2, ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await begin(host)
  for (const last of [false, true]) {
    await unlock(host, phones)
    await ana.getByRole('button', { name: '4 choix' }).click()
    await button(ana, 'Danube').click()
    await button(bob, w.pass).click()
    await expect(ana.locator('.reveal')).toBeVisible()
    await next(host)
    if (!last) await expect(ana.locator('.reveal')).toBeHidden()
  }

  const options = bob.locator('.risks button')
  await expect(options).toHaveCount(3)
  const themes = await options.allInnerTexts()
  expect(new Set(themes).size).toBe(3)
  for (const theme of themes) expect(smallThemes).toContain(theme)
  await expect(host.getByText('Bob choisit le prochain thème')).toBeVisible()
  await expect(ana.locator('section button')).toHaveCount(0)
  expect(await shows(ana, smallThemes)).toEqual([])
  await expect(host.locator('main button')).toHaveCount(0)

  const chosen = themes[1]!
  await options.nth(1).click()
  for (const screen of [host, ana, bob]) {
    await expect(screen.getByRole('heading', { name: chosen })).toBeVisible()
  }
  await next(host)
  for (const screen of [host, ana, bob]) {
    await expect(screen.getByRole('heading', { name: names.risk })).toBeVisible()
    await expect(screen.locator('main .theme')).toHaveText(chosen)
  }
})
