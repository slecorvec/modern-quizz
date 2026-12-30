import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readConfig } from '../server/config.ts'
import { Game, type GameState } from '../server/game.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import { actions, type Action, type Purchase } from '../shared/types.ts'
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
  teamId,
  toRound,
  two,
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

/** What the server answers to a purchase; `target` is the name of a side, or any identifier. */
function buy(table: Table, i: number, price: number, act: Purchase['do'], target = '') {
  const team = table.game.hostView().standings.find(({ name }) => name === target)
  const purchase =
    act === 'double' ? { do: act, price } : { do: act, target: team?.id ?? target, price }
  return table.game.buy(table.ids[i]!, purchase)
}
/** What the phone shows on a button: the price, 0 when it is free, or why it is not possible. */
function shown(table: Table, i: number, act: Action) {
  const { price, actions } = view(table, i).offer!
  const { free, why } = actions[act]
  return why ?? (free ? 0 : price)
}
const buttons = (table: Table, i: number) => actions.map((act) => shown(table, i, act))
/** An action accepted at the price that the phone shows, and seen on the phone of the buyer. */
function bought(table: Table, i: number, price: number, act: Purchase['do'], target = '') {
  expect(shown(table, i, act)).toBe(price)
  expect(buy(table, i, price, act, target)).toBeNull()
  expect(view(table, i).bought).toMatchObject({ do: act, price, by: view(table, i).me.nick })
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

  it('[SCORE-09] the part of speed follows what the actions do to the gain', () => {
    const quick = four('Danube')
    /** Reds are right at 2 s: 150, of which 50 for speed. */
    const bonus = (...acts: (readonly [number, Purchase['do'], string?])[]) => {
      const table = revealed()
      for (const [i, act, target] of acts) bought(table, i, price(table, i), act, target)
      ask(table, [ana, quick, 2], [abe, quick, 2], [bob, quick, 2])
      const told = [ana, abe, bob].map((i) => view(table, i).result!.bonus)
      table.game.dispose()
      return told
    }
    expect(bonus()).toEqual([50, 50, 50])
    expect(bonus([ana, 'double'])).toEqual([100, 100, 50])
    expect(bonus([bob, 'block', 'Reds'])).toEqual([0, 0, 50])
    expect(bonus([bob, 'steal', 'Reds'])).toEqual([25, 25, 50])
    expect(bonus([ana, 'double'], [bob, 'steal', 'Reds'])).toEqual([50, 50, 50])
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

  it.each([
    [3, 40],
    [4, 45],
  ])('[ACTION-09] the price does not rise with the uses, with %d teams', (count, cost) => {
    const table = revealed([1000, 800, 200, 100].slice(0, count), {
      nicks: [...nicks, 'Zoe', 'Zac'].slice(0, count * 2),
      teams: count === 4 ? { ...teams, Whites: [6, 7] } : teams,
    })
    for (const [act, target] of [['double'], ['steal', 'Reds'], ['block', 'Reds']] as const) {
      bought(table, bob, cost, act, target)
      ask(table)
    }
    expect(table.state.roundIndex).toBe(0)
    expect(scores(table)).toMatchObject({ Reds: 1000, Blues: 800 - 3 * cost })
  })

  it('[ACTION-10] lone players count like teams', () => {
    const table = revealed([300, 200, 100], { nicks: [...nicks, 'Lou', 'Max'] })
    const [lou, max] = [6, 7] as const
    setScore(table, lou, 500)
    setScore(table, max, 250)
    const order = ['Lou', 'Reds', 'Max', 'Blues', 'Greens']
    expect(table.game.hostView().standings.map(({ name }) => name)).toEqual(order)
    const ranked = [lou, ana, max, bob, gus]
    expect(ranked.map((i) => price(table, i))).toEqual([50, 45, 40, 35, 25])
    expect(ranked.map((i) => targets(table, i))).toEqual(order.map((_, i) => order.slice(0, i)))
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
    expect(buttons(table, gus)).toEqual(['dear', 'dear', 'dear'])
    expect(price(table, gus)).toBe(25)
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
    // Neither the action of the team-mate, nor the second one, has been used.
    expect(buttons(table, bob)).toEqual([40, 'used', 40])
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
    ['of a single player', { nicks: ['Ana'], settings: { actions: true } }],
    [
      'of a single team',
      { nicks: ['Ana', 'Abe'], teams: { Reds: [0, 1] }, settings: { actions: true } },
    ],
    [
      'with the actions switched off',
      { nicks: [...nicks, 'Lou'], teams: { Reds: [0, 1], Blues: [2, 3] }, settings: { actions: false } },
    ],
    ['without teams, the actions switched off', { nicks, settings: { actions: false } }],
  ])('[ACTION-16] a game %s has no action', (_, options) => {
    const table = started({ rules: short(2), ...options })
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
    table.ids.forEach((_, i) => setScore(table, i, 400 - 50 * i))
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
    expect(buttons(table, ana)).toEqual([50, 'first', 'first'])
    expect(each.slice(1).map((i) => buttons(table, i))).toEqual([
      [40, 40, 40],
      [25, 25, 25],
    ])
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
    expect(each.map((i) => shown(table, i, 'double'))).toEqual([50, 40, 25])
    expect(shown(table, bob, 'steal')).toBe(40)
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
    for (const i of [ana, abe]) remove(table, i)
    expect([view(table, gus).freeAction, view(table, gus).bought]).toEqual([true, null])
    bought(table, gus, 0, 'steal', 'Blues')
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
    // First of two teams now: nobody is left to steal from.
    expect(buttons(table, bob)).toEqual([50, 'first', 'first'])
    bought(table, bob, 50, 'double')
    ask(table, right(bob))
    expect(scores(table)).toEqual({ Blues: 350, Greens: 100 })
    const { actions } = table.game.hostView()
    expect(actions).toMatchObject([{ do: 'double', target: null, paid: 50, points: 100 }])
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
    expect(shown(table, bob, 'steal')).toBe(40)
  })

  it('[ACTION-21] during the ranking, keeps the free actions', () => {
    const first = revealed([300, 200, 100], { rules: short(1) })
    until(first, 'ranking')
    const free = [false, false, false, false, true, true]
    expect(freeActions(first)).toEqual(free)
    const table = restart(first)
    expect(phase(table)).toBe('ranking')
    expect(freeActions(table)).toEqual(free)
    table.game.admin({ do: 'resume' })
    ask(table)
    expect(buttons(table, gus)).toEqual([0, 0, 0])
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

describe('the free actions', () => {
  const [none, one] = [
    [false, false],
    [true, true],
  ]

  it('[ACTION-24] go to the last team, and only to it', () => {
    const table = revealed([300, 200, 100], { rules: short(2) })
    ask(table)
    expect(freeActions(table)).toEqual([...none, ...none, ...none])
    until(table, 'ranking')
    expect(freeActions(table)).toEqual([...none, ...none, ...one])
  })

  it('[ACTION-24] go to a lone player behind the teams', () => {
    const table = revealed([300, 200, 100], { nicks: [...nicks, 'Lou'], rules: short(2) })
    ask(table)
    expect(table.game.hostView().standings.at(-1)!.name).toBe('Lou')
    until(table, 'ranking')
    expect(freeActions(table)).toEqual([...none, ...none, ...none, true])
  })

  it('[ACTION-24] go to the team just above when nobody of the last one is connected', () => {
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

  it('[ACTION-25] cost nothing, and leave the right to buy the same ones', () => {
    const table = second([500, 400, 0])
    ask(table)
    expect(buttons(table, gus)).toEqual([0, 0, 0])
    bought(table, gus, 0, 'double')
    expect(view(table, gil).bought).toMatchObject({ price: 0, free: true })
    ask(table, right(gus))
    expect(told(table)).toEqual([['Greens', 'double', null, 0, 100]])
    expect(scores(table)).toEqual({ Reds: 500, Blues: 400, Greens: 200 })
    expect(buttons(table, gus)).toEqual([25, 0, 0])
    expect(buy(table, gus, 0, 'double')).toBe('action-refused')
    bought(table, gus, 25, 'double')
    ask(table, right(gus))
    expect(scores(table)).toEqual({ Reds: 500, Blues: 400, Greens: 375 })
    expect(buttons(table, gus)).toEqual(['used', 0, 0])
  })

  it('[ACTION-25] do not allow to attack a team behind', () => {
    const table = second([300, 200, 100])
    setScore(table, gus, 250)
    expect(targets(table, gus)).toEqual(['Reds'])
    expect(buy(table, gus, 0, 'steal', 'Blues')).toBe('action-refused')
    expect(view(table, gus)).toMatchObject({ bought: null, freeAction: true })
    bought(table, gus, 0, 'steal', 'Reds')
  })

  it('[ACTION-26] are lost at the next ranking, and given back with a skipped question', () => {
    const table = second([300, 200, 100])
    setScores(table, 300, 50, 100)
    until(table, 'ranking')
    expect(table.state.roundIndex).toBe(1)
    expect(freeActions(table)).toEqual([...none, ...one, ...none])

    ask(table)
    expect(table.state.roundIndex).toBe(2)
    expect(buttons(table, gus)).toEqual([40, 40, 40])
    expect(buttons(table, bob)).toEqual([0, 0, 0])
    bought(table, bob, 0, 'double')
    until(table, 'question')
    table.game.admin({ do: 'skip' })
    expect(freeActions(table)).toEqual([...none, ...one, ...none])
    ask(table)
    expect(scores(table)).toEqual({ Reds: 300, Blues: 50, Greens: 100 })
    expect(told(table)).toEqual([])
    expect(buttons(table, bob)).toEqual([0, 0, 0])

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

  it('[ACTION-26] a team never holds two of the same', () => {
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
    ask(table)
    expect(buttons(table, gus)).toEqual([25, 0, 0])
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

describe('the right to each action', () => {
  /** One game with short rounds: every reveal can be reached quickly. */
  const long = (scores = [300, 200, 100], options: Options = {}) =>
    revealed(scores, { rules: short(3), ...options, settings: { rounds: 6, ...options.settings } })

  it('[ACTION-47] each action once per game, whoever buys it in the side', () => {
    const table = long([900, 500, 300])
    bought(table, bob, 40, 'steal', 'Reds')
    ask(table)
    const later = [40, 'used', 40]
    expect([bob, bea].map((i) => buttons(table, i))).toEqual([later, later])
    for (const i of [bob, bea]) {
      expect(buy(table, i, 40, 'steal', 'Reds')).toBe('action-refused')
      expect(buy(table, i, 1000, 'steal', 'Reds')).toBe('action-refused')
    }
    expect(view(table, bob).bought).toBeNull()
    // Each side has its own.
    bought(table, gus, 25, 'steal', 'Reds')
    ask(table)
    expect(scores(table)).toEqual({ Reds: 900, Blues: 460, Greens: 275 })
    toRound(table, 1)
    ask(table)
    expect(buttons(table, bea)).toEqual(later)
    bought(table, bea, 40, 'block', 'Reds')
    ask(table)
    bought(table, bob, 40, 'double')
    ask(table)
    toRound(table, 5)
    ask(table)
    expect([bob, bea].map((i) => buttons(table, i))).toEqual(Array(2).fill(['used', 'used', 'used']))
    for (const act of actions) expect(buy(table, bob, 40, act, 'Reds')).toBe('action-refused')
    expect(scores(table)).toEqual({ Reds: 900, Blues: 380, Greens: 275 })
  })

  it('[ACTION-47] each action once per game, without teams', () => {
    const table = started({ nicks: ['Ana', 'Bob', 'Cleo'], settings: { actions: true } })
    ask(table)
    ;[300, 200, 100].forEach((points, i) => setScore(table, i, points))
    bought(table, 0, 50, 'double')
    bought(table, 1, 40, 'block', 'Ana')
    ask(table)
    expect(everyone(table, buttons)).toEqual([
      ['used', 'first', 'first'],
      [40, 40, 'used'],
      [25, 25, 25],
    ])
    expect(buy(table, 0, 50, 'double')).toBe('action-refused')
  })

  it('[ACTION-48] the free ones come back at each round, and use up nothing', () => {
    const table = long([900, 500, 300])
    bought(table, gus, 25, 'double')
    ask(table)
    expect(buttons(table, gus)).toEqual(['used', 25, 25])
    for (const round of [1, 2]) {
      toRound(table, round)
      expect(freeActions(table)).toEqual([false, false, false, false, true, true])
      ask(table)
      expect(buttons(table, gus)).toEqual([0, 0, 0])
      expect(buttons(table, bob)).toEqual([40, 40, 40])
      for (const act of actions) {
        bought(table, gus, 0, act, act === 'double' ? '' : 'Reds')
        // The third one is for the first question of the next round.
        if (act !== 'block') ask(table)
      }
      if (round === 1) expect(scores(table)['Greens']).toBe(275)
    }
    // Greens are not last any more: Blues are.
    setScore(table, gus, 600)
    toRound(table, 3)
    expect(freeActions(table)).toEqual([false, false, true, true, false, false])
    ask(table)
    expect(buttons(table, gus)).toEqual(['used', 40, 40])
    bought(table, gus, 40, 'steal', 'Reds')
    ask(table)
    expect(buttons(table, gus)).toEqual(['used', 'used', 40])
  })

  it('[ACTION-49] a cancelled question gives the rights back, paid or free, and those only', () => {
    const table = long([900, 500, 300], { rules: short(6) })
    bought(table, bob, 40, 'double')
    toRound(table, 1)
    ask(table)
    bought(table, gus, 0, 'steal', 'Reds')
    ask(table)
    const before = { blues: ['used', 40, 40], greens: [0, 25, 0] }
    const seen = () => ({ blues: buttons(table, bob), greens: buttons(table, gus) })
    expect(seen()).toEqual(before)
    const act = () => {
      bought(table, bob, 40, 'steal', 'Reds')
      bought(table, gus, 0, 'block', 'Blues')
    }
    act()
    ask(table, right(ana), right(bob))
    expect(seen()).toEqual({ blues: ['used', 'used', 40], greens: [0, 25, 25] })
    table.game.admin({ do: 'skip' })
    ask(table)
    expect(seen()).toEqual(before)
    act()
    until(table, 'question')
    table.game.admin({ do: 'skip' })
    ask(table)
    expect(seen()).toEqual(before)
    expect(scores(table)).toEqual({ Reds: 900, Blues: 460, Greens: 300 })
  })

  it('[ACTION-49] the right comes back with a target that disappears, and nothing is spent by a stop', () => {
    const table = long([900, 500, 300])
    bought(table, gus, 25, 'steal', 'Reds')
    for (const i of [ana, abe]) {
      table.away.add(i)
      table.game.admin({ do: 'remove', player: table.ids[i]! })
    }
    expect(view(table, gus).bought).toBeNull()
    expect(buttons(table, gus)).toEqual([25, 25, 25])
    bought(table, gus, 25, 'steal', 'Blues')
    table.game.admin({ do: 'stop' })
    expect(scores(table)).toEqual({ Blues: 500, Greens: 300 })
    expect(view(table, gus).bought).toBeNull()
  })

  it('[ACTION-50] a restart forgets nothing', () => {
    const first = long([900, 500, 300])
    toRound(first, 1)
    ask(first)
    bought(first, bob, 40, 'double')
    bought(first, gus, 0, 'steal', 'Reds')
    ask(first)
    const table = restart(first)
    table.game.admin({ do: 'resume' })
    expect(buttons(table, bob)).toEqual(['used', 40, 40])
    expect(buttons(table, gus)).toEqual([0, 25, 0])
  })

  it('[ACTION-50] a game of the version whose price rose: what was bought is used', () => {
    const first = long([900, 500, 300])
    bought(first, bob, 40, 'double')
    ask(first)
    // Twice in the same round, as that version allowed.
    const [asked] = first.state.history.slice(-1)
    first.state.history.push({ ...asked!, actions: asked!.actions!.map((one) => ({ ...one, price: 60 })) })
    const table = restart(first)
    table.game.admin({ do: 'resume' })
    expect(buttons(table, bob)).toEqual(['used', 40, 40])
    expect(buttons(table, gus)).toEqual([25, 25, 25])
  })
})

describe('the rules file', () => {
  it('[ACTION-35] sets the price, the share of the last team, the step and the theft', () => {
    const actions = { price: 60, last: 0.25, step: 20, stolen: 0.25 }
    const table = revealed([300, 200, 100], { rules: mergeRules({ actions }) })
    // 60, 37.5 and 15, rounded up to a multiple of 20.
    expect(each.map((i) => price(table, i))).toEqual([60, 40, 20])
    bought(table, ana, 60, 'double')
    bought(table, bob, 40, 'steal', 'Reds')
    bought(table, gus, 20, 'double')
    ask(table, right(ana), right(bob), right(gus))
    // A quarter of 200: 300 - 60 + 200 - 50, 200 - 40 + 100 + 50, 100 - 20 + 200.
    expect(scores(table)).toEqual({ Reds: 390, Blues: 310, Greens: 280 })
  })

  it('[ACTION-35] still starts with the growth of the older versions, which does nothing', () => {
    const table = revealed([300, 200, 100], { rules: mergeRules({ actions: { growth: 1, step: 10 } }) })
    expect(table.game['rules'].actions).toEqual({ price: 50, last: 0.5, step: 10, stolen: 0.5 })
    bought(table, bob, 40, 'double')
    ask(table)
    expect(shown(table, bob, 'steal')).toBe(40)
    expect(() => mergeRules({ actions: { growths: 1 } })).toThrow('rules.actions.growths')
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

describe('lone players', () => {
  const alone = ['Ana', 'Bob', 'Cleo']
  const cleo = 2

  /** At the reveal of the first question, without teams, or with those given. */
  const scored = (points: number[], options: Options = {}) => {
    const settings = { actions: true, ...options.settings }
    const table = started({ nicks: alone, ...options, settings })
    ask(table)
    points.forEach((to, i) => setScore(table, i, to))
    return table
  }

  it('[ACTION-38] act and are attacked without teams', () => {
    const table = scored([300, 200, 100])
    const [ana, bob] = [0, 1] as const
    expect(everyone(table, price)).toEqual([50, 40, 25])
    expect(everyone(table, targets)).toEqual([[], ['Ana'], ['Ana', 'Bob']])
    bought(table, bob, 40, 'steal', 'Ana')
    expect(buy(table, cleo, 25, 'block', 'Ana')).toBe('target-taken')
    bought(table, cleo, 25, 'block', 'Bob')
    ask(table, right(ana), right(bob), right(cleo))
    expect(told(table)).toEqual([
      ['Bob', 'steal', 'Ana', 40, 50],
      ['Cleo', 'block', 'Bob', 25, 100],
    ])
    expect(scores(table)).toEqual({ Ana: 350, Bob: 210, Cleo: 175 })
    expect(everyone(table, gain)).toEqual([50, 10, 75])
    expect(everyone(table, price)).toEqual([50, 40, 25])

    bought(table, ana, 50, 'double')
    ask(table, right(ana))
    expect(told(table)).toEqual([['Ana', 'double', null, 50, 100]])
    expect(scores(table)).toEqual({ Ana: 500, Bob: 210, Cleo: 175 })
  })

  it.each([
    ['the thief wrong', [wrong(1), right(0)], { Ana: 400, Bob: 135, Cleo: 100 }],
    ['the target wrong', [right(1), wrong(0)], { Ana: 275, Bob: 260, Cleo: 100 }],
  ])('[ACTION-38] an attack is lost, %s', (_, given, after) => {
    const table = scored([300, 200, 100])
    bought(table, 1, 40, 'steal', 'Ana')
    ask(table, ...given)
    expect(told(table)).toEqual([['Bob', 'steal', 'Ana', 40, 0]])
    expect(scores(table)).toEqual(after)
  })

  it('[ACTION-39] one team and two lone players attack one another', () => {
    const table = scored([300, 300, 200, 100], {
      nicks: ['Ana', 'Abe', 'Lou', 'Max'],
      teams: { Reds: [0, 1] },
    })
    const [ana, abe, lou, max] = [0, 1, 2, 3] as const
    expect(everyone(table, price)).toEqual([50, 50, 40, 25])
    expect(view(table, max).offer!.targets).toMatchObject([
      { id: teamId(table, 'Reds'), name: 'Reds', badge: 0 },
      { id: table.ids[lou], name: 'Lou', badge: null },
    ])
    bought(table, lou, 40, 'steal', 'Reds')
    bought(table, max, 25, 'block', 'Lou')
    ask(table, right(ana), right(lou), right(max))
    expect(told(table)).toEqual([
      ['Lou', 'steal', 'Reds', 40, 50],
      ['Max', 'block', 'Lou', 25, 100],
    ])
    expect(scores(table)).toEqual({ Reds: 350, Lou: 210, Max: 175 })

    setScore(table, lou, 400)
    expect(targets(table, abe)).toEqual(['Lou'])
    bought(table, abe, 40, 'steal', 'Lou')
    expect(buy(table, ana, 40, 'double')).toBeNull()
    expect(view(table, ana).bought).toMatchObject({ do: 'steal', by: 'Abe', target: { name: 'Lou' } })
    ask(table, right(ana), right(lou))
    expect(told(table)).toEqual([['Reds', 'steal', 'Lou', 40, 50]])
    expect(scores(table)).toEqual({ Reds: 460, Lou: 450, Max: 175 })
  })

  /** 40 players, the first one having the most points. */
  const crowd = () => {
    const names = Array.from({ length: 40 }, (_, i) => `P${i + 1}`)
    return { names, table: scored(names.map((_, i) => 1000 - 10 * i), { nicks: names }) }
  }

  it('[ACTION-40] a phone offers the thirty just ahead', () => {
    const { names, table } = crowd()
    expect(targets(table, 1)).toEqual(['P1'])
    expect(targets(table, 30)).toEqual(names.slice(0, 30))
    expect(targets(table, 39)).toEqual(names.slice(9, 39))
    expect([price(table, 0), price(table, 39)]).toEqual([50, 25])
    expect(buy(table, 39, 25, 'steal', 'P1')).toBe('action-refused')
    bought(table, 39, 25, 'steal', 'P10')
  })

  it('[ACTION-46] many actions: a phone is only told of its own', () => {
    const { names, table } = crowd()
    names.forEach((_, i) => i < 39 && bought(table, i, price(table, i), 'double'))
    bought(table, 39, 25, 'steal', 'P10')
    expect(table.events.told.mock.calls).toEqual(table.ids.map((id) => [[id]]))
    ask(table)
    expect(table.game.hostView().actions).toHaveLength(40)
    const seen = (i: number) => view(table, i).actions!.map(({ team, do: act }) => [team.name, act])
    expect(seen(0)).toEqual([['P1', 'double']])
    expect(seen(9)).toEqual([['P10', 'double'], ['P40', 'steal']])
    expect(seen(39)).toEqual([['P40', 'steal']])
  })

  it('[ACTION-46] the whole team is told of a purchase, and nobody else', () => {
    const table = revealed()
    table.events.changed.mockClear()
    bought(table, bob, 40, 'double')
    expect(table.events.told.mock.calls).toEqual([[[table.ids[bob], table.ids[bea]]]])
    expect(table.events.changed).not.toHaveBeenCalled()
  })

  describe('after an attack of Bob on Ana', () => {
    const [ana, bob] = [0, 1] as const
    const before = { Ana: 300, Bob: 200, Cleo: 100 }
    const attacked = () => {
      const table = scored([300, 200, 100])
      bought(table, bob, 40, 'steal', 'Ana')
      return table
    }
    const remove = (table: Table, i: number) => {
      table.away.add(i)
      table.game.admin({ do: 'remove', player: table.ids[i]! })
    }

    it('[ACTION-41] skip gives everything back, during the question and at the reveal', () => {
      const table = attacked()
      until(table, 'question')
      table.game.admin({ do: 'skip' })
      ask(table)
      expect(told(table)).toEqual([])
      expect(scores(table)).toEqual(before)
      bought(table, bob, 40, 'steal', 'Ana')
      ask(table, right(ana), right(bob))
      expect(scores(table)).toEqual({ Ana: 350, Bob: 310, Cleo: 100 })
      table.game.admin({ do: 'skip' })
      expect(scores(table)).toEqual(before)
    })

    it('[ACTION-41] a restart keeps the action', () => {
      const table = restart(attacked())
      expect(view(table, bob).bought).toMatchObject({ do: 'steal', target: { name: 'Ana' } })
      table.game.admin({ do: 'resume' })
      ask(table, right(ana), right(bob))
      expect(scores(table)).toEqual({ Ana: 350, Bob: 310, Cleo: 100 })
    })

    it('[ACTION-41] nothing is left of it without its buyer', () => {
      const table = attacked()
      remove(table, bob)
      ask({ ...table, ids: table.ids.toSpliced(bob, 1) }, right(ana))
      expect(table.game.hostView().actions).toEqual([])
      expect(scores(table)).toEqual({ Ana: 400, Cleo: 100 })
    })

    it('[ACTION-41] it is given back without its target', () => {
      const table = attacked()
      remove(table, ana)
      expect(view(table, bob)).toMatchObject({ bought: null, offer: { price: 50 } })
      expect(scores(table)).toEqual({ Bob: 200, Cleo: 100 })
      bought(table, bob, 50, 'double')
    })
  })

  it('[ACTION-42] the free actions go to the last player', () => {
    const table = scored([300, 200, 0], { rules: short(4), settings: { rounds: 2 } })
    expect(freeActions(table)).toEqual([false, false, false])
    until(table, 'ranking')
    expect(freeActions(table)).toEqual([false, false, true])
    ask(table)
    expect(buttons(table, cleo)).toEqual([0, 0, 0])
    bought(table, cleo, 0, 'double')
    until(table, 'question')
    table.game.admin({ do: 'skip' })
    ask(table)
    expect(buttons(table, cleo)).toEqual([0, 0, 0])
    table.game.dispose()

    // Used for good, in a longer round.
    const other = scored([300, 200, 0], { rules: short(4), settings: { rounds: 2 } })
    until(other, 'ranking')
    ask(other)
    bought(other, cleo, 0, 'double')
    ask(other, right(cleo))
    expect(told(other)).toEqual([['Cleo', 'double', null, 0, 100]])
    expect(scores(other)).toEqual({ Ana: 300, Bob: 200, Cleo: 200 })
    setScore(other, cleo, 100)
    expect(buttons(other, cleo)).toEqual([25, 0, 0])
  })

  it('[ACTION-45] opens a game saved when only teams could act', () => {
    const first = revealed([300, 200, 0], { nicks: [...nicks, 'Lou'] })
    setScore(first, 6, 250)
    const [reds, blues, greens] = ['Reds', 'Blues', 'Greens'].map((name) => teamId(first, name))
    const { state } = first
    // As that version wrote it: nothing about a free action in the players, and a single one.
    for (const player of state.players) delete player.free
    for (const team of state.teams) team.free = team.id === greens
    state.bought = [
      { team: blues!, do: 'steal', target: reds!, price: 40, free: false, by: first.ids[bob]!, nick: 'Bob' },
    ]
    const table = restart(first)
    expect(freeActions(table)).toEqual([false, false, false, false, true, true, false])
    table.game.admin({ do: 'resume' })
    bought(table, 6, 45, 'double')
    ask(table, right(ana), right(bob), right(6))
    expect(told(table)).toEqual([
      ['Blues', 'steal', 'Reds', 40, 50],
      ['Lou', 'double', null, 45, 100],
    ])
    expect(scores(table)).toEqual({ Reds: 350, Blues: 310, Lou: 405, Greens: 0 })
    expect(buttons(table, gus)).toEqual([0, 0, 0])
    // The third of four.
    expect(buttons(table, bob)).toEqual([35, 'used', 35])
  })
})
