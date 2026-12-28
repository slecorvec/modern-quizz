import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readConfig } from '../server/config.ts'
import { Game, type GameState } from '../server/game.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import type { Purchase } from '../shared/types.ts'
import {
  ask,
  everyone,
  four,
  gain,
  give,
  lobby,
  pass,
  phase,
  setScore,
  started,
  toRound,
  two,
  typed,
  until,
  view,
  type Table,
} from './engine.ts'
import { testLibrary } from './helpers.ts'

type Given = Parameters<typeof ask>[1]
type Options = Parameters<typeof started>[0]

/** Reds, Blues and Greens: the first member of each is the one who acts and answers. */
const nicks = ['Ana', 'Abe', 'Bob', 'Bea', 'Gus', 'Gil']
const teams = { Reds: [0, 1], Blues: [2, 3], Greens: [4, 5] }
const [ana, abe, bob, bea, gus, gil] = [0, 1, 2, 3, 4, 5] as const
/** One of the two members of each team. */
const each = [ana, bob, gus]

const right = (i: number): Given => [i, four('Danube'), 25]
const wrong = (i: number): Given => [i, four('Rhin'), 25]
const short = (questions: number) => mergeRules({ kinds: { risk: { questions } } })

function setScores(table: Table, ...scores: number[]) {
  scores.forEach((points, i) => setScore(table, i * 2, points))
}

/** A game at the reveal of its first question, which nobody answered. */
function revealed(scores = [300, 200, 100], options: Options = {}) {
  const settings = { actions: true, ...options.settings }
  const table = started({ nicks, teams, ...options, settings })
  ask(table)
  setScores(table, ...scores)
  return table
}

/** What the server answers to a purchase; `target` is the name of a team, or any identifier. */
function buy(table: Table, i: number, price: number, act: Purchase['do'], target = '') {
  const team = table.state.teams.find(({ name }) => name === target)
  const purchase =
    act === 'double' ? { do: act, price } : { do: act, target: team?.id ?? target, price }
  return table.game.buy(table.ids[i]!, purchase)
}
/** An action accepted at the price that the phone shows, and seen on the phone of the buyer. */
function bought(table: Table, i: number, price: number, act: Purchase['do'], target = '') {
  expect(view(table, i).offer).toMatchObject({ price, possible: true })
  expect(buy(table, i, price, act, target)).toBeNull()
  expect(view(table, i).bought).toMatchObject({ do: act, price, by: nicks[i] })
  expect(view(table, i).bought!.target?.name ?? '').toBe(target)
}

const scores = (table: Table) =>
  Object.fromEntries(table.game.hostView().standings.map(({ name, score }) => [name, score]))
const price = (table: Table, i: number) => view(table, i).offer!.price
const targets = (table: Table, i: number) => view(table, i).offer!.targets.map(({ name }) => name)
const freeActions = (table: Table) => everyone(table, (t, i) => view(t, i).freeAction)
/** What the reveal tells: who did what to whom, the stake and the points moved. */
const told = (table: Table) => {
  const { actions } = table.game.hostView()
  for (const own of everyone(table, view)) expect(own.actions).toEqual(actions)
  const lines = actions!.map((action) => {
    const { do: act, team, target, paid, points } = action
    return [team.name, act, target?.name ?? null, paid, points]
  })
  return lines.toSorted((a, b) => String(a[0]).localeCompare(String(b[0])))
}

/** The same game in a new server, from its saved state. */
function restart(table: Table): Table {
  table.game.dispose()
  const state = JSON.parse(JSON.stringify(table.state)) as GameState
  const game = new Game(state, testLibrary(), defaultRules, table.events)
  game.restore()
  return { ...table, state, game }
}

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

describe('what an action does', () => {
  it.each([
    ['right', [right(gus)], 375, 100],
    ['wrong', [wrong(gus)], 150, 0],
    ['silent', [], 175, 0],
    ['one right and one wrong', [right(gus), wrong(gil)], 325, 75],
  ])('[ACTION-01] double, %s', (_, given, after, points) => {
    const table = revealed([400, 300, 200])
    bought(table, gus, 25, 'double')
    ask(table, ...given)
    expect(scores(table)).toEqual({ Reds: 400, Blues: 300, Greens: after })
    expect([gain(table, gus), gain(table, gil)]).toEqual([after - 200, after - 200])
    expect(told(table)).toEqual([['Greens', 'double', null, 25, points]])
  })

  it.each([
    ['both right', [right(bob), right(ana)], 310, 350, 50],
    ['the thief wrong', [wrong(bob), right(ana)], 135, 400, 0],
    ['the target wrong', [right(bob), wrong(ana)], 260, 275, 0],
    ['the target silent', [right(bob)], 260, 300, 0],
    ['the thief silent', [right(ana)], 160, 400, 0],
  ])('[ACTION-02] steal, %s', (_, given, blues, reds, points) => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    ask(table, ...given)
    expect(scores(table)).toEqual({ Reds: reds, Blues: blues, Greens: 100 })
    expect([gain(table, bea), gain(table, abe)]).toEqual([blues - 200, reds - 300])
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, points]])
  })

  it.each([
    ['both right', [right(bob), right(ana)], 260, 300, 100],
    ['the buyer silent', [right(ana)], 160, 300, 100],
    ['the buyer wrong', [wrong(bob), right(ana)], 135, 300, 100],
    ['the target wrong', [right(bob), wrong(ana)], 260, 275, 0],
  ])('[ACTION-03] block, %s', (_, given, blues, reds, points) => {
    const table = revealed()
    bought(table, bob, 40, 'block', 'Reds')
    ask(table, ...given)
    expect(scores(table)).toEqual({ Reds: reds, Blues: blues, Greens: 100 })
    expect([gain(table, bea), gain(table, abe)]).toEqual([blues - 200, reds - 300])
    expect(told(table)).toEqual([['Blues', 'block', 'Reds', 40, points]])
  })

  it.each([
    ['steal', 350, 275],
    ['block', 250, 175],
  ] as const)('[ACTION-04] double against %s', (attack, reds, greens) => {
    const table = revealed()
    bought(table, ana, 50, 'double')
    bought(table, gus, 25, attack, 'Reds')
    ask(table, right(ana), right(gus))
    expect(scores(table)).toEqual({ Reds: reds, Blues: 200, Greens: greens })
  })

  it.each([
    ['steal', 260, 225],
    ['block', 210, 175],
  ] as const)('[ACTION-05] a thief attacked in turn, with %s', (attack, blues, greens) => {
    // Bought in one order or the other, the actions apply in the order of the rules.
    for (const reversed of [false, true]) {
      const table = revealed()
      const steps = [
        () => bought(table, bob, 40, 'steal', 'Reds'),
        () => bought(table, gus, 25, attack, 'Blues'),
      ]
      for (const step of reversed ? steps.reverse() : steps) step()
      ask(table, ...each.map(right))
      expect(scores(table)).toEqual({ Reds: 350, Blues: blues, Greens: greens })
      table.game.dispose()
    }
  })

  it.each([
    // 200 - 40 + 100 + 38, 300 + 75 - 38
    [75, [right(ana), wrong(abe)], 38, 298, 337],
    // 200 - 40 + 100 + 19, 300 + 38 - 19
    [38, [[ana, two('Danube'), 25], wrong(abe)] as Given[], 19, 279, 319],
  ])('[ACTION-06] half of a gain of %d is rounded once', (_, given, stolen, blues, reds) => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    ask(table, right(bob), ...given)
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, stolen]])
    expect(scores(table)).toEqual({ Reds: reds, Blues: blues, Greens: 100 })
  })

  it('[ACTION-07] the last round doubles the gains, not the prices', () => {
    const table = revealed([300, 200, 100], { settings: { lastDouble: true } })
    toRound(table, 1)
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
    bought(table, ana, 50, 'double')
    bought(table, bob, 40, 'steal', 'Reds')
    ask(table, right(ana), right(bob))
    expect(told(table)).toEqual([
      ['Blues', 'steal', 'Reds', 40, 200],
      ['Reds', 'double', null, 50, 200],
    ])
    // 300 - 50 + 400 - 200, 200 - 40 + 200 + 200
    expect(scores(table)).toEqual({ Reds: 450, Blues: 560, Greens: 100 })
  })
})

describe('prices and targets', () => {
  it.each([
    [2, [50, 25]],
    [3, [50, 40, 25]],
    [4, [50, 45, 35, 25]],
    [6, [50, 45, 40, 35, 30, 25]],
  ])('[ACTION-08] the prices of %d teams', (count, prices) => {
    const table = revealed(
      prices.map((_, i) => 900 - i * 100),
      {
        nicks: [...'ABCDEFGHIJKL'].slice(0, count * 2),
        teams: Object.fromEntries(prices.map((_, i) => [`Team ${i}`, [i * 2, i * 2 + 1]])),
      },
    )
    expect(prices.map((_, i) => price(table, i * 2))).toEqual(prices)
    expect(prices.map((_, i) => price(table, i * 2 + 1))).toEqual(prices)
  })

  it('[ACTION-09] the price rises at each action of a round, whatever it is', () => {
    const table = revealed([1000, 500, 400], { rules: short(5) })
    const paid = { first: [] as number[], last: [] as number[] }
    const lasts = [['double'], ['steal', 'Reds'], ['block', 'Blues'], ['steal', 'Blues']] as const
    for (const [act, target] of lasts) {
      paid.first.push(price(table, ana))
      paid.last.push(price(table, gus))
      bought(table, ana, price(table, ana), 'double')
      bought(table, gus, price(table, gus), act, target)
      ask(table)
    }
    expect(paid).toEqual({ first: [50, 75, 100, 125], last: [25, 40, 50, 65] })
    expect(scores(table)).toEqual({ Reds: 650, Blues: 500, Greens: 220 })
    // The last reveal of the round: the next question belongs to the next one.
    expect(table.state.round!.index).toBe(4)
    expect([price(table, ana), price(table, gus)]).toEqual([50, 25])
  })

  it('[ACTION-10] lone players count for nothing and can do nothing', () => {
    const table = revealed([300, 200, 100], { nicks: [...nicks, 'Lou', 'Max'] })
    const lone = [6, 7]
    setScore(table, 6, 500)
    setScore(table, 7, 250)
    const names = table.game.hostView().standings.map(({ name }) => name)
    expect(names).toEqual(['Lou', 'Reds', 'Max', 'Blues', 'Greens'])
    expect(each.map((i) => price(table, i))).toEqual([50, 40, 25])
    expect(each.map((i) => targets(table, i))).toEqual([[], ['Reds'], ['Reds', 'Blues']])
    for (const i of lone) {
      expect(view(table, i).offer).toBeNull()
      expect(buy(table, i, 50, 'double')).toBe('action-refused')
      expect(buy(table, i, 50, 'steal', 'Reds')).toBe('action-refused')
      expect(buy(table, gus, 25, 'steal', table.ids[i])).toBe('action-refused')
      expect(buy(table, gus, 25, 'block', table.ids[i])).toBe('action-refused')
    }
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 100, Lou: 500, Max: 250 })
  })

  it('[ACTION-11] only a team ahead can be attacked, equal scores included', () => {
    const table = started({ nicks, teams, settings: { actions: true } })
    ask(table, [bob, four('Danube'), 5], [gus, four('Danube'), 15])
    setScores(table, 300, 200, 200)
    expect(everyone(table, targets)).toEqual([
      [],
      [],
      ['Reds'],
      ['Reds'],
      ['Reds', 'Blues'],
      ['Reds', 'Blues'],
    ])
    for (const attack of ['steal', 'block'] as const) {
      for (const target of ['Greens', 'Blues', 'nobody']) {
        expect(buy(table, bob, 40, attack, target)).toBe('action-refused')
      }
      for (const target of ['Blues', 'Reds']) {
        expect(buy(table, ana, 50, attack, target)).toBe('action-refused')
      }
    }
    expect(everyone(table, (t, i) => view(t, i).bought)).toEqual(nicks.map(() => null))
    bought(table, ana, 50, 'double')
    ask(table)
    expect(scores(table)).toEqual({ Reds: 250, Blues: 200, Greens: 200 })
  })

  it('[ACTION-12] a team pays with what it has, to the point', () => {
    const table = revealed([300, 200, 24])
    expect(view(table, gus).offer).toMatchObject({ price: 25, possible: false })
    expect(buy(table, gus, 25, 'double')).toBe('action-refused')
    expect(buy(table, gus, 24, 'double')).toBe('action-refused')
    expect(view(table, gus).bought).toBeNull()
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 24 })
    expect(told(table)).toEqual([])
    setScore(table, gus, 25)
    bought(table, gus, 25, 'double')
    ask(table, right(gus))
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 200 })
  })
})

describe('buying', () => {
  it('[ACTION-13] the first tap of the team decides', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    const first = view(table, bob).bought
    expect(buy(table, bea, 40, 'double')).toBeNull()
    expect(view(table, bea).bought).toEqual(first)
    expect(buy(table, bob, 40, 'block', 'Reds')).toBeNull()
    expect(view(table, bob).bought).toEqual(first)
    ask(table, right(ana), right(bob))
    expect(scores(table)).toEqual({ Reds: 350, Blues: 310, Greens: 100 })
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, 50]])
    expect(price(table, bob)).toBe(60) // 50 × 0.75 × 1.5, rounded up: one action was paid for
  })

  it('[ACTION-14] a team is attacked once per question', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    expect(buy(table, gus, 25, 'steal', 'Reds')).toBe('target-taken')
    expect(buy(table, gus, 25, 'block', 'Reds')).toBe('target-taken')
    expect(view(table, gus).bought).toBeNull()
    bought(table, gus, 25, 'steal', 'Blues')
    ask(table, ...each.map(right))
    expect(scores(table)).toEqual({ Reds: 350, Blues: 260, Greens: 225 })
  })

  it('[ACTION-15] is for the reveal only, but not the last one of the game', () => {
    const table = lobby({ nicks, teams, settings: { actions: true }, rules: short(2) })
    const closed = (where: string) => {
      expect(phase(table)).toBe(where)
      expect(everyone(table, (t, i) => view(t, i).offer)).toEqual(nicks.map(() => null))
      for (const [i, cost] of [
        [ana, 50],
        [bob, 40],
        [gus, 25],
      ] as const) {
        expect(buy(table, i, cost, 'double')).toBe('action-refused')
        expect(buy(table, i, cost, 'steal', 'Reds')).toBe('action-refused')
        expect(buy(table, i, cost, 'block', 'Reds')).toBe('action-refused')
      }
    }
    setScores(table, 300, 200, 100)
    closed('lobby')
    table.game.admin({ do: 'start' })
    for (const name of ['intro', 'reading', 'question']) {
      until(table, name)
      closed(name)
    }
    until(table, 'reveal')
    expect(everyone(table, (t, i) => view(t, i).bought)).toEqual(nicks.map(() => null))

    ask(table)
    expect(table.state.round!.index).toBe(1)
    expect(each.map((i) => price(table, i))).toEqual([50, 40, 25])
    until(table, 'ranking')
    closed('ranking')
    table.game.dispose()
  })

  it('[ACTION-15] the last reveal of a round sells for the next one, that of the game nothing', () => {
    const table = revealed([300, 200, 100], { rules: short(2) })
    ask(table)
    expect(table.state.round!.index).toBe(1)
    bought(table, bob, 40, 'double')
    until(table, 'ranking')
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
    ask(table, right(bob))
    expect(table.state.roundIndex).toBe(1)
    expect(table.state.round!.index).toBe(0)
    expect(told(table)).toEqual([['Blues', 'double', null, 40, 100]])
    expect(scores(table)).toEqual({ Reds: 300, Blues: 360, Greens: 100 })

    ask(table)
    expect(everyone(table, (t, i) => view(t, i).offer)).toEqual(nicks.map(() => null))
    for (const i of each) {
      for (const cost of [0, 25, 40, 50, 75]) {
        expect(buy(table, i, cost, 'double')).toBe('action-refused')
      }
    }
    expect(buy(table, gus, 25, 'steal', 'Blues')).toBe('action-refused')
    until(table, 'podium')
    expect(scores(table)).toEqual({ Reds: 300, Blues: 360, Greens: 100 })
  })

  it.each([
    ['without teams', { teams: undefined, settings: { teams: false, actions: true } }],
    ['with one team and lone players', { teams: { Reds: [0, 1] }, settings: { actions: true } }],
    [
      'where the second team has a single member',
      { teams: { Reds: [0, 1], Blues: [2] }, settings: { actions: true } },
    ],
    [
      'with the actions switched off',
      { teams: { Reds: [0, 1], Blues: [2, 3] }, settings: { actions: false } },
    ],
  ])('[ACTION-16] a game %s has no action', (_, options) => {
    const table = started({ nicks: nicks.slice(0, 4), rules: short(2), ...options })
    const sides = () => [...new Set(everyone(table, (t, i) => view(t, i).me.side))]
    const none = () => {
      for (const [i, own] of everyone(table, view).entries()) {
        expect(own).toMatchObject({ offer: null, bought: null, freeAction: false })
        for (const cost of [0, 25, 50]) {
          expect(buy(table, i, cost, 'double')).toBe('action-refused')
          for (const side of sides()) {
            expect(buy(table, i, cost, 'steal', side)).toBe('action-refused')
            expect(buy(table, i, cost, 'block', side)).toBe('action-refused')
          }
        }
      }
    }
    ask(table)
    // Everybody could pay, and somebody is always ahead.
    ;[400, 400, 300, 200].forEach((points, i) => setScore(table, i, points))
    const before = scores(table)
    none()
    ask(table)
    none()
    until(table, 'ranking')
    none()
    ask(table)
    expect(table.state.roundIndex).toBe(1)
    none()
    expect(scores(table)).toEqual(before)
  })

  it('[ACTION-34] a tap at a price that went up is refused', () => {
    const table = revealed()
    expect(price(table, bob)).toBe(40)
    setScore(table, bob, 400)
    expect(buy(table, bob, 40, 'double')).toBe('action-refused')
    expect(view(table, bob)).toMatchObject({ bought: null, offer: { price: 50 } })
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 400, Greens: 100 })
  })

  it('[ACTION-34] a tap at a price that went down pays the lower one', () => {
    const table = revealed()
    setScore(table, bob, 50)
    expect(buy(table, bob, 40, 'double')).toBeNull()
    expect(view(table, bob).bought).toMatchObject({ price: 25 })
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Reds: 300, Blues: 225, Greens: 100 })
  })

  it('[ACTION-34] a tap on a target that went behind is refused', () => {
    const table = revealed()
    expect(targets(table, bob)).toEqual(['Reds'])
    setScore(table, gus, 400)
    setScore(table, ana, 150)
    // Still second, hence the same price: only the target has changed.
    expect(price(table, bob)).toBe(40)
    expect(buy(table, bob, 40, 'steal', 'Reds')).toBe('action-refused')
    expect(view(table, bob).bought).toBeNull()
    ask(table)
    expect(scores(table)).toEqual({ Reds: 150, Blues: 200, Greens: 400 })
  })
})

describe('what the admin does meanwhile', () => {
  const before = { Reds: 300, Blues: 200, Greens: 100 }
  const remove = (table: Table, i: number) => {
    table.away.add(i)
    table.game.admin({ do: 'remove', player: table.ids[i]! })
  }

  it('[ACTION-18] skip during the question gives the stakes back', () => {
    const table = revealed()
    bought(table, ana, 50, 'double')
    bought(table, bob, 40, 'steal', 'Reds')
    bought(table, gus, 25, 'block', 'Blues')
    until(table, 'question')
    for (const i of each) give(table, i, four('Danube'), 0)
    table.game.admin({ do: 'skip' })
    expect(scores(table)).toEqual(before)
    ask(table)
    expect(scores(table)).toEqual(before)
    expect(told(table)).toEqual([])
    expect(each.map((i) => price(table, i))).toEqual([50, 40, 25])
  })

  it('[ACTION-18] skip at the reveal gives everything back', () => {
    const table = revealed([300, 200, 30])
    bought(table, ana, 50, 'double')
    bought(table, bob, 40, 'steal', 'Reds')
    bought(table, gus, 25, 'double')
    ask(table, right(ana), right(bob), wrong(gus))
    expect(scores(table)).toEqual({ Reds: 350, Blues: 360, Greens: 0 })
    table.game.admin({ do: 'skip' })
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 30 })
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 30 })
    expect(told(table)).toEqual([])
    expect(each.map((i) => price(table, i))).toEqual([50, 40, 25])
  })

  it('[ACTION-18] skip at the reveal gives back what was stolen from a team with few points', () => {
    const table = revealed([45, 40, 0])
    bought(table, bob, 40, 'steal', 'Reds')
    setScore(table, ana, 40)
    ask(table, right(ana), right(bob))
    expect(scores(table)).toEqual({ Reds: 90, Blues: 150, Greens: 0 })
    table.game.admin({ do: 'skip' })
    expect(scores(table)).toEqual({ Reds: 40, Blues: 40, Greens: 0 })
  })

  it('[ACTION-28] a free attack against a team that disappears can be used again', () => {
    const table = revealed([300, 200, 100], { rules: short(1), settings: { rounds: 3 } })
    ask(table)
    expect(freeActions(table)).toEqual([false, false, false, false, true, true])
    bought(table, gus, 0, 'steal', 'Reds')
    expect(freeActions(table)).toEqual(nicks.map(() => false))
    for (const i of [ana, abe]) remove(table, i)
    expect([view(table, gus).freeAction, view(table, gus).bought]).toEqual([true, null])
    bought(table, gus, 0, 'double')
  })

  it('[ACTION-28] the reveal goes on without a target that disappears', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    bought(table, gus, 25, 'double')
    ask(table, right(ana), right(bob), right(gus))
    for (const i of [ana, abe]) remove(table, i)
    const { actions } = table.game.hostView()
    expect(actions!.map(({ team }) => team.name)).toEqual(['Greens'])
    table.game.admin({ do: 'skip' })
    expect(scores(table)).toEqual({ Blues: 200, Greens: 100 })
  })

  it('[ACTION-19] skip at the reveal keeps the actions bought for the next question', () => {
    const table = started({ nicks, teams, settings: { actions: true } })
    ask(table, right(gus))
    setScores(table, 300, 200)
    expect(scores(table)).toEqual(before)
    bought(table, bob, 40, 'steal', 'Reds')
    table.game.admin({ do: 'skip' })
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 0 })
    expect(view(table, bea).bought).toMatchObject({ do: 'steal', price: 40, by: 'Bob' })
    ask(table, right(ana), right(bob))
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, 50]])
    expect(scores(table)).toEqual({ Reds: 350, Blues: 310, Greens: 0 })
  })

  it('[ACTION-20] stop during the question gives the stake back', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    until(table, 'question')
    give(table, bob, four('Danube'), 0)
    table.game.admin({ do: 'stop' })
    expect(phase(table)).toBe('podium')
    expect(scores(table)).toEqual(before)
    for (const { podium } of everyone(table, view)) {
      const lines = podium!.map(({ name, score }) => [name, score])
      expect(lines).toEqual(Object.entries(before))
    }
    expect(everyone(table, (t, i) => view(t, i).bought)).toEqual(nicks.map(() => null))
  })

  it('[ACTION-27] a team that has lost its stake pays what it has', () => {
    const table = revealed()
    bought(table, bob, 40, 'double')
    setScore(table, bob, 30)
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
    expect(told(table)).toEqual([['Blues', 'double', null, 30, 100]])
    expect(gain(table, bob)).toBe(170)
  })

  it('[ACTION-27] a stake lowered to 0 is not told as a free action', () => {
    const table = revealed()
    bought(table, bob, 40, 'double')
    setScore(table, bob, 0)
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
    expect(told(table)).toEqual([['Blues', 'double', null, 0, 100]])
    expect(table.game.hostView().actions).toMatchObject([{ free: false }])
  })

  it('[ACTION-27] an attack applies to a target put behind since', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    setScore(table, ana, 50)
    ask(table, right(ana), right(bob))
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, 50]])
    expect(scores(table)).toEqual({ Reds: 100, Blues: 310, Greens: 100 })
  })

  it('[ACTION-28] the action of a team that disappears no longer applies', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    remove(table, bob)
    expect(view(table, bea).bought).toMatchObject({ do: 'steal', price: 40, by: 'Bob' })
    remove(table, bea)
    ask(table, right(ana))
    expect(table.game.hostView().actions).toEqual([])
    expect(scores(table)).toEqual({ Reds: 400, Greens: 100 })
    expect(gain(table, abe)).toBe(100)
  })

  it('[ACTION-28] an attack against a team that disappears is given back', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    remove(table, ana)
    expect(view(table, bob).bought).toMatchObject({ do: 'steal', price: 40 })
    remove(table, abe)
    expect(phase(table)).toBe('reveal')
    expect(view(table, bob).bought).toBeNull()
    expect(scores(table)).toEqual({ Blues: 200, Greens: 100 })
    // First of two teams now, and for its first action.
    bought(table, bob, 50, 'double')
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Blues: 350, Greens: 100 })
    const { actions } = table.game.hostView()
    expect(actions).toMatchObject([{ do: 'double', target: null, paid: 50, points: 100 }])
  })
})

describe('price without rounding noise', () => {
  it('[ACTION-09] the fifth action of the second of four teams costs 125 exactly', () => {
    const table = revealed([3000, 2000, 1000, 100], {
      nicks: [...nicks, 'Zoe', 'Zac'],
      teams: { ...teams, Whites: [6, 7] },
    })
    for (const amount of [45, 65, 85, 105, 125]) {
      bought(table, bob, amount, 'double')
      ask(table)
      setScores(table, 3000, 2000, 1000, 100)
    }
  })
})

describe('server restart', () => {
  it('[ACTION-21] during the reveal, keeps the action', () => {
    const first = revealed()
    first.events.save.mockClear()
    bought(first, bob, 40, 'steal', 'Reds')
    expect(first.events.save).toHaveBeenCalled()
    const table = restart(first)
    const kept = { do: 'steal', price: 40, by: 'Bob', target: { name: 'Reds' } }
    expect(view(table, bea).bought).toMatchObject(kept)
    table.game.admin({ do: 'resume' })
    pass(table, 4)
    expect(phase(table)).toBe('reveal')
    expect(buy(table, bea, 40, 'double')).toBeNull()
    expect(view(table, bea).bought).toMatchObject(kept)
    ask(table, right(ana), right(bob))
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, 50]])
    expect(scores(table)).toEqual({ Reds: 350, Blues: 310, Greens: 100 })
  })

  it('[ACTION-21] during the question, cancels the action', () => {
    const first = revealed()
    bought(first, bob, 40, 'steal', 'Reds')
    until(first, 'question')
    give(first, bob, four('Danube'), 0)
    const table = restart(first)
    expect(view(table, bob).bought).toBeNull()
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 100 })
    table.game.admin({ do: 'resume' })
    ask(table, right(ana), right(bob))
    expect(told(table)).toEqual([])
    expect(scores(table)).toEqual({ Reds: 400, Blues: 300, Greens: 100 })
    expect(price(table, bob)).toBe(40)
  })

  it('[ACTION-21] during the ranking, keeps the free action', () => {
    const first = revealed([300, 200, 100], { rules: short(1) })
    until(first, 'ranking')
    const free = [false, false, false, false, true, true]
    expect(freeActions(first)).toEqual(free)
    const table = restart(first)
    expect(phase(table)).toBe('ranking')
    expect(freeActions(table)).toEqual(free)
  })

  it('[ACTION-36] opens a game saved before the actions existed', () => {
    const first = revealed()
    const old = first.state as unknown as Record<string, unknown>
    delete old['bought']
    delete (old['settings'] as Record<string, unknown>)['actions']
    for (const asked of first.state.history) {
      delete asked.round
      delete asked.actions
    }
    const table = restart(first)
    expect(phase(table)).toBe('reveal')
    expect(told(table)).toEqual([])
    table.game.admin({ do: 'resume' })
    expect(view(table, bob).offer).toBeNull()
    expect(buy(table, bob, 100, 'double')).toBe('action-refused')
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Reds: 300, Blues: 300, Greens: 100 })
    until(table, 'ranking')
    expect(freeActions(table)).toEqual(nicks.map(() => false))
  })
})

describe('"I was right"', () => {
  const accept = (table: Table, i: number) => {
    table.game.claim(table.ids[i]!)
    const [claim] = table.game.hostView().claims
    expect(claim).toMatchObject({ nick: nicks[i] })
    table.game.admin({ do: 'claim', id: claim!.id, accept: true })
  }

  it('[ACTION-22] does not play double again', () => {
    const table = revealed()
    bought(table, gus, 25, 'double')
    ask(table, [gus, typed('Istros'), 25])
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 50 })
    accept(table, gus)
    // 100 - 25 + 150: the penalty is given back, not the stake.
    expect(scores(table)).toEqual({ Reds: 300, Blues: 200, Greens: 225 })
  })

  it('[ACTION-23] does not change what was stolen', () => {
    const table = revealed()
    bought(table, bob, 40, 'steal', 'Reds')
    ask(table, right(ana), [abe, typed('Istros'), 25], right(bob))
    expect(scores(table)).toEqual({ Reds: 337, Blues: 298, Greens: 100 })
    accept(table, abe)
    // The own gain of Reds goes from 75 to 150.
    expect(scores(table)).toEqual({ Reds: 412, Blues: 298, Greens: 100 })
    expect(told(table)).toEqual([['Blues', 'steal', 'Reds', 40, 38]])
  })
})

describe('the free action', () => {
  const [none, one] = [
    [false, false],
    [true, true],
  ]

  it('[ACTION-24] goes to the last team, and only to it', () => {
    const table = revealed([300, 200, 100], { rules: short(2) })
    ask(table)
    expect(freeActions(table)).toEqual([...none, ...none, ...none])
    until(table, 'ranking')
    expect(freeActions(table)).toEqual([...none, ...none, ...one])
  })

  it('[ACTION-24] never goes to a lone player', () => {
    const table = revealed([300, 200, 100], { nicks: [...nicks, 'Lou'], rules: short(2) })
    ask(table)
    expect(table.game.hostView().standings.at(-1)!.name).toBe('Lou')
    until(table, 'ranking')
    expect(freeActions(table)).toEqual([...none, ...none, ...one, false])
  })

  it('[ACTION-24] goes to the team just above when nobody of the last one is connected', () => {
    const table = revealed([300, 200, 100], { rules: short(2) })
    table.away.add(gus).add(gil)
    ask(table)
    until(table, 'ranking')
    expect(freeActions(table)).toEqual([...none, ...one, ...none])
  })

  /** At the first reveal of the second round, Greens being the last at the end of the first. */
  const second = (scores: number[]) => {
    const table = revealed(scores, { settings: { rounds: 3 } })
    toRound(table, 1)
    expect(freeActions(table)).toEqual([...none, ...none, ...one])
    ask(table)
    return table
  }

  it('[ACTION-25] costs nothing, and does not count as a repetition', () => {
    const table = second([500, 400, 0])
    ask(table)
    expect(view(table, gus)).toMatchObject({
      freeAction: true,
      offer: { price: 0, free: true, possible: true },
    })
    bought(table, gus, 0, 'double')
    expect(view(table, gil).bought).toMatchObject({ price: 0, free: true })
    expect(freeActions(table)).toEqual([...none, ...none, ...none])
    ask(table, right(gus))
    expect(told(table)).toEqual([['Greens', 'double', null, 0, 100]])
    expect(scores(table)).toEqual({ Reds: 500, Blues: 400, Greens: 200 })
    expect(view(table, gus).offer).toMatchObject({ price: 25, free: false })
    bought(table, gus, 25, 'double')
    ask(table, right(gus))
    expect(scores(table)).toEqual({ Reds: 500, Blues: 400, Greens: 375 })
  })

  it('[ACTION-25] does not allow to attack a team behind', () => {
    const table = second([300, 200, 100])
    setScore(table, gus, 250)
    expect(targets(table, gus)).toEqual(['Reds'])
    expect(buy(table, gus, 0, 'steal', 'Blues')).toBe('action-refused')
    expect(view(table, gus)).toMatchObject({ bought: null, freeAction: true })
    bought(table, gus, 0, 'steal', 'Reds')
  })

  it('[ACTION-26] is lost at the next ranking, and given back with a skipped question', () => {
    const table = second([300, 200, 100])
    setScores(table, 300, 50, 100)
    until(table, 'ranking')
    expect(table.state.roundIndex).toBe(1)
    expect(freeActions(table)).toEqual([...none, ...one, ...none])

    ask(table)
    expect(table.state.roundIndex).toBe(2)
    expect(view(table, gus).offer).toMatchObject({ price: 40, free: false })
    bought(table, bob, 0, 'double')
    expect(freeActions(table)).toEqual([...none, ...none, ...none])
    until(table, 'question')
    table.game.admin({ do: 'skip' })
    expect(freeActions(table)).toEqual([...none, ...one, ...none])
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 50, Greens: 100 })
    expect(told(table)).toEqual([])
    expect(view(table, bob).offer).toMatchObject({ price: 0, free: true, possible: true })

    // Once more, cancelled at the reveal this time.
    bought(table, bob, 0, 'double')
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Reds: 300, Blues: 250, Greens: 100 })
    table.game.admin({ do: 'skip' })
    expect(scores(table)).toEqual({ Reds: 300, Blues: 50, Greens: 100 })
    expect(freeActions(table)).toEqual([...none, ...one, ...none])
    ask(table)
    bought(table, bob, 0, 'double')
  })

  it('[ACTION-26] a team never holds more than one', () => {
    const table = second([300, 200, 100])
    while (table.state.round!.index < 7) ask(table)
    bought(table, gus, 0, 'double')
    until(table, 'ranking')
    expect(view(table, gil).bought).toMatchObject({ do: 'double', free: true })
    expect(freeActions(table)).toEqual([...none, ...none, ...one])
    until(table, 'question')
    table.game.admin({ do: 'skip' })
    expect(freeActions(table)).toEqual([...none, ...none, ...one])
    ask(table)
    bought(table, gus, 0, 'double')
    expect(freeActions(table)).toEqual([...none, ...none, ...none])
  })

  it('[ACTION-16] nothing is left of it once there is a single team', () => {
    const table = second([300, 200, 100])
    expect(freeActions(table)).toEqual([...none, ...none, ...one])
    for (const i of [ana, abe, bob, bea]) {
      table.away.add(i)
      table.game.admin({ do: 'remove', player: table.ids[i]! })
    }
    expect(view(table, gus)).toMatchObject({ offer: null, freeAction: false })
    expect(buy(table, gus, 100, 'double')).toBe('action-refused')
  })
})

describe('the rules file', () => {
  it('[ACTION-35] sets the price, the share of the last team, the growth, the step and the theft', () => {
    const actions = { price: 60, last: 0.25, growth: 1, step: 20, stolen: 0.25 }
    const table = revealed([300, 200, 100], { rules: mergeRules({ actions }) })
    // 60, 37.5 and 15, rounded up to a multiple of 20.
    expect(each.map((i) => price(table, i))).toEqual([60, 40, 20])
    bought(table, ana, 60, 'double')
    bought(table, bob, 40, 'steal', 'Reds')
    bought(table, gus, 20, 'double')
    ask(table, right(ana), right(bob), right(gus))
    // A quarter of 200: 300 - 60 + 200 - 50, 200 - 40 + 100 + 50, 100 - 20 + 200.
    expect(scores(table)).toEqual({ Reds: 390, Blues: 310, Greens: 280 })
    // 120, 75 and 30.
    expect(each.map((i) => price(table, i))).toEqual([120, 80, 40])
  })

  it('[ACTION-35] is refused at the start with a step of 0', () => {
    const folder = mkdtempSync(join(tmpdir(), 'quiz-'))
    const start = (step: number) => {
      writeFileSync(join(folder, 'rules.json'), JSON.stringify({ actions: { step } }))
      return readConfig({ DATA_DIR: folder })
    }
    expect(start(10).rules.actions.step).toBe(10)
    expect(() => start(0)).toThrow('rules.actions.step')
    expect(() => mergeRules({ actions: { stolen: 1.5 } })).toThrow('rules.actions.stolen')
    expect(mergeRules({ actions: { stolen: 1 } }).actions.stolen).toBe(1)
  })
})
