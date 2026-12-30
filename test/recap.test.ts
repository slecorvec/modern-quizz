import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import type { Award } from '../shared/messages.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Kind } from '../shared/types.ts'
import {
  ask,
  four,
  give,
  guess,
  nothing,
  pass,
  setScore,
  started,
  teamId,
  typed,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { testLibrary } from './helpers.ts'

type Options = NonNullable<Parameters<typeof started>[0]>
type Given = [player: number, pick: Choose, seconds: number]

const right = four('Danube')
const wrong = four('Rhin')
const nicks = ['Ana', 'Bob', 'Cleo', 'Dan']
const [ana, bob, cleo, dan] = [0, 1, 2, 3] as const

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

/** A game whose rounds are of these kinds, in this order, each with this many questions. */
function planned(plan: Kind[], questions: Partial<Record<Kind, number>>, over: Options = {}): Table {
  const rules = mergeRules({
    kinds: Object.fromEntries(Object.entries(questions).map(([kind, n]) => [kind, { questions: n }])),
  })
  for (;;) {
    const table = started({
      nicks,
      rules,
      library: testLibrary(40),
      ...over,
      settings: { kinds: [...new Set(plan)], rounds: plan.length, ...over.settings },
    })
    if (table.state.round!.kind === plan[0]) {
      table.state.plan = plan
      return table
    }
    table.game.dispose()
  }
}
/** One round of *choose your risk*. */
const risk = (questions: number, over: Options = {}) => planned(['risk'], { risk: questions }, over)

const next = (table: Table) => table.game.admin({ do: 'next' })
const stop = (table: Table) => table.game.admin({ do: 'stop' })
const recap = (table: Table) => table.game.hostView().recap!
const own = (table: Table, i: number) => view(table, i).recap!
const award = <F extends Award['for']>(table: Table, wanted: F) =>
  (recap(table).awards.find((one) => one.for === wanted) ?? null) as Extract<Award, { for: F }> | null
/** Who has it. */
const winners = (table: Table, wanted: Exclude<Award['for'], 'action'>) =>
  award(table, wanted)?.who.map(({ name }) => name) ?? null
/** The same answers at each question, given by their letters: Right, Wrong, Pass or a dot for silence. */
function letters(table: Table, seconds: number[], ...lines: string[]) {
  const picks: Record<string, Choose> = { R: right, W: wrong, P: nothing }
  for (let n = 0; n < lines[0]!.length; n++) {
    const given = lines.flatMap((line, i): Given[] => {
      const pick = picks[line[n]!]
      return pick ? [[i, pick, seconds[i]!]] : []
    })
    ask(table, ...given)
  }
}
const counts = (table: Table, i: number) => {
  const { right, partial, missed, silent } = own(table, i)
  return [right, partial, missed, silent]
}

/** Three rounds, with these scores at the end of each. */
const scored = (...rounds: number[][]) => {
  const table = planned(['risk', 'risk', 'risk'], { risk: 1 })
  for (const scores of rounds) {
    ask(table, [ana, nothing, 1])
    scores.forEach((to, i) => setScore(table, i, to))
    next(table)
  }
  until(table, 'podium')
  return table
}

it('[RECAP-01] the figures of the game, and those of each player', () => {
  const table = planned(['risk', 'estimate'], { risk: 2, estimate: 1 }, { nicks: nicks.slice(0, 3) })
  letters(table, [3, 3, 3], 'RR', 'WR', 'PW')
  expect(table.game.hostView().recap).toBeNull()
  expect(view(table, ana).recap).toBeNull()
  ask(table, [ana, guess(200), 3], [bob, guess(220), 3])
  until(table, 'podium')
  expect(recap(table)).toMatchObject({ questions: 3, answers: 7, share: 0.6 })
  expect(counts(table, ana)).toEqual([3, 0, 0, 0])
  expect(counts(table, bob)).toEqual([1, 1, 1, 0])
  expect(counts(table, cleo)).toEqual([0, 0, 1, 2])
  expect([ana, cleo].map((i) => own(table, i).average)).toEqual([3, null])
  expect(own(table, ana).bestQuestion).toMatchObject({ points: 148 })
})

describe('awards', () => {
  it('[RECAP-02] the fastest', () => {
    const play = (time: number) => {
      const table = risk(6)
      letters(table, [4, time, 1, 5], 'RRRRRR', 'RRRWWW', 'RRPPPP', 'RRRRRR')
      stop(table)
      return table
    }
    expect(award(play(2), 'fastest')).toEqual({
      for: 'fastest',
      who: [{ name: 'Bob', badge: null }],
      seconds: 2,
    })
    const shared = play(4)
    expect(award(shared, 'fastest')!.seconds).toBe(4)
    expect(winners(shared, 'fastest')).toEqual(['Ana', 'Bob'])
  })

  it('[RECAP-03] the most accurate', () => {
    const play = (bobs: string) => {
      const table = risk(10, { nicks: nicks.slice(0, 3) })
      letters(table, [3, 3, 3], 'RRRRWRRRRR', bobs, 'RRRRPPPPPP')
      stop(table)
      return table
    }
    expect(award(play('RRRRRPPPPP'), 'accurate')).toMatchObject({
      who: [{ name: 'Bob' }],
      share: 1,
      answers: 5,
    })
    expect(award(play('RRRRPPPPPP'), 'accurate')).toMatchObject({
      who: [{ name: 'Ana' }],
      share: 0.9,
      answers: 10,
    })
  })

  it('[RECAP-04] the longest streak', () => {
    const table = planned(['risk', 'estimate', 'risk'], { risk: 5, estimate: 1 })
    letters(table, [3, 3], 'RRRWR', 'RRWPW')
    ask(table, [ana, guess(9), 3], [bob, guess(200), 3])
    letters(table, [3, 3], 'RRRWR', 'RWPPP')
    until(table, 'podium')
    expect(award(table, 'streak')).toMatchObject({ who: [{ name: 'Ana' }], count: 4 })
    expect(own(table, ana).streak).toBe(4)
    expect(own(table, bob).streak).toBe(2)

    const short = risk(5)
    letters(short, [3, 3], 'RRWRR', 'RRPRR')
    stop(short)
    expect(award(short, 'streak')).toBeNull()
    const all = risk(4)
    letters(all, [3, 3, 3, 3], 'RRRR', 'RRRR', 'RRRR', 'RRRR')
    stop(all)
    expect(award(all, 'streak')).toBeNull()
    // A player alone is compared to nobody.
    const alone = risk(5, { nicks: ['Ana'] })
    letters(alone, [3], 'RRRRR')
    stop(alone)
    expect(recap(alone).awards).toEqual([])
    expect(own(alone, ana).streak).toBe(5)
  })

  it('[RECAP-05] the comeback', () => {
    const table = scored([400, 300, 200, 100], [500, 400, 200, 250], [500, 400, 350, 700])
    expect(award(table, 'comeback')).toEqual({
      for: 'comeback',
      who: [{ name: 'Dan', badge: null }],
      from: 4,
      to: 1,
    })
    expect(
      award(scored([400, 300, 200, 100], [300, 400, 200, 100], [300, 400, 100, 200]), 'comeback'),
    ).toBeNull()
    expect(award(scored([0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 500]), 'comeback')).toBeNull()
  })

  it('[RECAP-06] the best action', () => {
    const teams = { Reds: [0, 1], Blues: [2, 3], Greens: [4, 5] }
    const people = [...nicks, 'Eve', 'Fay']
    const play = () => {
      const table = risk(3, { nicks: people, teams, settings: { actions: true } })
      ask(table, [0, nothing, 1])
      for (const [i, to] of [[0, 300], [2, 200], [4, 100]] as const) setScore(table, i, to)
      return table
    }
    const buy = (table: Table, i: number, act: 'double' | 'steal', target = '') => {
      const { price } = view(table, i).offer!
      const id = target && teamId(table, target)
      const purchase = act === 'double' ? { do: act, price } : { do: act, target: id, price }
      expect(table.game.buy(table.ids[i]!, purchase)).toBeNull()
    }
    const table = play()
    buy(table, 0, 'double')
    buy(table, 4, 'steal', 'Blues')
    ask(table, [0, right, 25], [2, right, 2], [4, right, 25])
    buy(table, 2, 'double')
    ask(table, [2, wrong, 2])
    const cancelled = structuredClone(table.state)
    stop(table)
    expect(award(table, 'action')!.action).toMatchObject({
      do: 'double',
      team: { name: 'Reds' },
      points: 100,
    })
    const phone = own(table, 3)
    expect(phone.actions.map(({ do: act, team, points }) => [act, team.name, points])).toEqual([
      ['steal', 'Greens', 75],
      ['double', 'Blues', 0],
    ])
    expect(own(table, 0).actions).toHaveLength(1)

    // The question of the two actions is cancelled, and a smaller theft remains.
    cancelled.history[1]!.actions = []
    cancelled.history[1]!.outcomes = {}
    cancelled.history[2]!.actions![0]!.points = 40
    const other = reload(table, cancelled)
    stop(other)
    expect(award(other, 'action')!.action).toMatchObject({ team: { name: 'Blues' }, points: 40 })

    const none = play()
    ask(none, [0, right, 25])
    stop(none)
    expect(award(none, 'action')).toBeNull()

    const skipped = play()
    buy(skipped, 0, 'double')
    ask(skipped, [0, right, 25])
    skipped.game.admin({ do: 'skip' })
    stop(skipped)
    expect(award(skipped, 'action')).toBeNull()
    expect(own(skipped, 0).actions).toEqual([])
  })

  it('[RECAP-07] the best member of a team', () => {
    const play = (...lines: [Given[], Given[], Given[]]) => {
      const table = risk(3, { teams: { Reds: [0, 1, 2] } })
      for (const given of lines) ask(table, ...given)
      stop(table)
      return table
    }
    const mates = (table: Table) =>
      own(table, cleo).team!.mates.map(({ nick, right, counted, best }) => [nick, right, counted, best])
    const slow: Given = [ana, right, 9]
    const quick: Given = [bob, right, 5]
    const table = play([slow, quick], [slow, quick], [slow, [bob, wrong, 5]])
    expect(mates(table)).toEqual([
      ['Ana', 3, 1, true],
      ['Bob', 2, 2, false],
      ['Cleo', 0, 0, false],
    ])
    expect(own(table, cleo).team!.mates.map(({ average }) => average)).toEqual([9, 5, null])
    expect(recap(table).best).toEqual([
      { team: { name: 'Reds', badge: 0 }, nicks: ['Ana'], right: 3 },
    ])
    expect(own(table, dan).team).toBeNull()

    const faster = play([slow, quick], [slow, quick], [slow, quick])
    expect(mates(faster).map(([nick, , , best]) => best && nick)).toEqual([false, 'Bob', false])
    const equal = play([[ana, wrong, 5]], [[bob, wrong, 5]], [[cleo, wrong, 5]])
    expect(recap(equal).best).toEqual([])
    expect(mates(equal).filter(([, , , best]) => best)).toEqual([])
  })
})

it('[RECAP-21] the limits of the awards', () => {
  const few = risk(4, { nicks: ['Ana', 'Bob'] })
  letters(few, [3, 5], 'RRWW', 'RWRW')
  stop(few)
  expect(recap(few).awards).toEqual([])

  const many = risk(8, { nicks: nicks.slice(0, 3) })
  letters(many, [4, 2, 5], 'RRRRRRRR', 'RRRPPPPP', 'RRRRRRPP')
  stop(many)
  expect(winners(many, 'fastest')).toEqual(['Ana'])
  expect(award(many, 'accurate')).toMatchObject({ who: [{ name: 'Ana' }], share: 1, answers: 8 })

  const equal = risk(3, { teams: { Reds: [0, 1, 2] } })
  for (const i of [ana, bob, cleo]) ask(equal, [i, right, 5])
  stop(equal)
  expect(own(equal, ana).team!.mates.map(({ right, counted }) => [right, counted])).toEqual(
    Array(3).fill([1, 1]),
  )
  expect(recap(equal).best).toEqual([])

  const people = [...'ABCDEFGHIJ']
  const teams = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`Team ${i}`, [2 * i, 2 * i + 1]]))
  const table = risk(3, { nicks: people, teams, settings: { actions: true } })
  ask(table, [0, nothing, 1])
  for (const i of [0, 1, 2, 3, 4]) setScore(table, 2 * i, 500 - 100 * i)
  // The first of the ranking pays the most.
  for (const i of [0, 2]) {
    const { price } = view(table, i).offer!
    expect(table.game.buy(table.ids[i]!, { do: 'double', price })).toBeNull()
  }
  ask(table, ...[0, 2, 4, 6, 8].map((i): Given => [i, right, 5]))
  stop(table)
  expect(award(table, 'action')!.action.team.name).toBe('Team 1')
  expect(recap(table).best.map(({ nicks }) => nicks)).toEqual([['A'], ['C'], ['E'], ['G']])

  const close = risk(3, { nicks: ['Ana', 'Bob'] })
  ask(close, [ana, typed('Danub'), 5])
  stop(close)
  expect(view(close, ana).recap).toMatchObject({ right: 1, missed: 0, streak: 1 })
})

it('[RECAP-22] between close results', () => {
  const kinds = planned(['risk', 'hints'], { risk: 5, hints: 3 }, { nicks: ['Ana', 'Bob'] })
  letters(kinds, [3, 3], 'RRRWW', 'RRRRR')
  for (const pick of [typed('Napoléon'), typed('Napoléon'), typed('César')]) ask(kinds, [ana, pick, 3])
  until(kinds, 'podium')
  expect(own(kinds, ana).bestKind).toBe('hints')

  const late = risk(4, { nicks: nicks.slice(0, 3) })
  letters(late, [3, 3, 3], 'RW', 'RW', 'RW')
  late.ids.push((late.game.join('Dan') as { id: string }).id)
  letters(late, [3, 3, 3, 3], 'RW', 'RW', 'RW', 'RW')
  stop(late)
  expect(recap(late).easiest).toMatchObject({ found: 4, asked: 4 })
  expect(recap(late).hardest).toMatchObject({ found: 0, asked: 4 })

  const climb = scored([400, 300, 200, 100], [400, 150, 100, 200], [400, 150, 100, 200])
  expect(award(climb, 'comeback')).toMatchObject({ who: [{ name: 'Dan' }], from: 4, to: 2 })
  climb.game.admin({ do: 'remove', player: climb.ids[cleo]! })
  expect(award(climb, 'comeback')).toBeNull()
})

/** The same players, in another process. */
function reload(table: Table, state = table.state, library = testLibrary(40)): Table {
  const saved = JSON.parse(JSON.stringify(state)) as Table['state']
  const game = new Game(saved, library, mergeRules({ kinds: { risk: { questions: 3 } } }), table.events)
  return { ...table, game, state: saved }
}

it('[RECAP-08] the hardest and the easiest question', () => {
  const play = (questions: number, ...lines: string[]) => {
    const table = planned(['risk', 'estimate'], { risk: questions, estimate: 1 })
    letters(table, [3, 3, 3, 3], ...lines)
    ask(table, [ana, guess(9), 3])
    until(table, 'podium')
    return table
  }
  const table = play(4, 'RRRR', 'RRWW', 'RWWW', 'RWWP')
  const text = (n: number) => {
    const { key } = table.state.history[n]!
    return key.replace(/^t\/(\w+)-c(\d+)$/, '$1 $2?')
  }
  expect(recap(table).easiest).toEqual({ text: text(0), answer: 'Danube', found: 4, asked: 4 })
  expect(recap(table).hardest).toEqual({ text: text(2), answer: 'Danube', found: 1, asked: 4 })
  const same = play(4, 'RRRR', 'RRRR', 'WWWW', 'PPPP')
  expect(recap(same)).toMatchObject({ easiest: null, hardest: null })
  expect(recap(play(2, 'RR', 'RW', 'RW', 'RW'))).toMatchObject({ easiest: null, hardest: null })
})

it('[RECAP-20] the best kind of round and the best question of a player', () => {
  const plan: Kind[] = ['risk', 'estimate', 'hints']
  const table = planned(plan, { risk: 3, estimate: 3, hints: 2 }, {
    teams: { Reds: [0, 1] },
    settings: { lastDouble: true },
  })
  // Ana: 1 out of 3, then three halves, then 2 out of 2, too few to compare.
  letters(table, [3, 9, 3], 'RWW', 'WRR', 'WWR')
  for (let n = 0; n < 3; n++) ask(table, [ana, guess(220), 3], [cleo, guess(9), 3])
  ask(table, [ana, typed('Napoléon'), 3], [bob, typed('Napoléon'), 1], [cleo, typed('César'), 1])
  ask(table, [ana, typed('Napoléon'), 3])
  until(table, 'podium')
  expect(own(table, ana).bestKind).toBe('estimate')
  expect(own(table, bob).bestKind).toBe('risk')
  expect(own(table, cleo).bestKind).toBe('risk')
  expect(own(table, dan)).toMatchObject({ bestKind: null, bestQuestion: null })
  // Bob was as good and quicker in the first question of "four hints": the second one is Ana's.
  expect(own(table, ana).bestQuestion).toEqual({ text: 'h4', points: 200 })
  expect(own(table, bob).bestQuestion).toEqual({ text: 'h4', points: 200 })
  expect(own(table, ana).team!.mates.map(({ counted }) => counted)).toEqual([5, 3])
  expect(own(table, cleo).bestQuestion!.points).toBe(148)
})

describe('the scores by round', () => {
  const points = (table: Table, i: number) => own(table, i).rounds.map(({ points }) => points)

  it('[RECAP-09] follow the ranking, the corrections of the admin included', () => {
    const table = planned(['risk', 'risk', 'risk'], { risk: 1 }, { nicks: ['Ana', 'Bob'] })
    ask(table, [ana, right, 25], [bob, wrong, 5])
    until(table, 'ranking')
    until(table, 'intro')
    const joined = table.game.join('Cleo') as { id: string }
    table.ids.push(joined.id)
    table.game.admin({ do: 'adjust', id: table.ids[ana]!, by: 100 })
    ask(table, [bob, right, 25], [cleo, right, 2])
    ask(table, [cleo, wrong, 5])
    until(table, 'podium')
    table.game.admin({ do: 'adjust', id: table.ids[bob]!, by: 50 })

    const { rounds, lines } = recap(table).curve!
    expect(rounds).toEqual([0, 1, 2, 3])
    expect(lines.map(({ name, scores }) => [name, ...scores])).toEqual([
      ['Ana', 0, 100, 200, 200],
      ['Bob', 0, 0, 100, 150],
      ['Cleo', null, 0, 150, 125],
    ])
    expect(points(table, ana)).toEqual([100, 100, 0])
    expect(points(table, bob)).toEqual([0, 100, 50])
    expect(points(table, cleo)).toEqual([150, -25])
    for (const i of [ana, bob, cleo]) {
      expect(points(table, i).reduce((a, b) => a + b)).toBe(view(table, i).me.score)
    }
    expect(own(table, cleo).rounds[0]).toMatchObject({ index: 1, kind: 'risk' })
    expect(counts(table, cleo)).toEqual([1, 0, 1, 0])

    const single = risk(2)
    letters(single, [3], 'RR')
    stop(single)
    expect(recap(single).curve).toBeNull()
    expect(points(single, ana)).toEqual([view(single, ana).me.score])
  })

  it('[RECAP-09] add up to the score when nothing has counted in the first round', () => {
    const table = planned(['risk', 'risk', 'risk'], { risk: 1 }, { nicks: ['Ana', 'Bob'] })
    until(table, 'question')
    table.game.admin({ do: 'skip' })
    while (table.state.roundIndex === 0) table.game.admin({ do: 'next' })
    ask(table, [ana, right, 25], [bob, wrong, 5])
    ask(table, [ana, right, 25], [bob, right, 25])
    until(table, 'podium')
    for (const i of [ana, bob]) {
      expect(points(table, i).reduce((a, b) => a + b, 0)).toBe(view(table, i).me.score)
    }
    expect(view(table, ana).me.score).toBeGreaterThan(0)
  })

  it('[RECAP-09] keep the first six, and leave out a round without a question', () => {
    const people = [...'ABCDEFGH']
    const table = planned(['risk', 'risk', 'risk'], { risk: 1 }, { nicks: people })
    ask(table, ...people.map((_, i): Given => [i, right, 3 + i]))
    ask(table, [7, right, 25])
    until(table, 'intro')
    setScore(table, 0, 900)
    stop(table)
    const { rounds, lines } = recap(table).curve!
    expect(rounds).toEqual([0, 1, 2])
    expect(lines.map(({ name }) => name)).toEqual(['A', 'H', 'B', 'C', 'D', 'E'])
    expect(lines[0]!.scores.at(-1)).toBe(900)
  })
})

describe('on the rising ladder', () => {
  const ladder = (over: Options = {}) => planned(['ladder'], {}, over)

  it('[RECAP-10] answers count, times do not', () => {
    const table = ladder({ nicks: ['Ana', 'Bob'] })
    letters(table, [3, 3], 'RRRWR', 'RRRRR')
    stop(table)
    expect(counts(table, ana)).toEqual([4, 0, 1, 0])
    expect(own(table, ana)).toMatchObject({ streak: 3, average: null, bestQuestion: null })
    expect(own(table, ana).rounds).toMatchObject([{ kind: 'ladder', theme: null, points: 10 }])
    expect(own(table, bob).rounds).toMatchObject([{ points: 300 }])
    expect(own(table, bob).bestKind).toBe('ladder')
    expect(award(table, 'fastest')).toBeNull()
    expect(award(table, 'streak')).toMatchObject({ who: [{ name: 'Bob' }], count: 5 })
    expect(recap(table)).toMatchObject({ questions: 5, answers: 10, share: 0.9 })
  })

  it('[RECAP-11] the answers that count are those that the team voted for', () => {
    const table = ladder({ teams: { Reds: [0, 1] } })
    ask(table, [ana, right, 5], [bob, right, 3])
    ask(table, [ana, right, 3], [bob, wrong, 5])
    ask(table, [ana, right, 5], [bob, wrong, 3])
    stop(table)
    const mates = own(table, ana).team!.mates.map(({ right, counted }) => [right, counted])
    expect([mates[ana], mates[bob]]).toEqual([
      [3, 2],
      [1, 1],
    ])
  })
})

it('[RECAP-12] what is cancelled leaves no trace', () => {
  const table = risk(6)
  letters(table, [3, 3], 'RR', 'RW')
  ask(table, [ana, right, 3], [bob, wrong, 3])
  table.game.admin({ do: 'skip' })
  until(table, 'question')
  give(table, ana, right, 0)
  table.game.admin({ do: 'skip' })
  // Nobody sends anything.
  ask(table)
  stop(table)
  expect(recap(table)).toMatchObject({ questions: 2, answers: 4, hardest: null })
  expect(counts(table, ana)).toEqual([2, 0, 0, 0])
  expect(counts(table, bob)).toEqual([1, 0, 1, 0])
  expect(own(table, ana).streak).toBe(2)
})

it('[RECAP-13] whoever has been removed is not named', () => {
  const people = [...nicks, 'Eve', 'Fay', 'Gus']
  const table = planned(['risk', 'risk'], { risk: 3 }, {
    nicks: people,
    teams: { Reds: [0, 1], Blues: [4, 5] },
    settings: { actions: true },
  })
  const line = 'RRR'
  letters(table, [9, 8, 2, 7, 3, 4, 5], line, line, line, line, line, line, line)
  setScore(table, 4, 900)
  const price = view(table, 4).offer!.price
  expect(table.game.buy(table.ids[4]!, { do: 'double', price })).toBeNull()
  ask(table, [4, right, 3], [0, right, 3])
  const remove = (i: number) => table.game.admin({ do: 'remove', player: table.ids[i]! })
  for (const i of [bob, 4, 5]) remove(i)
  ask(table, [ana, right, 5], [cleo, right, 2], [dan, right, 5])
  stop(table)
  const { answers } = recap(table)
  expect(answers).toBe(21 + 2 + 3)
  expect(winners(table, 'fastest')).toEqual(['Cleo'])
  remove(cleo)
  expect(recap(table).answers).toBe(answers)
  const told = JSON.stringify([recap(table), own(table, ana), own(table, dan)])
  for (const name of ['Bob', 'Cleo', 'Eve', 'Fay', 'Blues']) expect(told).not.toContain(name)
  expect(told).toContain('Dan')
  expect(own(table, ana).team!.mates).toHaveLength(1)
  expect(recap(table).best).toEqual([])
})

it('[RECAP-14] survives a restart, and games saved before it load', () => {
  const plan = (): Table => {
    const table = planned(['risk', 'risk', 'risk'], { risk: 3 }, { teams: { Reds: [0, 1] } })
    letters(table, [5, 3, 4, 6], 'RRR', 'RWR', 'RRW', 'WWW')
    until(table, 'ranking')
    letters(table, [5, 3, 4, 6], 'RRR', 'RWR', 'RRW', 'WWR')
    return table
  }
  const finish = (table: Table) => {
    letters(table, [5, 3, 4, 6], 'RRR', 'RWR', 'RRW', 'WWR')
    until(table, 'podium')
  }
  const table = plan()
  finish(table)
  const again = reload(table)
  again.game.restore()
  expect(recap(again)).toEqual(recap(table))
  expect(own(again, ana)).toEqual(own(table, ana))

  const middle = reload(plan())
  middle.game.restore()
  middle.game.admin({ do: 'resume' })
  finish(middle)
  expect(recap(middle).curve!.rounds).toEqual([0, 1, 2, 3])
  expect(recap(middle).questions).toBe(9)

  /** As the older version saved it. */
  const older = (made: Table) => {
    const state = structuredClone(made.state)
    delete state.rankings
    for (const { gains } of state.history) for (const gain of Object.values(gains)) delete gain.by
    return reload(made, state)
  }
  const old = older(plan())
  old.game.restore()
  old.game.admin({ do: 'resume' })
  finish(old)
  expect(recap(old).curve!.rounds).toEqual([2, 3])
  expect(own(old, cleo).rounds.map(({ index }) => index)).toEqual([2])
  expect(own(old, ana).team).toEqual(own(middle, ana).team)
  expect(recap(old)).toMatchObject({ questions: 9, awards: recap(middle).awards })

  const over = older(table)
  over.game.restore()
  expect(recap(over)).toEqual({ ...recap(table), curve: null })
  expect(own(over, ana)).toEqual({ ...own(table, ana), rounds: [] })
})

it('[RECAP-16] is computed once for 300 players', () => {
  const people = Array.from({ length: 300 }, (_, i) => `P${i}`)
  const table = planned(Array<Kind>(20).fill('risk'), { risk: 1 }, { nicks: people })
  for (let n = 0; n < 20; n++) {
    until(table, 'question')
    people.forEach((_, i) => i % 3 && give(table, i, i % 2 ? right : wrong, 0))
    next(table)
    next(table)
    if (n < 19) next(table)
  }
  pass(table, 1)
  const read = vi.spyOn(Object.getPrototypeOf(table.game), 'actionViews')
  const first = recap(table)
  const calls = read.mock.calls.length
  expect(calls).toBe(20)
  const phone = own(table, 7)
  for (let n = 0; n < 3; n++) {
    const views = table.game.views()
    expect(views.host().recap).toBe(first)
    for (const id of table.ids) expect(views.player(id)!.recap).not.toBeNull()
  }
  expect(own(table, 7)).toBe(phone)
  expect(read).toHaveBeenCalledTimes(calls)
  table.game.admin({ do: 'adjust', id: table.ids[1]!, by: 25 })
  expect(recap(table)).not.toBe(first)
  expect(own(table, 7)).not.toBe(phone)
  expect(read).toHaveBeenCalledTimes(2 * calls)
  read.mockRestore()
})
