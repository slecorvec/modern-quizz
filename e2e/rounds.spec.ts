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

async function team(founder: Page, mate: Page) {
  await founder.getByLabel('Nom de l’équipe').fill('Les Bleus')
  await button(founder, 'Créer l’équipe').click()
  await mate.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await expect(mate.getByRole('heading', { name: 'Les Bleus' })).toBeVisible()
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
    [
      ['Vrai', 'Faux'],
      ['1', '1'],
    ],
    [
      ['Faux', 'Faux'],
      ['0', '2'],
    ],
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

test('[HINT-01] a new hint at 6, 14 and 22 seconds', async ({ browser }) => {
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
    for (const [i, time] of times.entries()) expect(Math.abs(time - [0, 6, 14, 22][i]!)).toBeLessThan(1)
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

test('[TEAM-21] the phone tells what the team-mates have answered', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 1, ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  await team(ana, bob)
  await cleo.getByRole('button', { name: 'Rejoindre Les Bleus' }).click()
  await begin(host)
  await unlock(host, phones)
  const mates = (phone: Page) => phone.locator('.fellows li')
  await ana.getByRole('button', { name: 'Réponse libre' }).click()
  await ana.getByRole('textbox').fill('Volga')
  await ana.getByRole('textbox').press('Enter')
  await expect(ana.getByText('Ta réponse : Volga')).toBeVisible()
  await expect(mates(ana)).toHaveText([/^Bob\s+en attente…$/, /^Cleo\s+en attente…$/])
  await button(bob, w.pass).click()
  await expect(mates(ana)).toHaveText([/^Bob\s+passe$/, /^Cleo\s+en attente…$/])
  await expect(mates(bob)).toHaveText([/^Ana\s+Volga$/, /^Cleo\s+en attente…$/])
  await expect(mates(cleo)).toHaveCount(0)
  expect(await shows(cleo, ['Volga', 'Ana', 'Bob'])).toEqual([])
  expect(await shows(host, ['Volga'])).toEqual([])
  await bob.evaluate(() => localStorage.setItem('quiz.lang', 'en'))
  await bob.reload()
  await expect(mates(bob)).toHaveText([/^Ana\s+Volga$/, /^Cleo\s+waiting…$/])
  await cleo.getByRole('button', { name: '4 choix' }).click()
  await button(cleo, 'Rhin').click()
  // Everybody has answered: the reveal comes at once.
  await expect(cleo.locator('.reveal')).toBeVisible()
  await expect(mates(ana)).toHaveCount(0)
})

// In true or false, the first of two equal votes is what the team answers.
for (const [kind, right, wrong, least, most, verdict] of [
  ['risk', 'Danube', 'Rhin', 75, 113, 'Raté'],
  ['truefalse', 'Vrai', 'Faux', 50, 75, 'Bonne réponse'],
] as const) {
  test(`[TEAM-16] one right and one wrong in a team, ${kind}`, async ({ browser }) => {
    const { host, phones } = await lobby(browser, kind, 1, ['Ana', 'Bob', 'Cleo'])
    const [ana, bob, cleo] = phones as [Page, Page, Page]
    await team(ana, bob)
    await begin(host)
    await unlock(host, phones)
    for (const [phone, answer] of [
      [cleo, kind === 'risk' ? right : wrong],
      [ana, right],
      [bob, wrong],
    ] as const) {
      if (kind === 'risk') await phone.getByRole('button', { name: '4 choix' }).click()
      await button(phone, answer).click()
    }

    await expect(host.locator('.solution')).toBeVisible()
    const line = host.locator('aside li').filter({ hasText: 'Les Bleus' })
    const rank = kind === 'risk' ? 2 : 1
    await expect(line.locator('b').first()).toHaveText(`${rank}`)
    const score = Number(await line.locator('b').last().innerText())
    expect(score).toBeGreaterThanOrEqual(least)
    expect(score).toBeLessThanOrEqual(most)
    for (const phone of [ana, bob]) {
      await expect(phone.getByText(`+${score} pour l’équipe`)).toBeVisible()
      await expect(phone.locator('header')).toContainText(`${score} pts`)
      await expect(phone.locator('header')).toContainText(rank === 2 ? '2e' : '1er')
    }
    await expect(ana.locator('.reveal')).toContainText('Bonne réponse')
    await expect(ana.locator('.reveal')).toContainText(right)
    await expect(bob.locator('.reveal')).toContainText(verdict)
    await expect(bob.locator('.reveal')).toContainText(`Ta réponse : ${wrong}`)
  })
}

/** One of the `last` screens chooses the next theme, which nobody else can do. */
async function chooseTheme(host: Page, name: string, last: Page[], others: Page[]) {
  const options = last[0]!.locator('.risks button')
  await expect(options).toHaveCount(3)
  const themes = await options.allInnerTexts()
  expect(new Set(themes).size).toBe(3)
  for (const theme of themes) expect(smallThemes).toContain(theme)
  for (const phone of last) await expect(phone.locator('.risks button')).toHaveText(themes)
  await expect(host.getByText(`${name} choisit le prochain thème`)).toBeVisible()
  for (const phone of others) {
    await expect(phone.locator('section button')).toHaveCount(0)
    expect(await shows(phone, smallThemes)).toEqual([])
  }
  await expect(host.locator('main button')).toHaveCount(0)

  const chosen = themes[1]!
  await last.at(-1)!.locator('.risks button').nth(1).click()
  const screens = [host, ...last, ...others]
  for (const screen of screens) {
    await expect(screen.getByRole('heading', { name: chosen })).toBeVisible()
  }
  await next(host)
  for (const screen of screens) {
    await expect(screen.getByRole('heading', { name: names.risk })).toBeVisible()
    await expect(screen.locator('main .theme')).toHaveText(chosen)
  }
}

/** A whole round of *choose your risk* where only one player scores. */
async function wonBy(host: Page, winner: Page, others: Page[]) {
  await begin(host)
  for (const last of [false, true]) {
    await unlock(host, [winner, ...others])
    await winner.getByRole('button', { name: '4 choix' }).click()
    await button(winner, 'Danube').click()
    for (const phone of others) await button(phone, w.pass).click()
    await expect(winner.locator('.reveal')).toBeVisible()
    await next(host)
    if (!last) await expect(winner.locator('.reveal')).toBeHidden()
  }
}

test('[FLOW-11] the last player chooses the next theme', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 2, ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await wonBy(host, ana, [bob])
  await chooseTheme(host, 'Bob', [bob], [ana])
})

test('[FLOW-11] a member of the last team chooses the next theme', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 2, ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  await team(ana, bob)
  await wonBy(host, cleo, [ana, bob])
  await chooseTheme(host, 'Les Bleus', [ana, bob], [cleo])
})

test('[TEAM-32] alone in the game, one chooses without being the last', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'risk', 2, ['Ana'])
  const [ana] = phones as [Page]
  await wonBy(host, ana, [])
  await expect(ana.getByRole('heading', { name: 'Choisis le prochain thème' })).toBeVisible()
  await expect(ana.getByText(/dernier/)).toHaveCount(0)
  await chooseTheme(host, 'Ana', [ana], [])
})

test('[FLOW-14] a late arrival plays from the next question', async ({ browser }) => {
  const { host, phones } = await lobby(browser, 'truefalse', 1, ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  await team(ana, bob)
  await begin(host)
  await unlock(host, phones)

  const late = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await late.goto(`/${host.url().slice(-4)}`)
  await expect(late.getByText(/tu joueras seul·e, en partant de zéro/)).toBeVisible()
  await late.getByLabel(w.nickname).fill('Cleo')
  await button(late, w.play).click()
  await expect(late.getByText('Tu joues dès la prochaine question.')).toBeVisible()
  await expect(late.locator('header')).toContainText(/Cleo\s*0 pts/)
  await expect(late.locator('section').getByRole('button')).toHaveCount(0)
  await expect(late.getByText(/équipe/i)).toHaveCount(0)
  await expect(host.locator('aside li')).toHaveText([/Les Bleus\s*0$/, /Cleo\s*0$/])
  await expect(host.getByText('0/2')).toBeVisible()

  for (const phone of phones) await button(phone, w.pass).click()
  await expect(host.locator('.solution')).toBeVisible()
  await next(host)
  await expect(late.getByText('Tu joues dès la prochaine question.')).toBeHidden()
  await unlock(host, [...phones, late])
  await button(late, 'Vrai').click()
  await expect(late.getByText(w.sent)).toBeVisible()
  await expect(host.getByText('1/3')).toBeVisible()
  for (const phone of phones) await button(phone, w.pass).click()
  await expect(late.locator('.reveal')).toContainText('Bonne réponse')
  await expect(host.locator('aside li').first()).toHaveText(/Cleo\s*[1-9]\d$/)
})

const reveal = 5
const timed = withServer({
  library: smallLibrary(),
  rules: { phases: { ...stillPhases, reveal }, kinds: { truefalse: { questions: 2 } } },
})
for (const late of [0, 400])
  timed(`[SCREEN-05] the time left, on a clock ${late} ms late`, async ({ browser }) => {
    const { host, phones } = await lobby(browser, 'truefalse', 1, ['Ana'])
    await host.routeWebSocket('**/ws', (socket) => {
      const server = socket.connectToServer()
      server.onMessage((data) => {
        const message = JSON.parse(String(data))
        if (message.type === 'pong') message.now -= late
        socket.send(JSON.stringify(message))
      })
    })
    await host.reload()
    await begin(host)
    await unlock(host, phones)
    /** Each time shown during the reveal, then how long the reveal lasted. */
    const watched = host.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame)
      const revealed = () => document.querySelector('.solution') !== null
      while (!revealed()) await frame()
      const from = performance.now()
      const shown: string[] = []
      while (revealed()) {
        const left = document.querySelector('[role=timer]')?.getAttribute('aria-label') ?? 'nothing'
        if (shown.at(-1) !== left) shown.push(left)
        await frame()
      }
      return { shown, seconds: (performance.now() - from) / 1000 }
    })
    await button(phones[0]!, w.pass).click()
    await expect(host.locator('.solution')).toBeVisible()
    await expect(host.getByRole('timer')).toBeInViewport({ ratio: 1 })
    const { shown, seconds } = await watched
    expect(shown.filter((left) => left !== '0 s')).toEqual(['5 s', '4 s', '3 s', '2 s', '1 s'])
    expect(Math.abs(seconds - reveal)).toBeLessThan(1)
    await expect(host.getByText('Question 2/2')).toBeVisible()
    await button(host, 'Pause').click()
    const counted = host.evaluate(async () => {
      const shown: string[] = []
      while (shown.at(-1) !== '1') {
        const left = document.querySelector('.huge.number')?.textContent
        if (left && shown.at(-1) !== left) shown.push(left)
        await new Promise(requestAnimationFrame)
      }
      return shown
    })
    await button(host, 'Reprendre').click()
    expect(await counted).toEqual(['3', '2', '1'])
  })
