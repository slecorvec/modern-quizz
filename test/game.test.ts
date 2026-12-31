import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLibrary } from '../server/packs.ts'
import { defaultRules as rules } from '../shared/rules.ts'
import { typeOf, type Kind, type Question } from '../shared/types.ts'
import {
  ask,
  bool,
  browse,
  everyone,
  four,
  give,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  started,
  teamId,
  toRound,
  two,
  typed,
  until,
  view,
  type Table,
} from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

const duo = ['Ana', 'Bob']
const trio = [...duo, 'Cleo']
const large = testLibrary(40)
const good = four('Danube')
const bad = four('Rhin')

const readyAll = (table: Table, except?: number) =>
  table.ids.forEach((id, i) => i !== except && table.game.markReady(id, table.state.current!.id))
const lastAnswer = (table: Table, i: number) => table.state.history.at(-1)!.outcomes[table.ids[i]!]
const questionOf = (library: typeof large, key: string): Question => library.get('fr', key)!

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

describe('joining', () => {
  it('[LOBBY-03] a nickname has 1 to 16 characters and is not already taken', () => {
    const { game, state } = lobby({ nicks: ['Léa'] })
    expect(game.join('x')).toHaveProperty('key')
    expect(game.join('y'.repeat(16))).toHaveProperty('key')
    expect(game.join('z'.repeat(17))).toBe('nick-invalid')
    expect(game.join('')).toBe('nick-invalid')
    expect(game.join('   ')).toBe('nick-invalid')
    expect(game.join('LEA')).toBe('nick-taken')
    expect(game.join(' L e a ')).toBe('nick-taken')
    expect(state.players).toHaveLength(3)
  })

  it('[LOBBY-09] a game holds 300 players', () => {
    const nicks = Array.from({ length: 299 }, (_, i) => `P${i}`)
    const { game, state } = lobby({ nicks })
    expect(game.join('P299')).toHaveProperty('key')
    const before = structuredClone(state.players)
    expect(before).toHaveLength(300)
    expect(game.join('Ana')).toBe('full')
    expect(state.players).toEqual(before)
  })

  it('[LOBBY-07] a game starts with one player, not with none', () => {
    const table = lobby({ nicks: [] })
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('lobby')
    const joined = table.game.join('Ana')
    if (typeof joined === 'string') throw new Error(joined)
    table.ids.push(joined.id)
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('intro')
    ask(table, [0, good, 1])
    until(table, 'podium')
    expect(view(table, 0).podium).toMatchObject([{ name: 'Ana', score: 150 }])
  })

  it('finds a player again by key or recovery code', () => {
    const { game, state } = lobby()
    const { key, recovery, id } = state.players[0]!
    expect(game.byKey(key)?.id).toBe(id)
    expect(game.byRecovery(recovery.toLowerCase())?.id).toBe(id)
    expect(game.byKey('nope')).toBeUndefined()
  })

  it('lets a latecomer play from the next question, from zero', () => {
    const table = started()
    until(table, 'question')
    const late = table.game.join('Late') as { id: string }
    table.ids.push(late.id)
    expect(view(table, 1).playing).toBe(false)
    give(table, 0, good, 0)
    expect(phase(table)).toBe('reveal')
    until(table, 'question')
    expect(view(table, 1)).toMatchObject({ playing: true, me: { score: 0 } })
  })
})

describe('response time', () => {
  it('[TIME-03] phones that are not ready are awaited three seconds at most', () => {
    const table = started({ nicks: duo })
    readyAll(table)
    pass(table, 8)
    expect(phase(table)).toBe('reading')
    ask(table, [0, nothing, 1], [1, nothing, 1])
    readyAll(table)
    pass(table, 10)
    expect(phase(table)).toBe('reading')

    ask(table, [0, nothing, 1], [1, nothing, 1])
    readyAll(table, 1)
    pass(table, 10)
    expect(phase(table)).toBe('loading')
    pass(table, 2.75)
    expect(phase(table)).toBe('loading')
    pass(table, 0.25)
    expect(phase(table)).toBe('reading')
  })

  it.each([
    { claimed: 2, received: 8, counted: 5, points: 143 },
    { claimed: 10, received: 6, counted: 6, points: 141 },
  ])('[TIME-04] $claimed s claimed at $received s count as $counted s', (row) => {
    const table = started({ nicks: duo })
    until(table, 'question')
    pass(table, row.received)
    give(table, 0, good, row.claimed)
    until(table, 'reveal')
    expect(lastAnswer(table, 0)!.seconds).toBe(row.counted)
    expect(score(table, 0)).toBe(row.points)
  })

  it('believes the phone within the grace period', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    pass(table, 6)
    give(table, 0, good, 3.5)
    until(table, 'reveal')
    expect(lastAnswer(table, 0)!.seconds).toBe(3.5)
  })

  it.each([
    { claimed: 24, received: 27.9, counted: 24.9, points: 100 },
    { claimed: 24, received: 28.1, counted: undefined, points: 0 },
    { claimed: 25.4, received: 26, counted: undefined, points: 0 },
  ])('[TIME-05] $claimed s claimed at $received s, after the limit', (row) => {
    const table = started({ nicks: duo })
    until(table, 'question')
    setScore(table, 0, 40)
    const { id } = table.state.current!
    const answer = good(table)
    pass(table, row.received)
    table.game.answer(table.ids[0]!, id, answer, row.claimed)
    until(table, 'reveal')
    if (row.counted) expect(lastAnswer(table, 0)!.seconds).toBeCloseTo(row.counted)
    else expect(lastAnswer(table, 0)).toBeUndefined()
    expect(score(table, 0)).toBe(40 + row.points)
  })

  it('[TIME-06] an answer 1.1 s before the unlock is refused, and another one can be given', () => {
    const table = started({ nicks: duo })
    until(table, 'reading')
    pass(table, 1.9)
    give(table, 0, bad, 0)
    expect(view(table, 0).answer).toBeNull()
    ask(table, [0, good, 13.5])
    expect(lastAnswer(table, 0)!.seconds).toBe(13.5)
    expect(score(table, 0)).toBe(125)
  })

  // A clock that runs ahead: the phone counts from its own unlock.
  it.each([0, 0.4])('[TIME-06] %d s claimed 0.9 s before the unlock count as 0 s', (claimed) => {
    const table = started({ nicks: duo })
    until(table, 'reading')
    pass(table, 2.1)
    give(table, 0, good, claimed)
    expect(phase(table)).toBe('reading')
    expect(view(table, 0).answer).toMatchObject({ mode: 'four' })
    until(table, 'question')
    give(table, 0, bad, 0)
    until(table, 'reveal')
    expect(lastAnswer(table, 0)).toMatchObject({ verdict: 'right', seconds: 0 })
    expect(score(table, 0)).toBe(150)
  })
})

describe('answers', () => {
  it('counts an answer once', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    give(table, 0, nothing, 0)
    give(table, 0, good, 0)
    give(table, 1, good, 0)
    expect(everyone(table, score)).toEqual([0, 150])
  })

  it('refuses an answer the question does not offer', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    const { choices, two: offered } = table.state.current!.deal!
    const other = choices.findIndex((_, i) => !offered.includes(i))
    give(table, 0, two(choices[other]!), 0)
    give(table, 0, bool(true), 0)
    give(table, 0, () => ({ mode: 'four', choice: 9 }), 0)
    expect(table.state.current!.answers).toEqual({})
  })

  // The phone keeps the choice of risk to itself until the answer: only the time is seen here.
  it('[RISK-03] deciding is part of the time, and the risk taken is final', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    pass(table, 13.5)
    give(table, 0, good, 13.5)
    give(table, 0, two('Danube'), 13.5)
    expect(view(table, 0).answer).toMatchObject({ mode: 'four' })
    until(table, 'reveal')
    expect(lastAnswer(table, 0)).toMatchObject({ answer: { mode: 'four' }, seconds: 13.5 })
    expect(score(table, 0)).toBe(125)
  })

  it('[RISK-04] a question can do without a typed answer', () => {
    const library = withQuestions(testLibrary(), (all) =>
      all.map((entry) => (entry.type === 'choice' ? { ...entry, typed: false } : entry)),
    )
    const table = started({ nicks: duo, library })
    until(table, 'question')
    const { question } = view(table, 0)
    expect(question).toMatchObject({ typed: false })
    expect(question!.choices).toHaveLength(4)
    expect(question!.two).toHaveLength(2)
    give(table, 0, typed('Danube'), 0)
    expect(view(table, 0).answer).toBeNull()
    give(table, 0, two('Danube'), 0)
    give(table, 1, good, 0)
    expect(everyone(table, score)).toEqual([75, 150])
  })
})

describe('what the screens receive', () => {
  it('never holds the answer before the reveal', () => {
    for (const kind of ['risk', 'truefalse', 'hints'] as const) {
      const table = started({ nicks: duo, settings: { kinds: [kind] } })
      while (phase(table) !== 'reveal') {
        const host = table.game.hostView()
        const player = view(table, 0)
        for (const screen of [player, host]) expect(screen.solution).toBeNull()
        if (kind === 'hints') expect(JSON.stringify([player, host])).not.toContain('Napol')
        // The main screen would give the free answer away.
        if (kind === 'risk') expect(JSON.stringify(host)).not.toContain('Danube')
        pass(table, 1)
      }
      for (const [question] of table.events.prepare.mock.calls) {
        expect(question).not.toHaveProperty('answer')
        expect(question).not.toHaveProperty('wrong')
        expect(question).not.toHaveProperty('accept')
      }
      expect(table.game.hostView().solution).not.toBeNull()
      table.game.dispose()
    }
  })

  it('spreads the answers at the reveal', () => {
    const table = started({ nicks: trio })
    ask(table, [0, good, 1], [1, typed('danube'), 1], [2, nothing, 1])
    const { spread } = table.game.hostView()
    expect(spread!.choices.find(({ right }) => right)).toEqual({
      label: 'Danube',
      count: 1,
      right: true,
    })
    expect(spread!.typed).toEqual([{ text: 'danube', count: 1, right: true }])
    expect(spread!.silent).toBe(1)
  })

  it('[SCREEN-03] the reveal lists the five most frequent typed answers', () => {
    const texts = ['Tage', 'Danube', 'Volga', 'Seine', 'danube', 'Volga', 'Loire', 'Volga', 'Tibre']
    expect(new Set(texts).size).toBe(7)
    const table = started({ nicks: texts.map((_, i) => `P${i}`) })
    ask(table, ...texts.map((text, i) => [i, typed(text), 1] as Parameters<typeof ask>[1]))
    const listed = table.game.hostView().spread!.typed
    expect(listed.map(({ count }) => count)).toEqual([3, 2, 1, 1, 1])
    expect(listed[0]).toEqual({ text: 'Volga', count: 3, right: false })
    expect(listed[1]).toMatchObject({ text: expect.stringMatching(/^danube$/i), right: true })
  })
})

describe('phases', () => {
  it.each([
    ['[FLOW-03] a game goes to its podium by itself', undefined, 60, 120],
    ['[FLOW-20] with the breaks set by the admin', { reveal: 5, ranking: 300 }, 5, 300],
    ['[FLOW-20] with one of them set', { ranking: 30 }, 60, 30],
  ])('%s', (_, breaks, revealed, ranked) => {
    const kinds: Kind[] = ['risk', 'truefalse', 'hints']
    const table = lobby({ nicks: duo, settings: { rounds: 3, kinds, breaks } })
    // What the phones do alone: say they are ready, and report at the limit.
    table.events.prepare.mockImplementation(() => setTimeout(() => readyAll(table)))
    const steps: { phase: string; at: number; themes: number }[] = []
    table.events.changed.mockImplementation(() => {
      if (steps.at(-1)?.phase === phase(table)) return
      const themes = table.state.themeChoice?.options.length ?? 0
      steps.push({ phase: phase(table), at: Date.now(), themes })
    })
    table.game.admin({ do: 'start' })
    for (let i = 0; i < 16_000 && phase(table) !== 'podium'; i++) {
      pass(table, 0.25)
      if (phase(table) === 'holding') table.ids.forEach((_, j) => give(table, j, nothing, 25))
    }
    const lasted = steps.flatMap(({ phase, at }, i) => {
      const seconds = ((steps[i + 1]?.at ?? Infinity) - at) / 1000
      return seconds > 0 ? [[phase, seconds]] : []
    })
    const content: Partial<Record<Kind, [number, number]>> = {
      risk: [8, 25],
      truefalse: [10, 10],
      hints: [4, 35],
    }
    const expected = table.state.plan.flatMap((kind, i) => {
      const [questions, limit] = content[kind]!
      const question = [['reading', 3], ['question', limit], ['reveal', revealed]]
      const ranking = i < 2 ? [['ranking', ranked]] : []
      return [['intro', 8], ...Array.from({ length: questions }, () => question).flat(), ...ranking]
    })
    expect(lasted).toEqual([...expected, ['podium', Infinity]])
    const offers = steps.filter(({ phase }) => phase === 'ranking').map(({ themes }) => themes)
    expect(offers).toHaveLength(2)
    expect(Math.min(...offers)).toBeGreaterThan(0)
    expect(table.game.hostView()).toMatchObject({ themeChoice: null, nextKind: null })
    pass(table, 3600)
    expect(phase(table)).toBe('podium')
  })

  it('[FLOW-04] a question ends when every connected player has answered or passed', () => {
    const table = lobby({ nicks: trio })
    table.away.add(2)
    table.game.admin({ do: 'start' })
    until(table, 'question')
    pass(table, 4)
    give(table, 0, good, 4)
    expect(phase(table)).toBe('question')
    give(table, 1, nothing, 4)
    expect(phase(table)).toBe('reveal')
    expect(score(table, 1)).toBe(0)

    until(table, 'question')
    pass(table, 4)
    give(table, 0, good, 4)
    pass(table, 20.75)
    expect(phase(table)).toBe('question')
    pass(table, 3.25)
    expect(phase(table)).toBe('reveal')
  })

  it.each([false, true])('[FLOW-05] a phone is lost during a question, back: %s', (back) => {
    const table = started({ nicks: trio })
    until(table, 'question')
    pass(table, 10)
    table.game.seen(table.ids[2]!)
    table.away.add(2)
    pass(table, 2)
    give(table, 0, good, 12)
    give(table, 1, good, 12)
    pass(table, 2.75)
    expect(phase(table)).toBe('question')
    // The presence of the phones is looked at every half second.
    pass(table, 0.75)
    expect(phase(table)).toBe('holding')
    pass(table, 1.5)
    expect(phase(table)).toBe('holding')
    if (back) {
      give(table, 2, good, 9)
      expect(phase(table)).toBe('reveal')
      expect(lastAnswer(table, 2)!.seconds).toBe(14)
      expect(score(table, 2)).toBe(124)
      return
    }
    pass(table, 0.5)
    expect(phase(table)).toBe('holding')
    pass(table, 1)
    expect(phase(table)).toBe('reveal')
    expect(score(table, 2)).toBe(0)

    // Gone for good: nobody is held back at the next question.
    until(table, 'question')
    give(table, 0, good, 0)
    give(table, 1, good, 0)
    expect(phase(table)).toBe('reveal')
  })
})

describe('rounds', () => {
  /** Plays a whole game: the kind, theme and questions really asked in each of its rounds. */
  function rounds(options: Parameters<typeof lobby>[0]) {
    const table = lobby(options)
    const list: { kind: Kind; theme: string | null; keys: string[] }[] = []
    browse(table, ({ state }) => {
      const { kind, theme } = state.round!
      if (state.phase === 'intro') list.push({ kind: kind as Kind, theme, keys: [] })
      if (state.phase === 'reveal') list.at(-1)!.keys.push(state.history.at(-1)!.key)
    })
    table.game.dispose()
    return list
  }
  const sameAsBefore = <T>(list: T[]) => list.filter((entry, i) => i > 0 && entry === list[i - 1])

  it('[FLOW-07] the kinds and the themes change at each round', () => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const settings = {
      rounds: 8,
      themes: library.themes.map(({ id }) => id),
      packs: library.packs.map(({ name }) => name),
    }
    for (let i = 0; i < 30; i++) {
      const kinds: Kind[] = ['risk', 'truefalse', 'hints']
      const list = rounds({ library, settings: { ...settings, kinds } })
      const order = list.map(({ kind }) => kind)
      expect(order).toHaveLength(8)
      expect(new Set(order).size).toBe(3)
      expect(sameAsBefore(order)).toEqual([])
      expect([3, 4]).toContain(order.filter((kind) => kind === 'risk').length)
      expect(sameAsBefore(list.map(({ theme }) => theme))).toEqual([])
    }
    for (const kind of ['risk', 'truefalse', 'hints'] as const) {
      const list = rounds({ library, settings: { ...settings, kinds: [kind] } })
      expect(list.map((round) => round.kind)).toEqual(Array(8).fill(kind))
      expect(sameAsBefore(list.map(({ theme }) => theme))).toEqual([])
    }
  })

  it('[FLOW-07] a single theme is repeated', () => {
    const kinds: Kind[] = ['risk', 'truefalse', 'hints']
    for (let i = 0; i < 10; i++) {
      const list = rounds({ library: large, settings: { rounds: 8, kinds, themes: ['one'] } })
      expect(list.map(({ theme }) => theme)).toEqual(Array(8).fill('one'))
      expect(sameAsBefore(list.map(({ kind }) => kind))).toEqual([])
      for (const { kind, keys } of list) expect(keys).toHaveLength(rules.kinds[kind].questions)
    }
  })

  it('[FLOW-08] a small pack gives shorter rounds, never the same question twice', () => {
    const library = testLibrary(12, ['one', 'two'])
    const options = { library, settings: { rounds: 4, themes: ['one', 'two'] } }
    const first = rounds(options)
    expect(first.map(({ keys }) => keys.length)).toEqual([8, 8, 4, 4])
    const asked = first.flatMap(({ keys }) => keys)
    expect(new Set(asked).size).toBe(24)
    const again = rounds(options).flatMap(({ keys }) => keys)
    expect(again.toSorted()).toEqual(asked.toSorted())
  })

  it('[FLOW-15] another kind takes the place of an empty one, then the podium comes early', () => {
    // One round of true or false, three of "choose your risk", and hints that are switched off.
    const library = withQuestions(testLibrary(24, ['one']), (all) => {
      const statements = all.filter(({ type }) => type === 'truefalse').slice(0, 4)
      return all.filter((entry) => entry.type !== 'truefalse' || statements.includes(entry))
    })
    for (let i = 0; i < 10; i++) {
      const table = lobby({
        library,
        settings: { rounds: 6, kinds: ['risk', 'truefalse'], themes: ['one'] },
      })
      const played: Kind[] = []
      const announced: Kind[] = []
      browse(table, ({ state, game }) => {
        if (state.phase === 'intro') played.push(state.round!.kind as Kind)
        if (state.phase === 'ranking') announced.push(game.hostView().nextKind!)
      })
      const { plan, history } = table.state
      table.game.dispose()
      const second = plan.indexOf('truefalse', plan.indexOf('truefalse') + 1)
      expect(plan).toHaveLength(6)
      expect(played).toHaveLength(4)
      expect(played.slice(0, second)).toEqual(plan.slice(0, second))
      expect(played.slice(second)).toEqual(Array(4 - second).fill('risk'))
      expect(announced).toEqual(played.slice(1))
      expect(history).toHaveLength(4 + 24)
      expect(new Set(history.map(({ key }) => key)).size).toBe(4 + 24)
    }
  })

  it('ends the game when there is no question left', () => {
    const list = rounds({ settings: { kinds: ['truefalse'], themes: ['small'], rounds: 3 } })
    expect(list.map(({ keys }) => keys)).toEqual([['t/small']])
  })

  it.each([
    { kind: 'risk', questions: 8, limit: 25, sorted: true },
    { kind: 'truefalse', questions: 10, limit: 10, sorted: false },
    { kind: 'hints', questions: 4, limit: 35, sorted: false },
  ] as const)('[FLOW-09] a round of $kind', ({ kind, questions, limit, sorted }) => {
    let rising = 0
    for (let i = 0; i < 30; i++) {
      const table = lobby({ settings: { kinds: [kind], rounds: 1 }, library: large })
      const levels: number[] = []
      browse(table, ({ state, game }) => {
        if (state.phase !== 'question') return
        expect(game.hostView().question!.limit).toBe(limit)
        expect(state.endsAt! - Date.now()).toBe(limit * 1000)
        levels.push(questionOf(large, state.current!.key).difficulty)
      })
      table.game.dispose()
      expect(levels).toHaveLength(questions)
      if (levels.every((level, j) => j === 0 || level >= levels[j - 1]!)) rising++
    }
    if (sorted) expect(rising).toBe(30)
    else expect(rising).toBeLessThan(30)
  })

  it('doubles the last round, gains and losses', () => {
    const table = started({ nicks: duo, settings: { kinds: ['truefalse'], lastDouble: true } })
    toRound(table, 1)
    setScore(table, 1, 100)
    ask(table, [0, bool(true), 0], [1, bool(false), 0])
    expect(everyone(table, score)).toEqual([150, 50])
  })

  it('[SCORE-07] the average time of right answers separates equal scores', () => {
    const table = started({ nicks: duo })
    // Ana: 6 s on average. Bob: 4 s, with a longer total.
    ask(table, [0, good, 6], [1, good, 2])
    ask(table, [0, bad, 0], [1, good, 4])
    ask(table, [0, bad, 0], [1, good, 6])
    ask(table, [0, nothing, 0], [1, bad, 20])
    setScore(table, 0, 200)
    setScore(table, 1, 200)
    const { standings } = table.game.hostView()
    expect(standings.map(({ name, score }) => [name, score])).toEqual([['Bob', 200], ['Ana', 200]])
    expect(everyone(table, view).map(({ me }) => me.rank)).toEqual([2, 1])
  })

  it('[SCORE-07] in a team, the quickest of the best answers counts, whatever the order', () => {
    const table = started({ nicks: trio, teams: { Reds: [0, 1] } })
    until(table, 'question')
    pass(table, 2)
    give(table, 0, good, 1.9)
    give(table, 1, good, 0.5)
    give(table, 2, good, 1)
    expect(table.state.phase).toBe('reveal')
    expect(everyone(table, score)).toEqual([150, 150, 150])
    expect(everyone(table, view).map(({ me }) => me.rank)).toEqual([1, 1, 2])
  })
})

describe('the theme of the next round', () => {
  const chooserOf = (table: Table) => table.state.themeChoice!.chooser
  const toRanking = (table: Table) => {
    while (phase(table) !== 'ranking') table.game.admin({ do: 'next' })
  }

  it('[FLOW-10] is chosen by the last of the players present at the start', () => {
    const table = started({ nicks: duo, library: large })
    const late = table.game.join('Late') as { id: string }
    table.ids.push(late.id)
    setScore(table, 0, 50)
    setScore(table, 1, 20)
    toRanking(table)
    expect(view(table, 2).me.rank).toBe(3)
    expect(chooserOf(table)).toBe(table.ids[1])
    const [option] = table.state.themeChoice!.options
    for (const i of [0, 2]) table.game.chooseTheme(table.ids[i]!, option!)
    expect(table.state.themeChoice!.chosen).toBeNull()
    table.game.chooseTheme(table.ids[1]!, 'unknown')
    expect(table.state.themeChoice!.chosen).toBeNull()
    table.game.chooseTheme(table.ids[1]!, option!)
    expect(table.state.themeChoice!.chosen).toBe(option)
  })

  /** Reds have 50 points, Blues 100, and Eve plays alone. */
  const teams = (eve = 150) => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve'],
      teams: { Reds: [0, 1], Blues: [2, 3] },
      library: large,
      settings: { rounds: 4 },
    })
    setScore(table, 0, 50)
    setScore(table, 2, 100)
    setScore(table, 4, eve)
    toRanking(table)
    return table
  }

  it('[FLOW-10] is chosen by a lone player behind the last team', () => {
    const table = teams(0)
    expect(view(table, 4).me).toMatchObject({ rank: 3, score: 0 })
    expect(chooserOf(table)).toBe(table.ids[4])
    const [option] = table.state.themeChoice!.options
    table.game.chooseTheme(table.ids[0]!, option!)
    expect(table.state.themeChoice!.chosen).toBeNull()
    table.game.chooseTheme(table.ids[4]!, option!)
    expect(table.state.themeChoice!.chosen).toBe(option)
  })

  /** The ranking of the next round, once these phones have been gone for a while. */
  const without = (table: Table, ...gone: number[]) => {
    for (const i of gone) table.away.add(i)
    table.game.admin({ do: 'next' })
    pass(table, 6)
    toRanking(table)
  }

  it('[FLOW-10] is chosen by the player just above a last one who is disconnected', () => {
    const table = started({ nicks: trio, library: large, settings: { rounds: 4 } })
    ;[20, 50, 10].forEach((points, i) => setScore(table, i, points))
    toRanking(table)
    expect(chooserOf(table)).toBe(table.ids[2])
    without(table, 2)
    expect(view(table, 2).me.rank).toBe(3)
    expect(chooserOf(table)).toBe(table.ids[0])
  })

  it('[FLOW-10] is chosen by the team just above a last one that is wholly disconnected', () => {
    const table = teams()
    without(table, 0)
    expect(chooserOf(table)).toBe(teamId(table, 'Reds'))
    without(table, 1)
    expect(view(table, 0).me.rank).toBe(3)
    expect(chooserOf(table)).toBe(teamId(table, 'Blues'))
  })

  it('[FLOW-12] is the first tap of the team, or is drawn after ten seconds', () => {
    const table = teams()
    const [first, second] = table.state.themeChoice!.options
    table.game.chooseTheme(table.ids[1]!, second!)
    table.game.chooseTheme(table.ids[0]!, first!)
    expect(table.state.themeChoice!.chosen).toBe(second)
    until(table, 'intro')
    expect(table.state.round!.theme).toBe(second)

    toRanking(table)
    const { options } = table.state.themeChoice!
    pass(table, 9.5)
    expect(table.state.themeChoice!.chosen).toBeNull()
    pass(table, 1)
    const { chosen } = table.state.themeChoice!
    expect(options).toContain(chosen)
    until(table, 'intro')
    expect(table.state.round!.theme).toBe(chosen)
  })

  it('[FLOW-13] is offered among those that can fill the next round', () => {
    // "three" has no hints, "small" has one question, "five" is switched off.
    const library = withQuestions(testLibrary(40, ['one', 'two', 'three', 'four', 'five']), (all) =>
      all.filter(({ theme, type }) => theme !== 'three' || type !== 'hints'),
    )
    const themes = ['one', 'two', 'three', 'four', 'small']
    const kinds: Kind[] = ['risk', 'truefalse', 'hints']
    const all = library.packs[0]!.questions['fr']!
    const seen = { risk: new Set<string>(), truefalse: new Set<string>(), hints: new Set<string>() }
    for (let i = 0; i < 20; i++) {
      const table = lobby({ library, settings: { rounds: 8, kinds, themes } })
      browse(table, ({ state, game }) => {
        if (state.phase !== 'ranking') return
        const kind = game.hostView().nextKind!
        const { options } = state.themeChoice!
        const asked = new Set(state.history.map(({ key }) => key))
        expect(options.length).toBeGreaterThan(0)
        expect(options.length).toBeLessThanOrEqual(3)
        expect(options).not.toContain(state.round!.theme)
        for (const theme of options) {
          expect(themes).toContain(theme)
          const left = all.filter(
            (question) =>
              question.theme === theme &&
              question.type === typeOf[kind] &&
              !asked.has(question.key),
          )
          expect(left.length).toBeGreaterThanOrEqual(rules.kinds[kind].questions)
          seen[kind as keyof typeof seen].add(theme)
        }
      })
      table.game.dispose()
    }
    expect([...seen.risk].toSorted()).toEqual(['four', 'one', 'three', 'two'])
    expect([...seen.hints].toSorted()).toEqual(['four', 'one', 'two'])
  })
})
