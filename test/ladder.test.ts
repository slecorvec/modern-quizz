import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { drawLadder } from '../server/ladder.ts'
import { loadLibrary } from '../server/packs.ts'
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import { actions, type Kind, type Lang, type Use } from '../shared/types.ts'
import {
  ask,
  four,
  gain,
  give,
  nothing,
  pass,
  phase,
  score,
  setScore,
  started,
  stop,
  teamId,
  toRound,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { testLibrary } from './helpers.ts'

const good = four('Danube')
const bad = four('Rhin')
const { points } = rules.kinds.ladder
const kinds: Kind[] = ['ladder']

type Options = Parameters<typeof started>[0]
const ladder = (nicks: string[], over: Options = {}) =>
  started({ nicks, ...over, settings: { kinds, rounds: 1, ...over?.settings } })
/** Ana, Bob and Cleo against Dan. */
const team = (over: Options = {}) =>
  ladder(['Ana', 'Bob', 'Cleo', 'Dan'], { teams: { Reds: [0, 1, 2] }, ...over })

/** Ana and Bob against Cleo and Dan, with actions. */
const twoTeams = (rounds: number) =>
  started({
    nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
    teams: { Reds: [0, 1], Blues: [2, 3] },
    settings: { kinds: ['truefalse', 'ladder'], rounds, actions: true },
  })

const climbOf = (table: Table, i: number) => view(table, i).climb!
const indexOf = ({ state }: Table, label: string) => state.current!.deal!.choices.indexOf(label)
const useIt = (table: Table, i: number, use: Use) =>
  table.game.useLifeline(table.ids[i]!, table.state.current!.id, use)
const peekAt = (table: Table, i: number, target: number) =>
  useIt(table, i, { do: 'peek', target: view(table, target).me.side })
/** Draws games until one begins with this kind of round, then sets the plan. */
function planned(make: () => Table, ...plan: Kind[]): Table {
  for (;;) {
    const table = make()
    if (table.state.round!.kind === plan[0]) {
      table.state.plan = plan
      return table
    }
    table.game.dispose()
  }
}
/** Everybody named climbs, `times` questions in a row. */
const climb = (table: Table, times: number, ...who: number[]) => {
  for (let n = 0; n < times; n++) {
    ask(table, ...who.map((i): [number, typeof good, number] => [i, good, 2]))
  }
}
const at = (table: Table, seconds: number) =>
  pass(table, (table.state.current!.openAt - Date.now()) / 1000 + seconds)

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('climbing', () => {
  it('[LADDER-01] up to the top, without a speed bonus', () => {
    const table = ladder(['Ana', 'Bob'])
    for (let n = 1; n <= 15; n++) {
      until(table, 'question')
      expect(view(table, 0).question!.limit).toBe(40)
      expect(view(table, 0).progress).toEqual({ index: n - 1, total: 15 })
      climb(table, 1, 0, 1)
      expect([score(table, 0), score(table, 1)]).toEqual(n < 15 ? [0, 0] : [2000, 2000])
    }
    expect(climbOf(table, 0).left).toBe('top')
    pass(table, rules.phases.reveal + 0.5)
    expect(phase(table)).toBe('podium')
    expect(score(table, 0)).toBe(2000)
  })

  it('[LADDER-02] what is left at each question, by stopping and by a mistake', () => {
    const stops = [0, 50, 100, 150, 200, 300, 380, 460, 550, 650, 800, 950, 1100, 1300, 1600]
    const falls = [0, 0, 0, 0, 0, 300, 300, 300, 300, 300, 800, 800, 800, 800, 800]
    for (let n = 0; n < 15; n++) {
      const table = ladder(['Ana', 'Bob', 'Cleo'])
      climb(table, n, 0, 1, 2)
      until(table, 'question')
      expect(climbOf(table, 0)).toMatchObject({ now: stops[n], ifRight: points[n], ifWrong: falls[n] })
      ask(table, [0, nothing, 5], [1, bad, 5], [2, good, 5])
      expect([score(table, 0), score(table, 1)]).toEqual([stops[n], falls[n]])
      expect([climbOf(table, 0).left, climbOf(table, 1).left]).toEqual(['stopped', 'wrong'])
      expect(climbOf(table, 0).leftNow).toBe(true)
    }
  })

  it('[LADDER-03] no penalty below the score, and silence is a stop', () => {
    const table = ladder(['Ana', 'Bob', 'Cleo'])
    for (const i of [0, 1, 2]) setScore(table, i, 500)
    climb(table, 1, 0, 1, 2)
    ask(table, [0, bad, 2], [1, good, 2], [2, good, 2])
    expect(score(table, 0)).toBe(500)
    until(table, 'question')
    // The phone of Bob says at the limit that nobody has answered; the one of Cleo is off.
    table.away.add(2)
    at(table, 40)
    table.game.answer(table.ids[1]!, table.state.current!.id, { mode: 'pass' }, 40)
    until(table, 'reveal')
    expect([score(table, 1), score(table, 2)]).toEqual([600, 600])
    expect(climbOf(table, 1).left).toBe('stopped')
  })

  it('[LADDER-04] the audience scores a little, without a lifeline', () => {
    const table = ladder(['Ana', 'Bob'])
    ask(table, [0, bad, 2], [1, good, 2])
    until(table, 'question')
    for (const use of [{ do: 'fifty' }, { do: 'room' }] as const) {
      expect(useIt(table, 0, use)).toBe('lifeline-refused')
    }
    expect(peekAt(table, 0, 1)).toBe('lifeline-refused')
    expect(climbOf(table, 0).lifelines.some(({ possible }) => possible)).toBe(false)
    ask(table, [0, good, 2], [1, good, 2])
    expect(score(table, 0)).toBe(10)
    ask(table, [0, bad, 2], [1, good, 2])
    expect(gain(table, 0)).toBe(0)
    ask(table, [0, nothing, 2], [1, good, 2])
    expect(score(table, 0)).toBe(10)
    expect(climbOf(table, 0)).toMatchObject({ left: 'wrong', leftNow: false })
  })

  it('[LADDER-05] the round ends when nobody climbs any more', () => {
    const table = ladder(['Ana', 'Bob'], {
      settings: { kinds: ['ladder', 'truefalse'], rounds: 2 },
    })
    toRound(table, table.state.plan.indexOf('ladder'))
    climb(table, 2, 0, 1)
    ask(table, [0, nothing, 2], [1, good, 2])
    expect(table.game.hostView().fallen).toMatchObject([{ name: 'Ana', left: 'stopped', points: 100 }])
    ask(table, [0, good, 2], [1, bad, 2])
    expect(table.game.hostView().fallen).toMatchObject([{ name: 'Bob', left: 'wrong', points: 0 }])
    pass(table, rules.phases.reveal + 0.5)
    expect(['ranking', 'podium']).toContain(phase(table))
  })

  it('[LADDER-06] the admin stops the game', () => {
    const table = ladder(['Ana', 'Bob'])
    climb(table, 1, 0, 1)
    ask(table, [0, good, 2], [1, nothing, 2])
    until(table, 'question')
    table.game.admin({ do: 'stop' })
    expect(phase(table)).toBe('podium')
    expect([score(table, 0), score(table, 1)]).toEqual([100, 50])
  })

  it('[LADDER-07] a doubled ladder', () => {
    const over = { kinds: ['ladder', 'truefalse'] as Kind[], rounds: 2, lastDouble: true }
    const make = () => ladder(['Ana', 'Bob', 'Cleo'], { settings: over })
    const table = planned(make, 'truefalse', 'ladder')
    toRound(table, 1)
    climb(table, 3, 0, 1, 2)
    until(table, 'question')
    expect(climbOf(table, 0)).toMatchObject({ now: 300, ifRight: 400, ifWrong: 0 })
    expect(view(table, 0).ladder).toMatchObject({ audience: 20 })
    expect(view(table, 0).ladder!.points.at(-1)).toBe(4000)
    ask(table, [0, nothing, 2], [1, good, 2], [2, good, 2])
    expect(score(table, 0)).toBe(300)
    ask(table, [1, good, 2], [2, good, 2], [0, nothing, 2])
    ask(table, [1, bad, 2], [2, good, 2], [0, nothing, 2])
    expect(score(table, 1)).toBe(600)
    ask(table, [1, good, 2], [2, good, 2], [0, nothing, 2])
    expect(score(table, 1)).toBe(620)
  })
})

describe('questions', () => {
  const { library } = loadLibrary([join(import.meta.dirname, '..', 'packs')])
  const packs = library.packs.map(({ name }) => name)
  const themes = library.themes.map(({ id }) => id)

  it.each([
    ['fr', [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5]],
    ['en', [2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4]],
  ] as [Lang, number[]][])('[LADDER-08] harder and harder, from the packs: %s', (lang, levels) => {
    for (let n = 0; n < 50; n++) {
      const difficulty = n % 2 ? 'easy' : 'hard'
      const over = { lang, difficulty, packs, themes } as const
      const table = ladder(['Ana'], { library, settings: over })
      const drawn = table.state.round!.keys.map((key) => library.get(lang, key)!)
      expect(drawn.map(({ difficulty }) => difficulty)).toEqual(levels)
      expect(drawn.every(({ type }) => type === 'choice')).toBe(true)
      expect(new Set(drawn).size).toBe(15)
      expect(new Set(drawn.map(({ theme }) => theme)).size).toBeGreaterThanOrEqual(8)
      table.game.dispose()
    }
  })

  it('[LADDER-08] fewer questions than steps', () => {
    const few = testLibrary(2, ['one']).packs[0]!.questions['fr']!.filter((q) => q.type === 'choice')
    expect(drawLadder(few, 15)).toHaveLength(2)
    expect(drawLadder([], 15)).toEqual([])
  })

  it('[LADDER-09] a cancelled question is replaced', () => {
    const table = ladder(['Ana', 'Bob'])
    const level = () =>
      testLibrary().get('fr', table.state.round!.keys[table.state.round!.index]!)!.difficulty
    climb(table, 1, 0, 1)
    until(table, 'question')
    const [key, difficulty] = [table.state.current!.key, level()]
    expect(peekAt(table, 1, 0)).toBeNull()
    give(table, 0, bad, 2)
    table.game.admin({ do: 'skip' })
    until(table, 'question')
    expect(table.state.current!.key).not.toBe(key)
    expect(level()).toBe(difficulty)
    expect(view(table, 0).progress).toEqual({ index: 1, total: 15 })
    expect(climbOf(table, 1).lifelines).toContainEqual({ do: 'peek', used: false, possible: true })

    ask(table, [0, bad, 2], [1, good, 2])
    expect(climbOf(table, 0).left).toBe('wrong')
    table.game.admin({ do: 'skip' })
    until(table, 'question')
    expect(view(table, 0).progress).toEqual({ index: 1, total: 15 })
    expect(climbOf(table, 0)).toMatchObject({ left: null, now: 50 })
    expect(climbOf(table, 1)).toMatchObject({ left: null, now: 50 })
    expect(score(table, 0)).toBe(0)

    climb(table, 14, 0, 1)
    expect(score(table, 0)).toBe(2000)
    expect(level()).toBe(3)
    table.game.admin({ do: 'skip' })
    until(table, 'question')
    expect(level()).toBe(3)
    expect(score(table, 0)).toBe(0)
    expect(view(table, 0).progress).toEqual({ index: 14, total: 15 })
    climb(table, 1, 0, 1)
    expect(score(table, 0)).toBe(2000)
    expect(new Set(table.state.round!.keys).size).toBe(15)

    // Never one that the ladder already holds for later.
    const often = ladder(['Ana'])
    for (let n = 0; n < 6; n++) {
      until(often, 'question')
      often.game.admin({ do: 'skip' })
      expect(new Set(often.state.round!.keys).size).toBe(15)
    }
  })
})

describe('lifelines', () => {
  it('[LADDER-10] 50:50', () => {
    const table = ladder(['Ana', 'Bob'])
    until(table, 'question')
    expect(useIt(table, 0, { do: 'fifty' })).toBeNull()
    const both = [indexOf(table, 'Danube'), indexOf(table, 'Rhin')].sort((a, b) => a - b)
    expect(climbOf(table, 0).two).toEqual(both)
    expect(climbOf(table, 1).two).toBeNull()
    expect(view(table, 1).question).not.toHaveProperty('two')
    give(table, 0, four('Elbe'), 3)
    expect(view(table, 0).answer).toBeNull()
    give(table, 1, four('Elbe'), 3)
    expect(view(table, 1).answer).not.toBeNull()
    ask(table, [0, good, 4])
    expect(climbOf(table, 0).left).toBeNull()
    until(table, 'question')
    expect(climbOf(table, 0).two).toBeNull()
  })

  it('[SEC-01] the place of the right answer says nothing', () => {
    const [among, inTwo] = [new Set<number>(), new Set<number>()]
    for (let n = 0; n < 100; n++) {
      const table = ladder(['Ana'])
      until(table, 'question')
      useIt(table, 0, { do: 'fifty' })
      const place = indexOf(table, 'Danube')
      among.add(place)
      inTwo.add(climbOf(table, 0).two!.indexOf(place))
      table.game.dispose()
    }
    expect([...among].sort()).toEqual([0, 1, 2, 3])
    expect([...inTwo].sort()).toEqual([0, 1])
  })

  it('[LADDER-11] ask the room', () => {
    const table = ladder(['Ana', 'Bob', 'Cleo', 'Dan', 'Eve'])
    until(table, 'question')
    give(table, 1, good, 0)
    give(table, 2, bad, 0)
    expect(climbOf(table, 0).room).toBeNull()
    expect(useIt(table, 0, { do: 'room' })).toBeNull()
    const counts = (list: Record<string, number>) => {
      const expected = [0, 0, 0, 0]
      for (const [label, n] of Object.entries(list)) expected[indexOf(table, label)] = n
      return expected
    }
    expect(climbOf(table, 0).room).toEqual({ counts: counts({ Danube: 1, Rhin: 1 }), total: 4 })
    table.events.changed.mockClear()
    give(table, 3, good, 0)
    expect(table.events.changed).toHaveBeenCalled()
    expect(climbOf(table, 0).room).toEqual({ counts: counts({ Danube: 2, Rhin: 1 }), total: 4 })
    give(table, 4, nothing, 0)
    expect(climbOf(table, 0).room!.counts).toEqual(counts({ Danube: 2, Rhin: 1 }))
    for (const i of [1, 2, 3, 4]) expect(climbOf(table, i).room).toBeNull()
  })

  it('[LADDER-12] peek at a choice, a stop, silence, and the audience', () => {
    const table = ladder(['Ana', 'Bob'])
    until(table, 'question')
    expect(peekAt(table, 0, 1)).toBeNull()
    expect(climbOf(table, 0).peek).toEqual({ name: 'Bob', saw: 'waiting' })
    give(table, 1, bad, 0)
    expect(climbOf(table, 0).peek).toEqual({ name: 'Bob', saw: indexOf(table, 'Rhin') })

    const stops = ladder(['Ana', 'Bob'])
    until(stops, 'question')
    peekAt(stops, 0, 1)
    give(stops, 1, stop, 0)
    expect(climbOf(stops, 0).peek!.saw).toBe('stops')

    const silent = ladder(['Ana', 'Bob'])
    until(silent, 'question')
    peekAt(silent, 0, 1)
    at(silent, 40.1)
    give(silent, 1, nothing, 40)
    expect(climbOf(silent, 0).peek!.saw).toBe('silent')

    const crowd = ladder(['Ana', 'Bob'])
    ask(crowd, [0, good, 2], [1, bad, 2])
    until(crowd, 'question')
    peekAt(crowd, 0, 1)
    give(crowd, 1, good, 0)
    expect(climbOf(crowd, 0).peek!.saw).toBe(indexOf(crowd, 'Danube'))

    const passes = ladder(['Ana', 'Bob'])
    ask(passes, [0, good, 2], [1, bad, 2])
    until(passes, 'question')
    peekAt(passes, 0, 1)
    give(passes, 1, nothing, 0)
    expect(climbOf(passes, 0).peek!.saw).toBe('silent')
  })

  it('[LADDER-14] the target answers at the last second', () => {
    const table = ladder(['Ana', 'Bob', 'Cleo'])
    until(table, 'question')
    peekAt(table, 0, 1)
    expect(view(table, 0).question!.limit).toBe(55)
    expect(view(table, 1).question!.limit).toBe(40)
    expect(table.game.hostView().question!.limit).toBe(40)
    at(table, 40.5)
    expect(phase(table)).toBe('question')
    expect(table.game.hostView().question!.limit).toBe(55)
    give(table, 2, good, 40.5)
    expect(view(table, 2).answer).toBeNull()
    at(table, 41)
    expect(climbOf(table, 0).peek!.saw).toBe('waiting')
    give(table, 1, good, 39.9)
    give(table, 2, nothing, 40)
    expect(climbOf(table, 0).peek!.saw).toBe(indexOf(table, 'Danube'))
    at(table, 54)
    expect(phase(table)).toBe('question')
    give(table, 0, good, 54)
    expect(phase(table)).toBe('reveal')
    expect([0, 1, 2].map((i) => climbOf(table, i).left)).toEqual([null, null, 'stopped'])
  })

  it('[LADDER-15] the extra time, only when it is needed, and once', () => {
    const plain = ladder(['Ana', 'Bob'])
    until(plain, 'question')
    useIt(plain, 0, { do: 'fifty' })
    expect(view(plain, 0).question!.limit).toBe(40)
    at(plain, 40.1)
    expect(phase(plain)).toBe('holding')

    const both = ladder(['Ana', 'Bob'])
    until(both, 'question')
    peekAt(both, 0, 1)
    useIt(both, 0, { do: 'room' })
    at(both, 40)
    give(both, 1, nothing, 40)
    // The phone gave up at the limit it knew of: it does not count.
    give(both, 0, nothing, 40)
    expect(view(both, 0).answer).toBeNull()
    at(both, 54.9)
    expect(phase(both)).toBe('question')
    at(both, 55.1)
    expect(phase(both)).toBe('holding')

    const early = ladder(['Ana', 'Bob'])
    until(early, 'question')
    peekAt(early, 0, 1)
    give(early, 0, good, 0)
    at(early, 40.1)
    expect(phase(early)).toBe('holding')
  })

  it('[LADDER-16] the last one climbing still has the audience', () => {
    const table = ladder(['Ana', 'Bob', 'Cleo'])
    ask(table, [0, good, 2], [1, bad, 2], [2, bad, 2])
    until(table, 'question')
    expect(view(table, 0).ladder!.climbing).toBe(1)
    expect(climbOf(table, 0).targets.map(({ name }) => name).sort()).toEqual(['Bob', 'Cleo'])
    expect(useIt(table, 0, { do: 'room' })).toBeNull()
    expect(peekAt(table, 0, 2)).toBeNull()
    give(table, 1, bad, 0)
    give(table, 2, good, 0)
    const { room, peek } = climbOf(table, 0)
    expect(room!.counts.reduce((a, b) => a + b)).toBe(2)
    expect(peek!.saw).toBe(indexOf(table, 'Danube'))
  })

  it('[LADDER-16] those who climb are offered first', () => {
    const table = ladder(['Ana', 'Bob', 'Cleo', 'Dan'])
    setScore(table, 1, 500)
    ask(table, [0, good, 2], [1, bad, 2], [2, good, 2], [3, good, 2])
    until(table, 'question')
    setScore(table, 3, 100)
    expect(climbOf(table, 0).targets.map(({ name }) => name)).toEqual(['Dan', 'Cleo', 'Bob'])

    const crowd = ladder(Array.from({ length: 40 }, (_, i) => `P${i}`))
    until(crowd, 'question')
    expect(climbOf(crowd, 0).targets).toHaveLength(30)
  })

  it('[LADDER-17] alone in the game', () => {
    const table = ladder(['Ana'])
    until(table, 'question')
    expect(climbOf(table, 0).lifelines).toEqual([
      { do: 'fifty', used: false, possible: true },
      { do: 'room', used: false, possible: false },
      { do: 'peek', used: false, possible: false },
    ])
    expect(climbOf(table, 0).targets).toEqual([])
    expect(useIt(table, 0, { do: 'room' })).toBe('lifeline-refused')
    expect(useIt(table, 0, { do: 'peek', target: 'x' })).toBe('lifeline-refused')
    expect(useIt(table, 0, { do: 'fifty' })).toBeNull()
  })

  it('[LADDER-18] once each, and only while the question can be answered', () => {
    const table = team()
    until(table, 'reading')
    expect(useIt(table, 0, { do: 'room' })).toBe('lifeline-refused')
    until(table, 'question')
    table.game.admin({ do: 'pause' })
    expect(useIt(table, 0, { do: 'room' })).toBe('lifeline-refused')
    table.game.admin({ do: 'resume' })
    pass(table, 3.5)
    for (const target of [table.ids[0]!, teamId(table, 'Reds'), 'nobody']) {
      expect(useIt(table, 0, { do: 'peek', target })).toBe('lifeline-refused')
    }
    expect(climbOf(table, 0).lifelines.every(({ used, possible }) => !used && possible)).toBe(true)
    // For a question that is over.
    const [id] = table.ids
    expect(table.game.useLifeline(id!, 999, { do: 'room' })).toBe('lifeline-refused')
    expect(peekAt(table, 0, 3)).toBeNull()
    expect(useIt(table, 0, { do: 'peek', target: table.ids[3]! })).toBeNull()
    expect(table.state.current!.uses).toHaveLength(1)
    give(table, 0, good, 5)
    expect(useIt(table, 0, { do: 'room' })).toBe('lifeline-refused')
    ask(table, [3, good, 6])
    until(table, 'question')
    peekAt(table, 1, 3)
    expect(climbOf(table, 1).peek).toBeNull()
    expect(climbOf(table, 1).lifelines).toContainEqual({ do: 'peek', used: true, possible: false })
  })

  it('[LADDER-19] whoever arrives later is in the audience', () => {
    const table = ladder(['Ana'])
    until(table, 'question')
    const joined = table.game.join('Bob')
    if (typeof joined === 'string') throw new Error(joined)
    table.ids.push(joined.id)
    ask(table, [0, good, 5])
    until(table, 'question')
    expect(climbOf(table, 1)).toMatchObject({ left: 'audience', now: 0 })
    expect(useIt(table, 1, { do: 'fifty' })).toBe('lifeline-refused')
    ask(table, [0, good, 5], [1, good, 5])
    expect(score(table, 1)).toBe(10)
    expect(table.game.hostView().fallen).toEqual([])
  })
})

describe('in teams', () => {
  /** The answers of the running question, in that order. */
  const vote = (table: Table, ...given: [player: number, pick: Choose, seconds: number][]) => {
    for (const [i, pick, seconds] of given) {
      at(table, seconds)
      expect(phase(table)).toBe('question')
      give(table, i, pick, seconds)
    }
  }
  /** A team that holds 50 points, Dan in the audience, once these votes are given. */
  const after = (...given: [player: number, pick: Choose, seconds: number][]) => {
    const table = team()
    ask(table, [0, good, 1], [1, good, 1], [2, good, 1], [3, bad, 1])
    until(table, 'question')
    give(table, 3, nothing, 0)
    vote(table, ...given)
    return table
  }

  it('[LADDER-39] the majority decides, then the first vote given', () => {
    const table = team()
    until(table, 'question')
    vote(table, [3, good, 1], [2, bad, 1], [0, good, 2])
    expect(phase(table)).toBe('question')
    expect(table.game.hostView()).toMatchObject({ answered: 1, expected: 2 })
    const danube = good(table)
    vote(table, [1, good, 3])
    expect(phase(table)).toBe('reveal')
    expect(climbOf(table, 2)).toMatchObject({ left: null, now: 50 })
    expect(view(table, 2).result).toMatchObject({ verdict: 'right', decided: danube })
    expect(view(table, 3).result).toMatchObject({ verdict: 'right' })
    expect(view(table, 3).result).not.toHaveProperty('decided')

    until(table, 'question')
    vote(table, [3, good, 1], [0, good, 2], [1, bad, 3], [2, nothing, 4])
    expect(phase(table)).toBe('reveal')
    expect(climbOf(table, 0)).toMatchObject({ left: null, now: 100 })

    until(table, 'question')
    vote(table, [3, good, 1], [1, bad, 2], [0, good, 3], [2, nothing, 4])
    expect(climbOf(table, 0)).toMatchObject({ left: 'wrong', now: 0 })
  })

  it('[LADDER-40] a stop is voted for, a blank vote leaves the choice to the others', () => {
    const left = (table: Table) => {
      until(table, 'reveal')
      const { left, now } = climbOf(table, 0)
      return [left, now, score(table, 0)]
    }
    expect(left(after([0, good, 1], [1, stop, 2], [2, stop, 3]))).toEqual(['stopped', 50, 50])
    expect(left(after([0, stop, 1], [1, good, 2], [2, bad, 3]))).toEqual(['stopped', 50, 50])
    expect(left(after([0, nothing, 1], [1, nothing, 2], [2, good, 3]))).toEqual([null, 100, 0])
    expect(left(after([0, nothing, 1], [1, nothing, 2], [2, nothing, 3]))).toEqual(['stopped', 50, 50])
    // What the phones send by themselves at the limit.
    const quiet = after()
    at(quiet, 40.1)
    for (const i of [0, 1, 2]) give(quiet, i, nothing, 40)
    expect(left(quiet)).toEqual(['stopped', 50, 50])
    const off = after()
    for (const i of [0, 1, 2]) off.away.add(i)
    expect(left(off)).toEqual(['stopped', 50, 50])
  })

  it('[LADDER-41] the lifelines are for any member who has not voted', () => {
    const table = team()
    until(table, 'question')
    give(table, 1, nothing, 0)
    expect(useIt(table, 1, { do: 'fifty' })).toBe('lifeline-refused')
    expect(climbOf(table, 1).lifelines.some(({ possible }) => possible)).toBe(false)
    expect(climbOf(table, 2).lifelines.every(({ possible }) => possible)).toBe(true)
    expect(useIt(table, 0, { do: 'fifty' })).toBeNull()
    expect(useIt(table, 2, { do: 'fifty' })).toBeNull()
    expect(table.state.current!.uses).toHaveLength(1)
    for (const i of [0, 1, 2]) expect(climbOf(table, i).two).toHaveLength(2)
    expect(climbOf(table, 3).two).toBeNull()
    ask(table, [0, good, 5], [2, good, 5], [3, good, 5])

    until(table, 'question')
    expect(climbOf(table, 2).two).toBeNull()
    expect(climbOf(table, 2).lifelines[0]).toEqual({ do: 'fifty', used: true, possible: false })
    expect(peekAt(table, 0, 3)).toBeNull()
    for (const i of [0, 1, 2]) {
      expect(view(table, i).question!.limit).toBe(55)
      expect(climbOf(table, i).peek).toEqual({ name: 'Dan', saw: 'waiting' })
    }
    give(table, 3, good, 0)
    give(table, 0, nothing, 0)
    give(table, 1, nothing, 0)
    at(table, 50)
    give(table, 2, good, 50)
    until(table, 'reveal')
    expect(climbOf(table, 0)).toMatchObject({ left: null, now: 100 })
  })

  it('[LADDER-42] a 50:50 gives back the votes for what it removes', () => {
    const begin = () => {
      const table = team()
      until(table, 'question')
      vote(table, [3, good, 1], [0, four('Elbe'), 2], [2, bad, 3])
      expect(useIt(table, 1, { do: 'fifty' })).toBeNull()
      expect([0, 1, 2].map((i) => climbOf(table, i).again)).toEqual([true, false, false])
      expect([0, 2].map((i) => view(table, i).answer)).toEqual([null, bad(table)])
      expect(climbOf(table, 0).two).toHaveLength(2)
      vote(table, [1, good, 4])
      expect(phase(table)).toBe('question')
      return table
    }
    // Cleo and Bob are equal, and she was first: the second vote of Ana decides.
    const again = begin()
    vote(again, [0, good, 6])
    expect(phase(again)).toBe('reveal')
    expect(climbOf(again, 0).left).toBeNull()
    expect(view(again, 0).result!.seconds).toBe(6)

    const silent = begin()
    silent.away.add(0)
    until(silent, 'reveal')
    expect(climbOf(silent, 1).left).toBe('wrong')
    expect(view(silent, 0).answer).toBeNull()
  })

  it('[LADDER-43] a lifeline that gives time gives back a vote sent by the clock', () => {
    const table = team()
    until(table, 'question')
    vote(table, [3, good, 1], [2, bad, 2])
    at(table, 39.5)
    give(table, 0, nothing, 40)
    expect(view(table, 0).answer).toEqual({ mode: 'pass' })
    expect(useIt(table, 1, { do: 'room' })).toBeNull()
    expect(view(table, 0).answer).toBeNull()
    expect(climbOf(table, 0).again).toBe(false)
    expect(view(table, 2).answer).toEqual(bad(table))
    vote(table, [0, good, 50], [1, good, 51])
    expect(climbOf(table, 0)).toMatchObject({ left: null, now: 50 })
  })

  it('[LADDER-44] an absent member is not waited for, and can come back', () => {
    const table = team()
    until(table, 'question')
    vote(table, [3, good, 1], [1, bad, 2])
    table.away.add(1)
    vote(table, [0, good, 10], [2, nothing, 11])
    expect(phase(table)).toBe('reveal')
    expect(climbOf(table, 0).left).toBe('wrong')

    const back = team()
    until(back, 'question')
    back.away.add(1)
    peekAt(back, 3, 0)
    vote(back, [0, bad, 2], [2, good, 3])
    expect(climbOf(back, 3).peek!.saw).toBe('waiting')
    back.events.changed.mockClear()
    at(back, 12)
    expect(climbOf(back, 3).peek!.saw).toBe(indexOf(back, 'Rhin'))
    expect(back.events.changed).toHaveBeenCalled()
    back.away.delete(1)
    vote(back, [1, good, 15])
    expect(climbOf(back, 3).peek!.saw).toBe(indexOf(back, 'Danube'))
    vote(back, [3, good, 16])
    expect(climbOf(back, 0)).toMatchObject({ left: null, now: 50 })
  })

  it('[LADDER-44] a whole team that is absent has not decided', () => {
    const table = team()
    for (const i of [0, 1, 2]) table.away.add(i)
    until(table, 'question')
    peekAt(table, 3, 0)
    expect(climbOf(table, 3).peek!.saw).toBe('waiting')
    expect(table.game.hostView()).toMatchObject({ answered: 0, expected: 2 })
    table.away.delete(1)
    at(table, 5)
    give(table, 1, good, 5)
    expect(climbOf(table, 3).peek!.saw).toBe(indexOf(table, 'Danube'))
  })

  it('[LADDER-47] a team in the audience votes too', () => {
    const table = after([0, stop, 1], [1, stop, 1], [2, stop, 1])
    expect(climbOf(table, 0).left).toBe('stopped')
    // Dan has fallen too: somebody must still climb.
    table.state.round!.climbs![table.ids[3]!]!.left = null
    until(table, 'question')
    give(table, 0, stop, 0)
    expect(view(table, 0).answer).toBeNull()
    vote(table, [3, good, 1], [0, good, 1], [1, bad, 2], [2, good, 3])
    expect(score(table, 0)).toBe(60)
    ask(table, [3, good, 1], [0, good, 1], [1, bad, 2], [2, bad, 3])
    expect(score(table, 0)).toBe(60)
  })

  it('[LADDER-24] from outside: the room counts the players, a peek only what is decided', () => {
    const table = team()
    until(table, 'question')
    give(table, 1, good, 0)
    give(table, 2, bad, 0)
    useIt(table, 3, { do: 'room' })
    expect(climbOf(table, 3).room).toMatchObject({ total: 3 })
    expect(climbOf(table, 3).room!.counts.reduce((a, b) => a + b)).toBe(2)
    expect(climbOf(table, 3).targets).toEqual([{ id: teamId(table, 'Reds'), name: 'Reds', badge: 0 }])
    useIt(table, 3, { do: 'peek', target: teamId(table, 'Reds') })
    expect(climbOf(table, 3).peek).toEqual({ name: 'Reds', saw: 'waiting' })
    give(table, 0, bad, 0)
    expect(climbOf(table, 3).peek!.saw).toBe(indexOf(table, 'Rhin'))
  })

  it('[LADDER-25] no action before nor during the ladder, and the free ones are kept', () => {
    const table = planned(() => twoTeams(4), 'truefalse', 'truefalse', 'ladder', 'truefalse')
    toRound(table, 1)
    for (const i of [0, 1, 2, 3]) setScore(table, i, i < 2 ? 300 : 200)
    while (table.state.round!.index < 9 || phase(table) !== 'reveal') {
      if (phase(table) === 'reveal') expect(view(table, 0).offer).not.toBeNull()
      table.game.admin({ do: 'next' })
    }
    expect(view(table, 0).offer).toBeNull()
    expect(table.game.buy(table.ids[0]!, { do: 'double', price: 99 })).toBe('action-refused')
    until(table, 'ranking')
    expect(view(table, 0).nextKind).toBe('ladder')
    expect([0, 2].map((i) => view(table, i).freeAction)).toEqual([false, true])
    ask(table, [0, good, 5], [2, good, 5])
    expect(view(table, 0).offer).toBeNull()
    setScore(table, 0, 100)
    ask(table, [1, nothing, 5], [3, nothing, 5])
    expect(view(table, 0).offer).not.toBeNull()
    expect(view(table, 2).offer!.actions).toMatchObject({ steal: { free: true }, block: { free: true } })
    until(table, 'ranking')
    expect([0, 2].map((i) => view(table, i).freeAction)).toEqual([true, true])
  })

  it('[ACTION-51] free actions used at the last reveal of the ladder, the others are kept', () => {
    const table = planned(() => twoTeams(4), 'truefalse', 'ladder', 'truefalse')
    setScore(table, 0, 300)
    until(table, 'ranking')
    expect(view(table, 0).nextKind).toBe('ladder')
    ask(table, [0, nothing, 5], [2, nothing, 5])
    // Blues use one of theirs, then are ahead of Reds.
    const free = (i: number) =>
      actions.filter((act) => view(table, i).offer!.actions[act].free)
    expect([free(0), free(2)]).toEqual([[], [...actions]])
    expect(table.game.buy(table.ids[2]!, { do: 'double', price: 0 })).toBeNull()
    setScore(table, 2, 1000)
    until(table, 'ranking')
    expect(view(table, 2).bought).toMatchObject({ do: 'double', free: true })
    until(table, 'question')
    ask(table)
    expect([free(0), free(2)]).toEqual([[...actions], ['steal', 'block']])
  })

  const alone = (kinds: Kind[]) => () =>
    started({ nicks: ['Ana', 'Bob'], settings: { kinds, rounds: 4, actions: true } })

  it('[LADDER-37] the free actions of a lone player are kept through the ladder', () => {
    const table = planned(alone(['truefalse', 'ladder']), 'truefalse', 'ladder', 'truefalse')
    setScore(table, 0, 300)
    until(table, 'ranking')
    expect(view(table, 0).nextKind).toBe('ladder')
    expect([0, 1].map((i) => view(table, i).freeAction)).toEqual([false, true])
    ask(table, [0, nothing, 5], [1, nothing, 5])
    setScore(table, 1, 1000)
    until(table, 'ranking')
    expect([0, 1].map((i) => view(table, i).freeAction)).toEqual([true, true])
  })

  it('[LADDER-38] nothing is bought for a ladder by accident, nor promised after the last round', () => {
    const table = planned(alone(['truefalse', 'ladder']), 'truefalse', 'ladder', 'truefalse')
    setScore(table, 0, 300)
    until(table, 'reveal')
    const { price } = view(table, 0).offer!
    expect(table.game.buy(table.ids[0]!, { do: 'double', price })).toBeNull()
    // The rest of the round goes away, as when no excerpt can be played.
    table.state.round!.keys.length = table.state.round!.index + 1
    until(table, 'ranking')
    ask(table, [0, good, 5], [1, nothing, 5])
    expect(view(table, 0).actions).toEqual([])
    expect(score(table, 0)).toBe(300)

    const last = planned(alone(['truefalse', 'ladder']), 'truefalse', 'ladder')
    setScore(last, 0, 300)
    until(last, 'ranking')
    expect(view(last, 1).nextKind).toBe('ladder')
    expect(view(last, 1).freeAction).toBe(false)
  })
})

describe('around the ladder', () => {
  it('[LADDER-26] once per game when it is switched on', () => {
    const places = new Set<number>()
    for (let n = 0; n < 60; n++) {
      const rounds = [1, 3, 8][n % 3]!
      const table = started({
        library: testLibrary(40),
        settings: { rounds, kinds: ['risk', 'truefalse', 'ladder', 'sudoku'] },
      })
      const { plan } = table.state
      expect(plan).toHaveLength(rounds)
      expect(plan.filter((kind) => kind === 'ladder')).toHaveLength(1)
      const place = plan.indexOf('ladder')
      if (rounds === 8) places.add(place)
      if (place > 0) {
        toRound(table, place - 1)
        while (phase(table) !== 'ranking') table.game.admin({ do: 'next' })
        expect(view(table, 0).themeChoice).toBeNull()
      }
      toRound(table, place)
      expect(table.state.round).toMatchObject({ kind: 'ladder', theme: null })
      table.game.dispose()
    }
    expect(places.size).toBeGreaterThan(4)

    expect(started({ settings: { kinds, rounds: 8 } }).state.plan).toEqual(['ladder'])
    const few = started({
      library: testLibrary(14, ['one']),
      settings: { kinds: ['ladder', 'truefalse'], rounds: 2, themes: ['one'] },
    })
    expect(few.state.plan).toEqual(['truefalse', 'truefalse'])
  })

  it('[LADDER-27] the server restarts', () => {
    const again = (table: Table): Table => {
      table.game.dispose()
      const state = JSON.parse(JSON.stringify(table.state)) as Table['state']
      const game = new Game(state, testLibrary(), rules, table.events)
      game.restore()
      game.admin({ do: 'resume' })
      return { ...table, game, state, away: new Set() }
    }
    const table = ladder(['Ana', 'Bob'])
    climb(table, 2, 0, 1)
    until(table, 'question')
    useIt(table, 0, { do: 'room' })
    const { key } = table.state.current!
    const back = again(table)
    until(back, 'question')
    expect(back.state.current!.key).not.toBe(key)
    expect(view(back, 0).progress).toEqual({ index: 2, total: 15 })
    expect(climbOf(back, 0)).toMatchObject({ left: null, now: 100 })
    expect(climbOf(back, 0).lifelines[1]).toEqual({ do: 'room', used: false, possible: true })

    ask(back, [0, good, 5], [1, bad, 5])
    const revealed = again(back)
    expect(phase(revealed)).toBe('reveal')
    expect(climbOf(revealed, 0)).toMatchObject({ left: null, now: 150 })
    ask(revealed, [0, good, 5], [1, good, 5])
    expect(climbOf(revealed, 0).now).toBe(200)
  })

  it('[LADDER-28] players are removed', () => {
    const table = team()
    until(table, 'question')
    give(table, 0, bad, 0)
    at(table, 1)
    give(table, 1, good, 1)
    table.game.admin({ do: 'remove', player: table.ids[0]! })
    table.ids[0] = table.ids[1]!
    give(table, 3, good, 1)
    expect(phase(table)).toBe('question')
    give(table, 2, nothing, 1)
    expect(phase(table)).toBe('reveal')
    expect(climbOf(table, 1)).toMatchObject({ left: null, now: 50 })

    const two = ladder(['Ana', 'Bob'])
    ask(two, [0, good, 2], [1, bad, 2])
    until(two, 'question')
    two.game.admin({ do: 'remove', player: two.ids[0]! })
    two.ids[0] = two.ids[1]!
    give(two, 1, good, 1)
    until(two, 'reveal')
    pass(two, rules.phases.reveal + 0.5)
    expect(phase(two)).toBe('podium')
  })

  it('[LADDER-33] a stop during the extra time is a stop', () => {
    const table = team()
    climb(table, 4, 0, 1, 2, 3)
    until(table, 'question')
    give(table, 0, bad, 0)
    peekAt(table, 1, 3)
    at(table, 45)
    give(table, 1, stop, 45)
    give(table, 2, stop, 45)
    until(table, 'reveal')
    expect(climbOf(table, 1)).toMatchObject({ left: 'stopped', now: 200 })
    expect(score(table, 1)).toBe(200)

    const two = ladder(['Ana', 'Bob'])
    until(two, 'question')
    peekAt(two, 0, 1)
    useIt(two, 1, { do: 'room' })
    at(two, 45)
    give(two, 1, stop, 45)
    expect(climbOf(two, 0).peek!.saw).toBe('stops')
  })

  it('[LADDER-34] a vote on its way at the limit', () => {
    const table = team()
    until(table, 'question')
    peekAt(table, 3, 0)
    give(table, 3, good, 0)
    at(table, 40.1)
    give(table, 0, nothing, 40)
    give(table, 2, nothing, 40)
    expect(climbOf(table, 3).peek!.saw).toBe('waiting')
    at(table, 41)
    expect(phase(table)).toBe('holding')
    give(table, 1, good, 39.9)
    expect(phase(table)).toBe('reveal')
    expect(climbOf(table, 0)).toMatchObject({ left: null, now: 50 })
  })

  it('[LADDER-46] games saved when the members decided in turn', () => {
    const load = (table: Table, change: (state: Table['state']) => void): Table => {
      table.game.dispose()
      const state = JSON.parse(JSON.stringify(table.state)) as Table['state']
      change(state)
      const game = new Game(state, testLibrary(), rules, table.events)
      game.restore()
      game.admin({ do: 'resume' })
      return { ...table, game, state, away: new Set() }
    }
    const old = { candidate: 'gone', turn: 1 }
    const table = team()
    climb(table, 1, 0, 1, 2, 3)
    until(table, 'question')
    const back = load(table, ({ round, current }) => {
      for (const climbs of [round!.climbs!, current!.before!]) {
        for (const one of Object.values(climbs)) Object.assign(one, old)
      }
    })
    ask(back, [0, good, 1], [1, bad, 2], [2, good, 3], [3, good, 3])
    expect(climbOf(back, 1)).toMatchObject({ left: null, now: 100 })

    ask(back, [0, stop, 1], [1, stop, 2], [2, stop, 3], [3, stop, 3])
    // A stop was a pass, then, and the climbs had no votes.
    const revealed = load(back, ({ history }) => {
      const { finals, outcomes, gains } = history.at(-1)!
      for (const side of Object.keys(finals!)) finals![side] = { mode: 'pass' }
      for (const one of Object.values(outcomes)) one.answer = { mode: 'pass' }
      for (const gain of Object.values(gains)) delete gain.by
    })
    expect(phase(revealed)).toBe('reveal')
    for (const i of [0, 3]) {
      expect(view(revealed, i).result!.verdict).toBe('none')
      expect(climbOf(revealed, i)).toMatchObject({ left: 'stopped', leftNow: true, now: 100 })
    }
    until(revealed, 'podium')
    expect(score(revealed, 0)).toBe(100)
  })

  it('[LADDER-35] an action bought at the last reveal, then the question is cancelled', () => {
    const table = planned(() => twoTeams(2), 'ladder', 'truefalse')
    for (const [i, points] of [[0, 1000], [2, 500]] as const) setScore(table, i, points)
    climb(table, 1, 0, 2)
    ask(table, [1, nothing, 5], [3, nothing, 5])
    const target = teamId(table, 'Reds')
    const { price } = view(table, 2).offer!
    expect(table.game.buy(table.ids[2]!, { do: 'steal', target, price })).toBeNull()
    expect(table.state.bought).toHaveLength(1)
    table.game.admin({ do: 'skip' })
    expect(table.state.bought).toEqual([])
    expect([score(table, 0), score(table, 2)]).toEqual([1000, 500])
    until(table, 'question')
    ask(table, [1, nothing, 5], [3, nothing, 5])
    expect([score(table, 0), score(table, 2)]).toEqual([1050, 550])
    expect(view(table, 0).actions).toEqual([])
  })

  it('[LADDER-31] other values in the rules file', () => {
    const custom = mergeRules({ kinds: { ladder: { questions: 10, audience: 0 } } })
    const table = ladder(['Ana', 'Bob'], { rules: custom })
    ask(table, [0, good, 2], [1, bad, 2])
    climb(table, 9, 0, 1)
    expect([score(table, 0), score(table, 1)]).toEqual([800, 0])
    expect(climbOf(table, 0).left).toBe('top')
    expect(() => mergeRules({ kinds: { ladder: { questions: 16 } } })).toThrow('ladder.questions')
  })
})
