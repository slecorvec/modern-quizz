import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { Game } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { Store } from '../server/store.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Answer, Kind, Question } from '../shared/types.ts'
import { join, openGame, realLibrary, shoot, whole } from './helpers.ts'

const library = realLibrary()
const rules = mergeRules({ kinds: { risk: { questions: 5 }, estimate: { questions: 4 } } })
const plan: Kind[] = ['risk', 'estimate', 'risk']

interface Cast {
  /** Members by team, then who plays alone. */
  teams: Record<string, string[]>
  alone: string[]
  library?: Library
  /** Of the rounds. */
  plan?: Kind[]
}

/** Played by the engine in an instant: how good a player is, and how quick, only depends on their place. */
function played({ teams, alone, library: own = library, plan: order = plan }: Cast) {
  const settings = {
    lang: 'fr' as const,
    difficulty: 'normal' as const,
    rounds: order.length,
    kinds: [...new Set(order)],
    themes: own.themes.map(({ id }) => id),
    packs: own.packs.map(({ name }) => name),
    lastDouble: true,
    teams: true,
    actions: true,
  }
  const state = Game.create('ABCD', settings)
  const none = () => {}
  const game = new Game(state, own, rules, {
    ...{ changed: none, progressed: none, prepare: none, save: none, asked: none, log: none, told: none },
    flagged: () => 1,
  })
  const ids = [...Object.values(teams).flat(), ...alone].map((nick) => {
    const joined = game.join(nick)
    if (typeof joined === 'string') throw new Error(joined)
    return joined.id
  })
  const idOf = (nick: string) => state.players.find((player) => player.nick === nick)!.id
  for (const [name, [first, ...others]] of Object.entries(teams)) {
    game.createTeam(idOf(first!), name)
    const { id } = state.teams.at(-1)!
    for (const nick of others) game.moveTo(idOf(nick), id)
  }
  const next = () => game.admin({ do: 'next' })
  next()
  game.admin({ do: 'start' })
  // Past the programme.
  next()
  // The order of the rounds is drawn: this one is wanted.
  state.plan = order
  if (state.round!.kind !== order[0]) {
    game.dispose()
    return played({ teams, alone, library: own, plan: order })
  }
  for (let n = 0; state.phase !== 'podium'; ) {
    if (state.phase === 'reveal' && n === 2) {
      const [first, last] = [state.teams[0]!, state.teams.at(-1)!]
      for (const { id } of [first, last]) {
        const buyer = state.players.find(({ team }) => team === id)!
        const { offer } = game.playerView(buyer.id)!
        if (!offer || offer.actions[offer.targets[0] ? 'steal' : 'double'].why) continue
        const [target] = offer.targets
        game.buy(buyer.id, target ? { do: 'steal', target: target.id } : { do: 'double' })
      }
    }
    if (state.phase !== 'question') {
      next()
      continue
    }
    const { key, deal, openAt } = state.current!
    const question = own.get('fr', key)!
    ids.forEach((id, i) => {
      const seconds = 2 + ((i * 7 + n * 3) % 11)
      state.current!.openAt = openAt - seconds * 1000
      const right = (i * 5 + n * n) % 7 > i % 5
      const answer = (): Answer => {
        if ((i + n) % 9 === 8) return { mode: 'pass' }
        if (question.type === 'estimate') {
          return { mode: 'number', value: Math.round(question.answer * (right ? 1 : 1.12)) }
        }
        const answer = question.type === 'choice' ? question.answer : ''
        const at = deal!.choices.findIndex((choice) => (choice === answer) === right)
        return { mode: 'four', choice: at }
      }
      // The last one ends the question.
      if (state.phase === 'question') game.answer(id, state.current!.id, answer(), seconds)
    })
    if (state.phase === 'question') next()
    n++
  }
  game.dispose()
  return state
}

/** A server that comes back at the podium of this game, and its screens. */
async function podium(browser: Browser, cast: Cast) {
  const state = played(cast)
  const folder = mkdtempSync(path(tmpdir(), 'quiz-recap-'))
  const store = new Store(path(folder, 'quiz.sqlite'))
  store.save(state)
  const config = { ...readConfig({ DATA_DIR: folder }), rules }
  const app = await createApp(config, cast.library ?? library, store)
  await app.http.listen({ port: 0, host: '127.0.0.1' })
  const address = `http://127.0.0.1:${(app.http.server.address() as AddressInfo).port}`
  const open = async (where: string, name: string, key: string, mobile: boolean) => {
    const context = await browser.newContext({
      locale: 'fr-FR',
      viewport: mobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 },
      ...(mobile && { hasTouch: true, isMobile: true }),
    })
    await context.addInitScript(([name, key]) => localStorage.setItem(name!, key!), [name, key])
    const page = await context.newPage()
    await page.goto(address + where)
    await expect(page.locator('.podium, section > .huge')).toBeVisible()
    return page
  }
  const phone = (nick: string) => {
    const { key } = state.players.find((player) => player.nick === nick)!
    return open('/ABCD', 'quiz.key.ABCD', key, true)
  }
  const phones = new Map<string, Page>()
  for (const { nick } of state.players.slice(0, 8)) phones.set(nick, await phone(nick))
  const host = await open('/host/ABCD', 'quiz.admin.ABCD', state.adminKey, false)
  const close = async () => {
    for (const context of browser.contexts()) await context.close()
    await app.close()
  }
  return { host, phones, state, close }
}

const cast: Cast = {
  teams: { 'Les Rouges': ['Ana', 'Bob', 'Cleo'], 'Les Bleus': ['Dan', 'Eve'] },
  alone: ['Farid', 'Gus'],
}

/** Nothing of the summary is below the edge of the screen, nor out of its frame. */
async function atOnce(host: Page) {
  const size = () =>
    host.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth])
  await host.setViewportSize({ width: 1920, height: 1080 })
  await expect.poll(size).toEqual([1080, 1920])
}

test('[RECAP-18] the main screen tells the game at a glance', async ({ browser }) => {
  const { host, phones, state, close } = await podium(browser, cast)
  await expect(host.locator('.podium li')).toHaveCount(3)
  await expect(host.locator('.rest li')).toHaveCount(1)
  await expect(host.locator('.figures')).toHaveText(/14\s+questions\s+\d+\s+réponses\s+\d+\s%\s+de bonnes/)
  const curve = host.getByRole('img', { name: /^Manche 1 : .*Manche 2 : .*Manche 3 : / })
  const sides = [...Object.keys(cast.teams), ...cast.alone]
  for (const name of sides) {
    const side = [...state.teams, ...state.players].find((one) => {
      return ('name' in one ? one.name : one.nick) === name
    })!
    await expect(curve.locator('p').filter({ hasText: name })).toContainText(String(side.score))
  }
  await expect(curve.locator('.line')).toHaveCount(4)
  for (const title of ['Rapidité', 'Précision', 'Plus longue série', 'Meilleur coup']) {
    await expect(host.getByRole('heading', { name: title })).toBeVisible()
  }
  const best = host.locator('.awards li').filter({ hasText: 'Au top dans leur équipe' })
  await expect(best).toContainText(/bonnes réponses/)
  for (const title of ['La plus difficile, trouvée par', 'La plus facile, trouvée par']) {
    await expect(host.locator('.questions li').filter({ hasText: title })).toBeVisible()
  }
  await shoot(host, 'recap-host')
  await atOnce(host)
  await expect(host.locator('.questions')).toBeInViewport({ ratio: 1 })
  await expect(host.locator('.rest li')).toBeInViewport({ ratio: 1 })
  await whole(host, 'recap-host')
  for (const page of phones.values()) await page.close()
  await close()
})

test('[RECAP-18] the longest names and questions, and many players', async ({ browser }) => {
  const french = library.packs.flatMap(({ questions }) => questions['fr'] ?? [])
  const long = (question: Question) =>
    question.text.length + ('answer' in question ? String(question.answer).length : 0)
  const longest = french
    .filter(({ type }) => type === 'choice' || type === 'estimate')
    .toSorted((a, b) => long(b) - long(a))
  const kept = (['choice', 'estimate'] as const).flatMap((type) =>
    library.themes.slice(0, 3).flatMap(({ id: theme }) =>
      longest
        .filter((question) => question.type === type)
        .slice(0, 12)
        .map((question) => ({ ...question, key: `${question.key}-${theme}`, theme, difficulty: 1 })),
    ),
  )
  const [pack] = library.packs
  const { host, phones, close } = await podium(browser, {
    teams: Object.fromEntries(
      [...'ABCDE'].map((x) => [`Les Marmottes ${x}1`, [`Marguerite-May ${x}`, `Maximiliano-M ${x}2`]]),
    ),
    alone: Array.from({ length: 30 }, (_, i) => `Mademoiselle M${i}`.slice(0, 16)),
    library: new Library(library.themes, [{ ...pack!, questions: { fr: kept } }]),
    plan: Array<Kind>(6).fill('risk'),
  })
  await expect(host.locator('.rest li')).toHaveCount(32)
  await shoot(host, 'recap-long-host')
  await atOnce(host)
  await expect(host.locator('.questions')).toBeInViewport({ ratio: 1 })
  // The long ranking scrolls in its frame: what is beyond is not cut.
  await host.addStyleTag({ content: '.rest { display: none }' })
  await whole(host, 'recap-long-host')
  await whole(phones.values().next().value!, 'recap-long-phone')
  await close()
})

test('[RECAP-19] each phone tells its own game', async ({ browser }) => {
  const { host, phones, state, close } = await podium(browser, cast)
  const [ana, farid] = [phones.get('Ana')!, phones.get('Farid')!]
  const card = (page: Page, title: string) =>
    page.locator('.card').filter({ has: page.getByRole('heading', { name: title }) })
  for (const page of [ana, farid]) {
    await expect(page.locator('section > .huge')).toBeVisible()
    await expect(card(page, 'Tes réponses')).toContainText(/\d+ justes\s+(\d+ en partie\s+)?\d+ ratées/)
    await expect(card(page, 'Points par manche').getByRole('listitem')).toHaveCount(3)
  }
  const points = await card(farid, 'Points par manche').locator('b').allInnerTexts()
  const sum = points.reduce((all, text) => all + Number(text.replace('−', '-')), 0)
  expect(sum).toBe(state.players.find(({ nick }) => nick === 'Farid')!.score)
  await expect(farid.getByRole('table')).toHaveCount(0)

  const team = card(ana, 'Les Rouges')
  await expect(team.getByRole('row')).toHaveCount(4)
  await expect(team.getByRole('row').filter({ hasText: '★ Au top' })).toHaveCount(1)
  const actions = team.getByRole('list', { name: 'Actions' }).first()
  await expect(actions).toContainText(/double|vole|bloque/)
  await expect(actions).not.toContainText('Mise')
  await expect(ana.locator('main')).not.toContainText('Eve')
  await whole(ana, 'recap-team')
  await whole(farid, 'recap-alone')
  await shoot(ana, 'recap-team-390')
  await shoot(farid, 'recap-alone-390')

  await host.getByRole('button', { name: 'Fermer la partie' }).click()
  await host.getByRole('button', { name: 'Oui' }).click()
  await expect(ana.getByText('La partie est terminée.')).toBeVisible()
  await expect(team.getByRole('row')).toHaveCount(4)
  await expect(host.getByRole('link', { name: 'Nouvelle partie' })).toBeVisible()
  await expect(host.locator('.awards')).toBeVisible()
  await close()
})

test('[RECAP-17] a game stopped before its first answer only has its podium', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  await host.getByRole('button', { name: 'Lancer la partie' }).click()
  await host.getByRole('button', { name: 'Arrêter' }).click()
  await host.getByRole('button', { name: 'Oui' }).click()
  await expect(host.locator('.podium')).toContainText('Ana')
  await expect(ana.getByRole('heading', { name: 'Tu finis 1er' })).toBeVisible()
  await expect(host.locator('.figures, figure, .awards, .questions')).toHaveCount(0)
  await expect(ana.locator('.card')).toHaveCount(0)
})
