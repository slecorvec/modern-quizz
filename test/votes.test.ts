import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { decide } from '../server/votes.ts'
import type { Answer, Kind } from '../shared/types.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import {
  ask,
  bool,
  everyone,
  gain,
  give,
  nothing,
  pass,
  phase,
  score,
  setScore,
  side,
  started,
  teamId,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { testLibrary } from './helpers.ts'

type Options = NonNullable<Parameters<typeof started>[0]>
type Given = [player: number, pick: Choose, seconds: number]

const yes = bool(true)
const no = bool(false)
const kinds: Kind[] = ['truefalse']
const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve']

/** "True" is always right. Ana, Bob and Cleo are in a team. */
const team = (over: Options = {}) =>
  started({ nicks, teams: { Reds: [0, 1, 2] }, ...over, settings: { kinds, ...over.settings } })
const at = (table: Table, seconds: number) =>
  pass(table, (table.state.current!.openAt - Date.now()) / 1000 + seconds)
/** What the team wins or loses with these votes, from that score. */
function change(given: Given[], from = 100, size = 3) {
  const table = team({ nicks: nicks.slice(0, size + 1), teams: { Reds: [...Array(size).keys()] } })
  setScore(table, 0, from)
  ask(table, ...given)
  expect(score(table, 0) - from).toBe(gain(table, 0))
  return gain(table, 0)
}

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('what a team answers', () => {
  it('[VOTE-01] the majority is right', () => {
    expect(change([[1, no, 1], [0, yes, 6], [2, yes, 8]])).toBe(63)
    expect(change([[1, yes, 6], [0, yes, 7], [2, yes, 8]])).toBe(63)
  })

  it('[VOTE-02] the majority is wrong', () => {
    expect(change([[0, yes, 1], [1, no, 2], [2, no, 3]])).toBe(-25)
    expect(change([[0, yes, 1], [1, no, 2], [2, no, 3]], 10)).toBe(-10)
  })

  it('[VOTE-03] equal votes: the first one given', () => {
    expect(change([[0, yes, 2], [1, no, 3]], 100, 2)).toBe(75)
    expect(change([[0, no, 2], [1, yes, 3]], 100, 2)).toBe(-25)
    expect(change([[0, no, 1], [1, yes, 2], [2, yes, 3], [3, no, 9]], 100, 4)).toBe(-25)

    const table = team({ nicks: nicks.slice(0, 3), teams: { Reds: [0, 1] } })
    until(table, 'question')
    at(table, 4)
    give(table, 0, no, 4)
    at(table, 5)
    give(table, 1, yes, 3)
    until(table, 'reveal')
    expect(gain(table, 0)).toBe(72)
  })

  it('[VOTE-03] the most voted answer, without a majority', () => {
    const table = team({ nicks, teams: { Reds: [0, 1, 2, 3] }, settings: { kinds: ['pair'] } })
    setScore(table, 0, 100)
    ask(table, [0, side(1), 1], [1, side(2), 1], [2, side(), 2], [3, side(), 2])
    expect(gain(table, 0)).toBe(75)
  })

  it('[VOTE-04] a blank vote leaves the choice to the others', () => {
    expect(change([[0, nothing, 1], [1, yes, 2], [2, nothing, 3]])).toBe(75)
    expect(change([[0, nothing, 1], [1, no, 2], [2, nothing, 3]])).toBe(-25)
    expect(change([[0, nothing, 1], [1, nothing, 2], [2, nothing, 3]])).toBe(0)
    expect(change([])).toBe(0)
    const table = team()
    for (const i of [0, 1, 2]) table.away.add(i)
    setScore(table, 0, 100)
    ask(table, [3, yes, 2])
    expect(score(table, 0)).toBe(100)
  })

  it('[VOTE-05] in the doubled round, and with actions', () => {
    const double = team({ nicks: nicks.slice(0, 3), teams: { Reds: [0, 1] }, settings: { lastDouble: true } })
    while (double.state.roundIndex < 1) double.game.admin({ do: 'next' })
    ask(double, [0, yes, 2], [1, no, 3])
    expect(gain(double, 0)).toBe(150)

    const table = team({ nicks: nicks.slice(0, 3), teams: { Reds: [0, 1] }, settings: { actions: true } })
    setScore(table, 0, 500)
    setScore(table, 2, 400)
    until(table, 'reveal')
    const reds = teamId(table, 'Reds')
    const buy = (i: number, purchase: { do: 'double' } | { do: 'steal'; target: string }) => {
      const { price } = view(table, i).offer!
      expect(table.game.buy(table.ids[i]!, { ...purchase, price })).toBeNull()
      return price
    }
    const paid = [buy(0, { do: 'double' }), buy(2, { do: 'steal', target: reds })]
    ask(table, [0, yes, 2], [1, no, 3], [2, yes, 2])
    // 75, doubled, of which half is stolen.
    expect(gain(table, 0) + paid[0]!).toBe(75)
    expect(gain(table, 2) + paid[1]!).toBe(75 + 75)
  })

  it('[VOTE-03] whatever is voted for', () => {
    const vote = (answer: Answer, seconds: number) => ({ answer, seconds })
    const four = (choice: number) => ({ mode: 'four', choice }) as const
    const first = (...votes: ReturnType<typeof vote>[]) => decide(votes)[0]?.answer
    expect(first(vote(four(0), 3), vote(four(2), 1), vote(four(0), 2))).toEqual(four(0))
    expect(first(vote(four(0), 3), vote({ mode: 'stop' }, 1), vote(four(2), 2))).toEqual({ mode: 'stop' })
    expect(first(vote({ mode: 'pass' }, 0), vote({ mode: 'pass' }, 1))).toBeUndefined()
  })
})

describe('around the vote', () => {
  it('[VOTE-06] what is said of a player follows their own vote', () => {
    const rules = mergeRules({ kinds: { truefalse: { questions: 6 } } })
    const table = team({ rules, teams: { Reds: [0, 1] }, nicks: nicks.slice(0, 2), settings: { rounds: 1 } })
    for (let n = 0; n < 3; n++) ask(table, [0, yes, 1], [1, no, 3])
    ask(table, [0, no, 1], [1, yes, 3])
    until(table, 'question')
    table.game.admin({ do: 'stop' })
    const { recap } = view(table, 0)
    expect(recap!.team!.mates).toMatchObject([
      { nick: 'Ana', right: 3, counted: 3 },
      { nick: 'Bob', right: 1, counted: 0 },
    ])
    expect(recap).toMatchObject({ right: 3, missed: 1, streak: 3 })
    const { awards } = table.game.hostView().recap!
    expect(awards.find((award) => award.for === 'streak')).toMatchObject({ who: [{ name: 'Ana' }], count: 3 })

    const level = started({
      nicks: nicks.slice(0, 4),
      teams: { Reds: [0, 1], Blues: [2, 3] },
      settings: { kinds, adaptive: true },
    })
    ask(level, [0, yes, 1], [2, yes, 1], [1, no, 2], [3, no, 2])
    expect(everyone(level, (t, i) => view(t, i).result!.verdict)).toEqual(Array(4).fill('right'))
    expect(level.state.level).toBe(2)
  })

  it('[VOTE-07] the reveal on every screen', () => {
    const table = team({
      nicks: [...nicks, 'Fay'],
      teams: { Reds: [0, 1, 2], Blues: [3, 4] },
    })
    ask(table, [0, no, 1], [1, yes, 2], [2, no, 3], [5, yes, 4])
    const wrong = { mode: 'bool', value: false }
    const right = { mode: 'bool', value: true }
    for (const i of [0, 1, 2]) {
      expect(view(table, i).result).toMatchObject({ verdict: 'wrong', decided: wrong, points: 0 })
    }
    expect([0, 1, 2].map((i) => view(table, i).answer)).toEqual([wrong, right, wrong])
    expect(view(table, 0).result!.mates).toEqual([
      { nick: 'Bob', verdict: 'right' },
      { nick: 'Cleo', verdict: 'wrong' },
    ])
    expect(view(table, 3).result).toMatchObject({ verdict: 'none', points: 0 })
    expect(view(table, 3).result!.decided ?? null).toBeNull()
    expect(view(table, 5).result).toMatchObject({ verdict: 'right' })
    expect(view(table, 5).result).not.toHaveProperty('decided')
    const { spread, decided } = table.game.hostView()
    expect(spread).toMatchObject({
      choices: [
        { label: true, count: 2, right: true },
        { label: false, count: 2, right: false },
      ],
      silent: 2,
    })
    expect(decided).toEqual([{ name: 'Reds', badge: 0, answer: false, right: false }])
  })

  it('[VOTE-08] members who are removed, absent, or back', () => {
    const begin = () => {
      const table = team()
      until(table, 'question')
      give(table, 0, no, 0)
      at(table, 2)
      give(table, 1, yes, 2)
      return table
    }
    const removed = begin()
    removed.game.admin({ do: 'remove', player: removed.ids[0]! })
    removed.ids[0] = removed.ids[1]!
    until(removed, 'reveal')
    expect(gain(removed, 1)).toBe(75)

    const absent = begin()
    absent.away.add(0)
    setScore(absent, 1, 100)
    until(absent, 'reveal')
    expect(gain(absent, 1)).toBe(-25)

    const back = team()
    until(back, 'question')
    back.away.add(2)
    give(back, 0, no, 0)
    at(back, 2)
    give(back, 1, yes, 2)
    const joined = back.game.join('Gus')
    if (typeof joined === 'string') throw new Error(joined)
    back.ids.push(joined.id)
    give(back, 5, no, 2)
    expect(Object.keys(back.state.current!.answers)).toHaveLength(2)
    at(back, 8)
    expect(phase(back)).toBe('question')
    back.away.delete(2)
    give(back, 2, yes, 8)
    until(back, 'reveal')
    expect(gain(back, 0)).toBe(75)
    expect(gain(back, 5)).toBe(0)
  })

  it('[VOTE-10] a cancelled question, and a reveal saved by an older version', () => {
    const table = team()
    setScore(table, 0, 100)
    ask(table, [0, yes, 1], [1, yes, 2], [2, no, 3])
    expect(score(table, 0)).toBe(175)
    table.game.admin({ do: 'skip' })
    expect(score(table, 0)).toBe(100)

    ask(table, [0, no, 1], [1, yes, 2], [2, nothing, 3])
    table.game.dispose()
    const state = JSON.parse(JSON.stringify(table.state)) as Table['state']
    const last = state.history.at(-1)!
    delete last.finals
    last.gains[teamId(table, 'Reds')] = { points: 56, bonus: 19, seconds: 2, delta: 56, by: table.ids[1]! }
    const game = new Game(state, testLibrary(), defaultRules, table.events)
    game.restore()
    game.admin({ do: 'resume' })
    const old: Table = { ...table, game, state, away: new Set() }
    expect([0, 1, 2].map((i) => view(old, i).result!.verdict)).toEqual(['wrong', 'right', 'none'])
    expect(view(old, 0).result).toMatchObject({ points: 56 })
    expect(view(old, 0).result).not.toHaveProperty('decided')
    expect(game.hostView().decided).toEqual([])
    ask(old, [0, no, 1], [1, yes, 2], [2, yes, 3])
    expect(view(old, 0).result).toMatchObject({ verdict: 'right', points: 75 })
    game.admin({ do: 'stop' })
    expect(view(old, 0).recap!.team!.mates.map(({ counted }) => counted)).toEqual([0, 2, 1])
  })
})
