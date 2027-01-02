import { mkdtempSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { loadLibrary } from '../server/packs.ts'
import { shuffle } from '../server/random.ts'
import { Store } from '../server/store.ts'
import { endsOf } from '../shared/ends.ts'
import { readNumber } from '../shared/number.ts'
import { planKinds } from '../shared/plan.ts'
import { defaultRules as rules } from '../shared/rules.ts'
import { makeSudoku, readSudoku, solve, type Sudoku } from '../shared/sudoku.ts'
import { engineOf, kinds, offeredKinds, questionless, type Answer, type Kind } from '../shared/types.ts'
import {
  ask,
  browse,
  cells,
  everyone,
  gain,
  give,
  guess,
  inOrder,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  solved,
  started,
  toRound,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

/** Estimate, timeline and sudoku: docs/round-types.md. */

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

const players = (count: number) => Array.from({ length: count }, (_, i) => `P${i}`)
const right = ['Ant', 'Bee', 'Cat', 'Dog', 'Elk'] as const
const played = (kind: Kind, count: number, over: Parameters<typeof started>[0] = {}) =>
  started({ nicks: players(count), ...over, settings: { kinds: [kind], ...over.settings } })
const all = (at: number, picks: Choose[]) =>
  picks.map((pick, i): [number, Choose, number] => [i, pick, at])

describe('estimate', () => {
  it('[EST-01] the points fall with the gap, and nothing is ever lost', () => {
    const table = played('estimate', 9)
    table.ids.forEach((_, i) => setScore(table, i, 100))
    ask(table, ...all(25, [200, 210, 190, 210.1, 220, 240, 280, 280.1, 0].map(guess)))
    const points = [100, 100, 100, 75, 75, 50, 25, 0, 0]
    expect(everyone(table, gain)).toEqual(points)
    expect(everyone(table, score)).toEqual(points.map((n) => 100 + n))
    expect(everyone(table, view).map(({ result }) => result!.verdict)).toEqual([
      ...['right', 'right', 'right', 'partial', 'partial', 'partial', 'partial'],
      ...['wrong', 'wrong'],
    ])
  })

  it('[EST-02] the speed bonus follows the points earned', () => {
    const table = played('estimate', 4)
    ask(table, [0, guess(200), 2], [1, guess(200), 13.5], [2, guess(220), 13.5], [3, guess(220), 2])
    expect(everyone(table, gain)).toEqual([150, 125, 94, 113])
  })

  it('[EST-03] a question sets its own tolerance, in years for example', () => {
    const library = withQuestions(testLibrary(), (questions) =>
      questions.map((entry) =>
        entry.type === 'estimate' ? { ...entry, answer: 1789, tolerance: 2 } : entry,
      ),
    )
    const table = played('estimate', 6, { library })
    ask(table, ...all(25, [1791, 1792, 1793, 1797, 1805, 1806].map(guess)))
    expect(everyone(table, gain)).toEqual([100, 75, 75, 50, 25, 0])
  })

  it('a decimal gap equal to a step is within it', () => {
    const library = withQuestions(testLibrary(), (questions) =>
      questions.map((entry) =>
        entry.type === 'estimate' ? { ...entry, answer: 0.3, tolerance: 0.1 } : entry,
      ),
    )
    const table = played('estimate', 2, { library })
    ask(table, ...all(25, [guess(0.4), guess(0.2)]))
    expect(everyone(table, gain)).toEqual([100, 100])
  })

  it('[SCORE-07] only an answer worth all the points gives a time', () => {
    const table = played('estimate', 2)
    ask(table, [0, guess(200), 20], [1, guess(200), 21])
    ask(table, [0, guess(1000), 5], [1, guess(220), 1])
    for (const i of [0, 1]) setScore(table, i, 100)
    expect(everyone(table, view).map(({ me }) => me.rank)).toEqual([1, 2])
  })

  it('[EST-04] a team scores its best member, whatever the others say', () => {
    const table = played('estimate', 3, { teams: { Reds: [0, 1, 2] } })
    ask(table, ...all(25, [200, 220, 1000].map(guess)))
    expect(gain(table, 0)).toBe(100)
    ask(table, [0, guess(1000), 25], [1, nothing, 25], [2, nothing, 25])
    expect(gain(table, 0)).toBe(0)
    expect(score(table, 0)).toBe(100)
  })

  it.each([
    ['1 234,5', 1234.5],
    ['1 234', 1234],
    ['1,234', 1234],
    ['1.234', 1234],
    ['1,234.5', 1234.5],
    ['1.234.567,8', 1234567.8],
    ['12.5', 12.5],
    ['12,', 12],
    ['0,125', 0.125],
    ['1789', 1789],
    ['0', 0],
    ['abc', null],
    ['12 m', null],
    ['-5', null],
    ['1.2.3', null],
    ['1,23,456', null],
    ['9'.repeat(16), null],
    ['', null],
    ['  ', null],
  ])('[EST-05] "%s" is understood as %s', (text, value) => expect(readNumber(text)).toBe(value))

  it('[EST-07] the reveal gives the right value and the closest five', () => {
    const table = played('estimate', 7)
    until(table, 'question')
    for (const screen of [table.game.hostView(), view(table, 0)]) {
      expect(screen).toMatchObject({ solution: null, question: { unit: 'm', clue: 'More than a cat' } })
      expect(JSON.stringify(screen)).not.toContain('200')
    }
    const values = [500, 210, 190, 201, 300, 1, 180]
    const times = [1, 9, 3, 5, 5, 5, 5]
    ask(table, ...values.map((n, i): [number, Choose, number] => [i, guess(n), times[i]!]))
    const { solution, spread } = table.game.hostView()
    expect(solution).toEqual({ answer: 200 })
    expect(spread!.closest).toEqual([
      { nick: 'P3', value: 201 },
      { nick: 'P2', value: 190 },
      { nick: 'P1', value: 210 },
      { nick: 'P6', value: 180 },
      { nick: 'P4', value: 300 },
    ])
    expect(view(table, 0).solution).toEqual({ answer: 200 })
  })

  it('[EST-07] the quickest is the first to have answered, not the first received', () => {
    const table = played('estimate', 3)
    until(table, 'question')
    pass(table, 4)
    give(table, 0, guess(210), 4)
    pass(table, 1)
    give(table, 1, guess(190), 3)
    give(table, 2, nothing, 5)
    until(table, 'reveal')
    expect(table.game.hostView().spread!.closest.map(({ nick }) => nick)).toEqual(['P1', 'P0'])
  })
})

describe('timeline', () => {
  it('[LINE-01] 20 points for each item at its place, and nothing to lose', () => {
    const table = played('timeline', 4)
    table.ids.forEach((_, i) => setScore(table, i, 100))
    ask(
      table,
      ...all(45, [
        inOrder(...right),
        inOrder('Bee', 'Ant', 'Cat', 'Dog', 'Elk'),
        inOrder('Bee', 'Cat', 'Dog', 'Elk', 'Ant'),
        inOrder(...right.toReversed()),
      ]),
    )
    expect(everyone(table, gain)).toEqual([100, 60, 0, 20])
    expect(everyone(table, score)).toEqual([200, 160, 100, 120])
    const { solution, spread } = table.game.hostView()
    expect(solution!.items!.map(({ label }) => label)).toEqual(right)
    expect(spread!.placed).toEqual([1, 1, 3, 2, 2])
  })

  it('[LINE-02] the speed bonus follows the points earned', () => {
    const table = played('timeline', 3)
    const swapped = inOrder('Bee', 'Ant', 'Cat', 'Dog', 'Elk')
    ask(table, [0, inOrder(...right), 2], [1, inOrder(...right), 23.5], [2, swapped, 2])
    expect(everyone(table, gain)).toEqual([150, 125, 90])
  })

  it('[LINE-03] the first order is the same on all screens, and never the right one', () => {
    const library = testLibrary(40)
    const table = lobby({ nicks: players(2), library, settings: { kinds: ['timeline'], rounds: 25 } })
    const orders = new Set<string>()
    let seen = 0
    browse(table, () => {
      const { question } = table.game.hostView()
      if (phase(table) !== 'question') return
      seen++
      expect(question!.items!.toSorted()).toEqual(right)
      expect(question!.items).not.toEqual(right)
      for (const phone of everyone(table, view)) {
        expect(phone.question).toEqual(question)
        expect(JSON.stringify(phone)).not.toContain('kilos')
      }
      orders.add(question!.items!.join())
    })
    expect(seen).toBe(100)
    expect(orders.size).toBeGreaterThan(30)
  })

  it('[LINE-08] the two ends of the axis are read in the sentence', () => {
    const { packs } = loadLibrary([join(import.meta.dirname, '..', 'packs')]).library
    const sentences = packs.flatMap(({ questions }) =>
      Object.values(questions).flatMap((list) =>
        list.flatMap((question) => (question.type === 'order' ? [question.direction] : [])),
      ),
    )
    const ends = [...new Set(sentences)].map((text) => [text, endsOf(text)] as const)
    for (const [text, two] of ends) {
      expect(new Set(two), text).toHaveLength(2)
      // Cut at the right place.
      for (const end of two!) {
        expect(end, text).not.toMatch(/ (au|à la|to the) /)
        expect(end.endsWith(' plus'), text).toBe(false)
      }
    }
    expect(Object.fromEntries(ends)).toMatchObject({
      'Du plus ancien au plus récent': ['Le plus ancien', 'Le plus récent'],
      'Du plus court au plus long': ['Le plus court', 'Le plus long'],
      'De la plus courte à la plus longue': ['La plus courte', 'La plus longue'],
      'Du plus bas au plus haut': ['Le plus bas', 'Le plus haut'],
      'Du plus petit au plus grand': ['Le plus petit', 'Le plus grand'],
      'De la plus petite à la plus grande': ['La plus petite', 'La plus grande'],
      'Du plus jeune au plus âgé': ['Le plus jeune', 'Le plus âgé'],
      'From the oldest to the newest': ['The oldest', 'The newest'],
      'From the shortest to the longest': ['The shortest', 'The longest'],
      'From the lowest to the highest': ['The lowest', 'The highest'],
    })
    expect(endsOf(' des plus petits  aux plus grands. ')).toEqual(['Les plus petits', 'Les plus grands'])
    expect(endsOf('De l’est à l\'ouest')).toEqual(['L’est', 'L’ouest'])
    for (const other of ['Par ordre croissant', 'Oldest first', 'De 1 à 10', '']) {
      expect(endsOf(other), other).toBeNull()
    }
  })

  it('[LINE-04] an order that is not one is refused', () => {
    const table = played('timeline', 1)
    until(table, 'question')
    const bad = [[0, 1, 2, 3, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4, 4], [0, 1, 2, 3, 5], []]
    for (const order of bad) {
      give(table, 0, () => ({ mode: 'order', order }), 1)
      expect(view(table, 0).answer).toBeNull()
    }
    ask(table, [0, inOrder(...right), 45])
    expect(gain(table, 0)).toBe(100)
  })

  it('[LINE-07] a team scores its best member', () => {
    const table = played('timeline', 3, { teams: { Reds: [0, 1, 2] } })
    const none = inOrder('Bee', 'Cat', 'Dog', 'Elk', 'Ant')
    ask(table, ...all(45, [none, inOrder('Bee', 'Ant', 'Cat', 'Dog', 'Elk'), inOrder(...right)]))
    expect(gain(table, 0)).toBe(100)
  })
})

describe('small sudoku', () => {
  /** Each row, column and block, as positions. */
  const zones = (size: number, width: number, height: number) => {
    const at = Array.from({ length: size * size }, (_, i) => i)
    const block = (i: number) =>
      Math.floor(i / size / height) * height + Math.floor((i % size) / width)
    const groups = [(i: number) => Math.floor(i / size), (i: number) => i % size, block]
    return groups.flatMap((of) => [...Map.groupBy(at, of).values()])
  }
  it.each([
    ['normal', 200, 4, 2, 10],
    ['hard', 50, 6, 3, 20],
  ] as const)('[SUDOKU-01] %s: %d grids of %d by %3$d', (level, count, size, width, empty) => {
    const digits = Array.from({ length: size }, (_, i) => i + 1)
    const seen = new Set<string>()
    for (let i = 0; i < count; i++) {
      const { givens, solution }: Sudoku = makeSudoku(level, shuffle)
      expect(solution).toHaveLength(size * size)
      expect(givens.filter((n) => n === 0)).toHaveLength(empty)
      expect(givens.every((n, at) => n === 0 || n === solution[at])).toBe(true)
      const all = zones(size, width, 2)
      expect(all).toHaveLength(3 * size)
      for (const zone of all) {
        expect(zone.map((at) => solution[at]!).toSorted((a, b) => a - b)).toEqual(digits)
      }
      expect(solve(givens, 2)).toEqual([solution])
      seen.add(solution.join(''))
    }
    expect(seen.size).toBeGreaterThan(count / 4)
  })

  it('finds every solution of a grid that has several', () => {
    // The number of 4 x 4 grids.
    expect(solve(Array(16).fill(0), 1000)).toHaveLength(288)
  })

  const wrong = (n: number) => (n % 4) + 1
  it('[SUDOKU-02] the points are shared between the cells; the bonus takes a right grid', () => {
    const table = played('sudoku', 5)
    table.ids.forEach((_, i) => setScore(table, i, 100))
    ask(
      table,
      ...all(2, [
        solved,
        cells((n, i) => (i === 0 ? wrong(n) : n)),
        cells((n, i) => (i < 3 ? n : 0)),
        cells(wrong),
        solved,
      ]),
    )
    expect(everyone(table, gain)).toEqual([150, 90, 30, 0, 150])
    expect(everyone(table, score)).toEqual([250, 190, 130, 100, 250])
    const { solution, spread, question } = table.game.hostView()
    expect(spread!.finished).toBe(2)
    expect(solve(question!.givens!)).toEqual([solution!.grid])
  })

  it('[SUDOKU-08] a wrong grid costs nothing to the team of a right one', () => {
    const table = played('sudoku', 2, { teams: { Reds: [0, 1] } })
    ask(table, [0, solved, 2], [1, cells(wrong), 2])
    expect(gain(table, 0)).toBe(150)
  })

  it('[SUDOKU-03] each cell of the large grid is worth 5', () => {
    const table = played('sudoku', 1, { settings: { difficulty: 'hard' } })
    ask(table, [0, cells((n, i) => (i < 7 ? n : 0)), 60])
    expect(gain(table, 0)).toBe(35)
  })

  it('[SUDOKU-04] a grid that does not match is refused', () => {
    const table = played('sudoku', 1)
    until(table, 'question')
    const { givens } = view(table, 0).question!
    const given = givens!.findIndex((n) => n > 0)
    const empty = givens!.indexOf(0)
    const full = (solved(table) as Extract<Answer, { mode: 'grid' }>).cells
    const bad = [
      full.with(given, wrong(full[given]!)),
      full.with(given, 0),
      full.with(empty, 5),
      full.slice(1),
      [...full, 1],
      givens!,
      [],
    ]
    for (const grid of bad) {
      give(table, 0, () => ({ mode: 'grid', cells: grid }), 1)
      expect(view(table, 0).answer).toBeNull()
    }
    ask(table, [0, solved, 60])
    expect(gain(table, 0)).toBe(100)
  })

  it('[SUDOKU-06] no theme before it, but the last team has its actions again', () => {
    for (let game = 0; game < 10; game++) {
      const table = lobby({
        nicks: players(4),
        teams: { Reds: [0, 1], Blues: [2, 3] },
        settings: { kinds: ['risk', 'sudoku', 'estimate'], rounds: 7, actions: true },
        library: testLibrary(80),
      })
      const themes: (string | null)[] = []
      let before = 0
      browse(table, ({ state }) => {
        const host = table.game.hostView()
        if (state.phase === 'intro') {
          const { kind, theme } = host.round!
          themes.push(theme)
          expect(theme === null).toBe(kind === 'sudoku')
        }
        if (state.phase === 'question') expect(host.question!.theme).toBe(host.round!.theme)
        if (state.phase !== 'ranking') return
        if (host.nextKind === 'sudoku') {
          before++
          expect(host.themeChoice).toBeNull()
        } else expect(host.themeChoice!.options.length).toBeGreaterThan(0)
        const free = everyone(table, view).filter(({ freeAction }) => freeAction)
        expect(free).toHaveLength(2)
      })
      expect(themes).toHaveLength(7)
      expect(before + Number(themes[0] === null)).toBe(themes.filter((it) => it === null).length)
      const asked = themes.filter((theme) => theme !== null)
      expect(asked.filter((theme, i) => theme === asked[i - 1])).toEqual([])
      table.game.dispose()
    }
  })

  it('[SUDOKU-07] a restart finds the same grids again', () => {
    const reopen = (table: Table): Table => {
      table.game.dispose()
      const state = JSON.parse(JSON.stringify(table.state)) as GameState
      const game = new Game(state, testLibrary(), rules, table.events)
      game.restore()
      return { ...table, state, game }
    }
    let table = played('sudoku', 1)
    ask(table, [0, solved, 5])
    const { solution, question } = table.game.hostView()
    const { keys } = table.state.round!
    table = reopen(table)
    expect(table.game.hostView()).toMatchObject({ phase: 'reveal', solution, question })
    table.game.admin({ do: 'resume' })
    until(table, 'question')
    expect(table.state.current!.key).toBe(keys[1])
    table = reopen(table)
    // The running question is cancelled, as in any other round.
    expect(table.state.round!.keys).toEqual(keys)
    expect(new Set(keys).size).toBe(3)
    table.game.admin({ do: 'resume' })
    ask(table, [0, solved, 60])
    expect(table.state.history.at(-1)!.key).toBe(keys[2])
    expect(gain(table, 0)).toBe(100)
  })
})

describe('a game with every kind', () => {
  it('[FLOW-16] each kind comes, and the same engine never twice in a row', { timeout: 30_000 }, () => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const over = {
      themes: library.themes.map(({ id }) => id),
      packs: library.packs.map(({ name }) => name),
    }
    const offered = offeredKinds.filter((kind) => kind !== 'ladder')
    const cases = [
      ...[16, 18, 28].map((rounds) => ({ rounds, all: offered })),
      // The settings of an older game.
      ...[17, 19, 29].map((rounds) => ({ rounds, all: kinds.filter((kind) => kind !== 'ladder') })),
    ]
    for (const { rounds, all } of cases) {
      for (let i = 0; i < 60; i++) {
        const table = started({ library, settings: { ...over, kinds: all, rounds } })
        const { plan } = table.state
        table.game.dispose()
        expect(plan).toHaveLength(rounds)
        expect(new Set(plan).size).toBe(all.length)
        const engines = plan.map((kind) => engineOf[kind])
        expect(engines.filter((engine, n) => engine === engines[n - 1])).toEqual([])
        const times = (kind: Kind) => plan.filter((it) => it === kind).length
        for (const kind of all) expect(times(kind)).toBeGreaterThanOrEqual(times('sudoku'))
        for (const kind of all) {
          if (!questionless(kind)) expect(times(kind)).toBeGreaterThanOrEqual(times('letters'))
        }
      }
    }
  })

  it.each([3, 8, 10])('[FLOW-19] sixteen kinds for %d rounds: any of them can be left out', (rounds) => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const all = offeredKinds.filter((kind) => kind !== 'ladder')
    const over = { themes: library.themes.map(({ id }) => id), packs: library.packs.map(({ name }) => name) }
    const table = lobby({ library, settings: { ...over, kinds: all, rounds } })
    const stock = all.map((kind) => ({ kind, themes: table.game['stockOf'](kind) }))
    table.game.dispose()
    // The flags come in 11 % of the games of three rounds: with fewer games, chance alone goes under 10 %.
    const games = 20_000
    const times = new Map<Kind, number>(all.map((kind) => [kind, 0]))
    for (let i = 0; i < games; i++) {
      const plan = planKinds(rounds, stock)
      expect(new Set(plan).size).toBe(rounds)
      expect(plan.filter((kind, n) => n > 0 && engineOf[kind] === engineOf[plan[n - 1]!])).toEqual([])
      for (const kind of plan) times.set(kind, times.get(kind)! + 1)
    }
    const least = Math.min(...all.flatMap((kind) => (questionless(kind) ? [] : times.get(kind)!)))
    if (rounds === 10) expect(least).toBeGreaterThan(games / 2)
    for (const kind of all) {
      expect(times.get(kind), kind).toBeGreaterThan(games / 10)
      expect(times.get(kind), kind).toBeLessThan(games * 0.95)
      if (questionless(kind)) {
        expect(times.get(kind), kind).toBeLessThan(least)
        expect(times.get(kind), kind).toBeGreaterThan(least / 2)
      }
    }
  }, 30_000)

  it.each([4, 5])('[FLOW-16] with %d kinds of unequal stocks', (count) => {
    const some = kinds.slice(0, count)
    for (let i = 0; i < 300; i++) {
      const stock = some.map((kind, n) => ({ kind, themes: 1 + ((i * (n + 3)) % 14) }))
      const plan = planKinds(count, stock)
      expect(new Set(plan)).toEqual(new Set(some))
      expect(plan.filter((kind, n) => n > 0 && engineOf[kind] === engineOf[plan[n - 1]!])).toEqual([])
    }
  })

  it('[SETUP-07] a sudoku does not make up for the questions that are missing', () => {
    const none = { kind: 'risk', themes: 0 } as const
    const sudoku = { kind: 'sudoku', themes: 1 } as const
    expect(planKinds(4, [none, sudoku])).toEqual([])
    expect(planKinds(4, [sudoku])).toEqual(Array(4).fill('sudoku'))
    const table = lobby({ settings: { kinds: ['risk', 'sudoku'], themes: [] } })
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('lobby')
  })

  it.each([
    // Three rounds of "choose your risk", then two: only a sudoku is left in place of the third.
    [24, 3],
    [16, 2],
  ])('a sudoku comes last when a kind has run out of questions: %d choices', (count, risks) => {
    const library = withQuestions(testLibrary(count, ['one']), (questions) =>
      questions.filter(({ type }) => type !== 'truefalse').concat({
        ...{ key: 't/b', type: 'truefalse', theme: 'one', difficulty: 1, text: 'b?', answer: true },
      }),
    )
    for (let i = 0; i < 10; i++) {
      const over = { kinds: ['sudoku', 'truefalse', 'risk'] as Kind[], themes: ['one'], rounds: 6 }
      const table = lobby({ library, settings: over })
      const seen: Kind[] = []
      browse(table, ({ state }) => state.phase === 'intro' && seen.push(state.round!.kind as Kind))
      expect(seen).toHaveLength(6)
      expect(seen.filter((kind) => kind === 'risk')).toHaveLength(risks)
      expect(seen.filter((kind) => kind === 'truefalse')).toHaveLength(1)
      table.game.dispose()
    }
  })

  it.each([
    ['estimate', 5, 25],
    ['timeline', 4, 45],
    ['sudoku', 3, 60],
    ['film', 6, 30],
    ['videogame', 8, 30],
    ['year', 5, 25],
    ['witness', 5, 20],
  ] as const)('[FLOW-17] %s: %d questions of %d s', (kind, count, limit) => {
    const table = played(kind, 1)
    for (let n = 0; n < count; n++) {
      until(table, 'question')
      const { progress, question, openAt } = table.game.hostView()
      expect(progress).toEqual({ index: n, total: count })
      expect(question!.limit).toBe(limit)
      until(table, 'holding')
      expect(Date.now() - openAt!).toBe(limit * 1000)
      give(table, 0, nothing, limit)
      until(table, 'reveal')
    }
    until(table, 'ranking')
  })

  const flagTexts = {
    fr: expect.stringMatching(/drapeau/i),
    en: expect.stringMatching(/flag/i),
  }
  it('[SETUP-12] every question is in the language chosen', () => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const over = {
      kinds: [...kinds],
      themes: library.themes.map(({ id }) => id),
      packs: library.packs.map(({ name }) => name),
      rounds: 8,
    }
    const texts = (lang: string) =>
      new Set(library.packs.flatMap((pack) => pack.questions[lang] ?? []).map(({ text }) => text))
    for (const lang of ['fr', 'en'] as const) {
      const [own, other] = [texts(lang), texts(lang === 'fr' ? 'en' : 'fr')]
      const offered = kinds.filter((kind) => {
        const { game } = lobby({ library, settings: { ...over, lang, kinds: [kind] } })
        return game.hostView().startable
      })
      expect(offered.length).toBeGreaterThan(lang === 'fr' ? 16 : 5)
      const came = new Set<Kind>()
      for (let i = 0; i < 40 && (i < 3 || came.size < offered.length); i++) {
        const table = lobby({ library, settings: { ...over, lang } })
        browse(table, () => {
          came.add(table.state.round!.kind as Kind)
          const { question } = table.game.hostView()
          if (!question || question.kind === 'sudoku') return
          if (question.kind === 'letters') {
            expect(question.text).toMatch(lang === 'fr' ? /^La lettre [A-Z]$/ : /^The letter [A-Z]$/)
            return
          }
          if (question.kind === 'flags') {
            // Written by the server.
            return expect(question.text).toEqual(flagTexts[lang])
          }
          expect(own).toContain(question.text)
          if (other.has(question.text)) return
          expect(other).not.toContain(question.text)
        })
        table.game.dispose()
      }
      expect([...came].sort()).toEqual(offered.sort())
    }
  })
})

it('[PACK-14] a pack named "sudoku" is played like any other', () => {
  const library = withQuestions(testLibrary(), (questions) =>
    questions.map((question) => ({ ...question, key: question.key.replace(/^t/, 'sudoku') })),
  )
  const table = started({ library, settings: { kinds: ['truefalse'] } })
  until(table, 'question')
  const { question } = table.game.hostView()
  expect(question!.text).toMatch(/^(one|two|three) \d+\?$/)
  expect(question!.givens).toBeUndefined()
})

describe('the review file', () => {
  it('[CLAIM-14] only an answer worth all the points is a success; a sudoku is not counted', () => {
    const last = (table: Table) => table.events.asked.mock.lastCall
    const estimate = played('estimate', 3)
    ask(estimate, ...all(25, [200, 220, 1000].map(guess)))
    expect(last(estimate)).toEqual([expect.stringContaining('-e'), 3, 1])
    const timeline = played('timeline', 3)
    const picks = [right, ['Bee', 'Ant', 'Cat', 'Dog', 'Elk'], ['Bee', 'Cat', 'Dog', 'Elk', 'Ant']]
    ask(timeline, ...all(45, picks.map((labels) => inOrder(...labels))))
    expect(last(timeline)).toEqual([expect.stringContaining('-o'), 3, 1])
    const sudoku = played('sudoku', 1)
    ask(sudoku, [0, solved, 60])
    const { key } = sudoku.state.history.at(-1)!
    sudoku.game.admin({ do: 'flag' })
    expect(sudoku.events.flagged.mock.lastCall![0]).toBe(key)
    expect(readSudoku(key)!.solution).toEqual(sudoku.game.hostView().solution!.grid)
    sudoku.game.admin({ do: 'skip' })
    toRound(sudoku, 1)
    expect(sudoku.events.asked).not.toHaveBeenCalled()
  })

  it('[CLAIM-13] keeps the answers that the admin accepted in an older version', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'review-')), 'quiz.sqlite')
    const old = new DatabaseSync(path)
    old.exec(`CREATE TABLE accepted (question TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
      INSERT INTO accepted VALUES ('p/1', 'Istros', 5);
      CREATE TABLE flags (question TEXT NOT NULL, reason TEXT, at INTEGER NOT NULL) STRICT;
      INSERT INTO flags VALUES ('p/1', 'hard', 6)`)
    old.close()
    for (const count of [2, 3]) {
      const store = new Store(path)
      store.flag('p/2', undefined, undefined, 'Volga')
      const { claims, flags } = store.review()
      expect(claims).toEqual([{ question: 'p/1', text: 'Istros', at: 5 }])
      expect(flags).toHaveLength(count)
      expect(flags[0]).toEqual({ question: 'p/1', reason: 'hard', answer: null, at: 6 })
      expect(flags.at(-1)).toMatchObject({ question: 'p/2', reason: null, answer: 'Volga' })
      store.close()
    }
  })
})
