import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { drawInterludes } from '../server/interlude.ts'
import { countGames, gamesFor, type Planned } from '../shared/interludes.ts'
import {
  cut,
  makePuzzle,
  miniGames,
  miniKey,
  rangeOf,
  readMini,
  stroopInks,
  totalOf,
  type Drawn,
  type Glyph,
  type MiniGame,
  type MiniItem,
} from '../shared/minigames.ts'
import { estimateSeconds } from '../shared/plan.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import {
  kinds as everyKind,
  offeredKinds,
  type Answer,
  type Kind,
  type Settings,
} from '../shared/types.ts'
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
  solved,
  started,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { settings, testLibrary } from './helpers.ts'
import { nextOf, rightAnswers } from './solvers.ts'

const drawn = miniGames.filter((game): game is Drawn => game !== 'sudoku')
const random = (n: number) => Math.floor(Math.random() * n)
const pick = <T>(list: readonly T[]) => list[random(list.length)]!

/** Every answer of the running mini-game, right. */
const rights = ({ state }: Table) => readMini(state.current!.key)!.right.flat()
const play =
  (change: (right: number[], table: Table) => number[]): Choose =>
  (table) => ({ mode: 'mini', play: change(rights(table), table) })
const perfect = play((right) => right)
/** The first ones only are right, the others wrong. */
const half = play((right, table) => {
  const ranges = readMini(table.state.current!.key)!.items.map(rangeOf)
  return right.map((value, i) => (i < right.length / 2 ? value : (value + 1) % ranges[i]!))
})

const quiz = { settings: { kinds: ['truefalse'], games: true } satisfies Partial<Settings> }
type Options = NonNullable<Parameters<typeof started>[0]>
const sized = (questions: number) => mergeRules({ kinds: { truefalse: { questions } } })

/** Rounds of one question, with these mini-games only instead of those that the game has drawn. */
function table(options: Options, ...games: Partial<Planned & { game: Drawn }>[]): Table {
  const made = started({
    rules: sized(1),
    ...options,
    settings: { ...quiz.settings, ...options.settings },
  })
  plant(made, ...games)
  return made
}
function plant({ state }: Table, ...games: Partial<Planned & { game: Drawn }>[]) {
  state.interludes = games.map(({ game = 'sums', round = 1 }, i) => {
    return { kind: 'mini', game, keys: [miniKey(game, 'normal', 100 + i)], round }
  })
}
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
const mini = (table: Table) => host(table).interlude?.game ?? null
/** Plays until a mini-game begins. */
function toMini(table: Table) {
  for (let i = 0; i < 400 && !mini(table); i++) next(table)
  expect(phase(table)).toBe('intro')
}
const place = (table: Table) => {
  const { round, progress } = host(table)
  return [round!.index, progress?.index ?? null, progress?.total ?? null]
}
function reopen(table: Table): Table {
  table.game.dispose()
  const state = JSON.parse(JSON.stringify(table.state)) as GameState
  const game = new Game(state, testLibrary(), table.game['rules'], table.events)
  game.restore()
  return { ...table, state, game }
}

describe('where they come', () => {
  it('[MINI-01] each type once at most, one before each round but the first', { timeout: 30_000 }, () => {
    const first = new Set<MiniGame>()
    for (let i = 0; i < 2000; i++) {
      const own = settings({ kinds: [...offeredKinds], games: true })
      const plan = Array.from({ length: 1 + random(20) }, () => pick(offeredKinds))
      const games = drawInterludes(defaultRules, own, plan)
      expect(new Set(games.map(({ game }) => game)).size).toBe(games.length)
      const able = [...plan.keys()].slice(1)
      expect(games.map(({ round }) => round)).toEqual(able.slice(0, miniGames.length))
      expect(countGames(plan.length, miniGames.length)).toBe(games.length)
      if (games[0]) first.add(games[0].game)
    }
    expect(first.size).toBe(miniGames.length)
  })

  it('[MINI-01] [MINI-20] off, or left out by the rules file', () => {
    const plan: Kind[] = Array.from({ length: 20 }, () => 'truefalse')
    for (const games of [false, undefined]) {
      expect(drawInterludes(defaultRules, settings({ games }), plan)).toEqual([])
    }
    const rules = mergeRules({ minigames: { limits: { odd: 0, sudoku: 0, simon: 7 } } })
    const names = drawInterludes(rules, settings({ games: true }), plan).map(({ game }) => game)
    expect(names.sort()).toEqual(miniGames.filter((game) => !['odd', 'sudoku'].includes(game)).sort())
    expect(() => mergeRules({ minigames: { limits: { odd: 0.5 } } })).toThrow()
  })

  it('[MINI-17] the sudoku is never both a round and a mini-game', () => {
    const with_ = (kinds: Kind[]) => gamesFor(defaultRules, { games: true, kinds })
    expect(with_(['truefalse'])).toContain('sudoku')
    expect(with_(['truefalse', 'sudoku'])).toEqual(drawn)
  })
})

const text = ({ shape, turn }: Glyph) => `${shape} ${turn}`
/** What is drawn on each choice or cell of an item, without its colour. */
function faces(item: MiniItem): string[] {
  if (item.game === 'odd') return item.cells.map(text)
  if (item.game === 'difference') return item.after.map(text)
  if (!('choices' in item)) return []
  return item.choices.map((choice) =>
    typeof choice === 'number' ? String(choice) : Array.isArray(choice) ? choice.join(' ') : text(choice),
  )
}

describe('drawings', () => {
  // As the table of round-types.md: easy, normal, hard.
  const items: Record<Drawn, number> = {
    sequence: 5,
    odd: 5,
    stroop: 20,
    sums: 10,
    count: 5,
    positions: 3,
    simon: 4,
    rotation: 5,
    difference: 5,
  }
  const taps: Partial<Record<Drawn, number[]>> = { positions: [9, 12, 15], simon: [14, 18, 22] }
  const cells: Partial<Record<Drawn, number[]>> = { odd: [9, 16, 20], difference: [9, 12, 16] }

  for (const game of drawn) {
    it(`[MINI-02] [MINI-03] ${game}: exactly one right answer`, { timeout: 60_000 }, () => {
      const several = game === 'positions' || game === 'simon'
      for (const [level, difficulty] of (['easy', 'normal', 'hard'] as const).entries()) {
        for (let i = 0; i < 1000; i++) {
          const seed = random(2 ** 32)
          const key = miniKey(game, difficulty, seed)
          const puzzle = makePuzzle(game, difficulty, seed)
          expect(puzzle.items, key).toHaveLength(items[game])
          expect(totalOf(puzzle.items), key).toBe(taps[game]?.[level] ?? items[game])
          for (const [n, item] of puzzle.items.entries()) {
            const right = rightAnswers(item)
            expect(right, `${key}, item ${n}: ${JSON.stringify(item)}`).toEqual(puzzle.right[n])
            if (!several) expect(right, key).toHaveLength(1)
            // Not even among the numbers that are not offered.
            if (item.game === 'sequence' && typeof item.terms[0] === 'number') {
              expect(nextOf(item.terms as number[]), key).toHaveLength(1)
            }
            for (const value of right) expect(value < rangeOf(item) && value >= 0, key).toBe(true)
            if (cells[game]) expect(rangeOf(item), key).toBe(cells[game]![level])
            // The choices all differ, and by more than their colour.
            const seen = faces(item)
            if ('choices' in item) expect(new Set(seen).size, key).toBe(4)
            if (item.game === 'positions') expect(new Set(item.lit).size, key).toBe(item.lit.length)
          }
          if (i < 50) {
            expect(makePuzzle(game, difficulty, seed)).toEqual(puzzle)
            expect(readMini(key)).toEqual(puzzle)
          }
        }
      }
    })
  }

  it('[MINI-02] not always the same place, nor the same game', () => {
    for (const game of drawn) {
      const firsts = Array.from({ length: 300 }, (_, seed) => makePuzzle(game, 'normal', seed))
      expect(new Set(firsts.map((puzzle) => JSON.stringify(puzzle))).size, game).toBeGreaterThan(290)
      expect(new Set(firsts.map(({ right }) => right[0]![0])).size, game).toBeGreaterThanOrEqual(4)
    }
  })

  /** The colour as seen by somebody who sees no red, no green, or no blue (Viénot, Brettel, Mollon). */
  const sights = {
    all: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    'no red': [0.1124, 0.8876, 0, 0.1124, 0.8876, 0, 0.004, -0.004, 1],
    'no green': [0.2928, 0.7072, 0, 0.2928, 0.7072, 0, -0.0223, 0.0223, 1],
    'no blue': [1, 0.1446, -0.1446, 0, 0.8594, 0.1406, 0, 0.8594, 0.1406],
  }
  function lab(hex: string, m: number[]) {
    const linear = [1, 3, 5].map((at) => {
      const c = parseInt(hex.slice(at, at + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    const row = (weights: number[], from: number[]) => weights.reduce((sum, w, i) => sum + w * from[i]!, 0)
    const seen = [0, 3, 6].map((at) => Math.min(1, Math.max(0, row(m.slice(at, at + 3), linear))))
    const f = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116)
    const x = f(row([0.4124, 0.3576, 0.1805], seen) / 0.9505)
    const y = f(row([0.2126, 0.7152, 0.0722], seen))
    const z = f(row([0.0193, 0.1192, 0.9505], seen) / 1.089)
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
  }
  it('[MINI-03] the four colours stay apart, whatever is not seen', () => {
    for (const [sight, matrix] of Object.entries(sights)) {
      const colours = stroopInks.map((ink) => lab(ink, matrix))
      for (const [i, one] of colours.entries()) {
        for (const other of colours.slice(i + 1)) {
          const gap = Math.hypot(...one.map((value, axis) => value - other[axis]!))
          // About ten times the least difference that an eye notices.
          expect(gap, `${sight}, ${i}`).toBeGreaterThan(22)
        }
      }
    }
  })
})

describe('playing', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** The points of one mini-game, played like that. */
  function won(game: Drawn, choose: Choose, seconds = 2) {
    const own = table({}, { game })
    toMini(own)
    ask(own, [0, choose, seconds])
    return gain(own, 0)
  }

  it('[MINI-04] one part of the points for each right answer', () => {
    const zero = play((right) => right.map((value) => (value + 1) % 4))
    expect(won('sums', perfect)).toBe(150)
    expect(won('sums', half)).toBe(50)
    expect(won('sums', play((right) => right.slice(0, 5)))).toBe(50)
    expect(won('sums', zero)).toBe(0)
    expect(won('sums', perfect, 45)).toBe(100)
    expect(won('positions', (own) => {
      const { items, right } = readMini(own.state.current!.key)!
      return { mode: 'mini', play: cut(items, right.flat()).flatMap((part) => part.toReversed()) }
    })).toBe(150)
  })

  it('[MINI-20] the limit is that of the rules file', () => {
    const rules = mergeRules({ minigames: { limits: { simon: 7 } } }, sized(1))
    const own = table({ rules }, { game: 'simon' })
    toMini(own)
    until(own, 'question')
    expect(view(own, 0).question!.limit).toBe(7)
    pass(own, 6.5)
    expect(phase(own)).toBe('question')
    pass(own, 1)
    expect(phase(own)).not.toBe('question')
  })

  it('[MINI-05] nobody lowers the score of a team, nor their own', () => {
    const zero = play((right) => right.map((value) => (value + 1) % 4))
    const own = table({ nicks: ['Ana', 'Abe', 'Alf', 'Bob'], teams: { Reds: [0, 1, 2] } }, {})
    toMini(own)
    setScore(own, 0, 40)
    setScore(own, 3, 0)
    ask(own, [1, zero, 1], [0, perfect, 2], [2, nothing, 2], [3, zero, 2])
    expect(everyone(own, gain)).toEqual([150, 150, 150, 0])
    expect(everyone(own, score)).toEqual([190, 190, 190, 0])

    const alone = table({}, {})
    toMini(alone)
    setScore(alone, 0, 40)
    ask(alone, [0, zero, 1])
    expect(score(alone, 0)).toBe(40)
  })

  it('[MINI-06] an answer that makes no sense is refused', () => {
    const own = table({}, { game: 'positions' })
    toMini(own)
    until(own, 'question')
    const { items, right } = readMini(own.state.current!.key)!
    const all = right.flat()
    const [first] = right[0]!
    const refused: Answer[] = [
      { mode: 'mini', play: [] },
      { mode: 'mini', play: [...all, 0] },
      { mode: 'mini', play: [rangeOf(items[0]!)] },
      { mode: 'mini', play: [first!, first!] },
      { mode: 'bool', value: true },
    ]
    for (const answer of refused) {
      give(own, 0, () => answer, 1)
      expect(view(own, 0).answer, JSON.stringify(answer)).toBeNull()
    }
    give(own, 0, perfect, 1)
    expect(view(own, 0).answer).toEqual({ mode: 'mini', play: all })
    // Not on another question.
    until(own, 'reveal')
    next(own)
    until(own, 'question')
    give(own, 0, () => ({ mode: 'mini', play: [0] }), 1)
    expect(view(own, 0).answer).toBeNull()
  })

  it('[MINI-18] the main screen says how much is done, not how much is right', () => {
    const own = table({ nicks: ['Ana', 'Bob'] }, {})
    toMini(own)
    until(own, 'question')
    give(own, 0, half, 1)
    expect(host(own).race).toMatchObject({ total: 10, sides: [{ name: 'Ana', done: 10, points: null }, { done: 0 }] })
    give(own, 1, nothing, 1)
    until(own, 'reveal')
    expect(host(own).race!.sides).toMatchObject([{ name: 'Ana', done: 5, points: 50 }, { done: 0, points: 0 }])
  })

  it('[MINI-07] between two rounds, never inside one', () => {
    const own = table(
      { rules: sized(3), settings: { rounds: 3, lastDouble: true } },
      { game: 'odd', round: 1 },
      { game: 'simon', round: 2 },
    )
    const steps: string[] = []
    const gains: number[] = []
    while (phase(own) !== 'podium') {
      const { interlude, round, progress, question } = host(own)
      if (phase(own) === 'intro' && interlude) {
        for (const phone of [view(own, 0), host(own)]) {
          expect(phone).toMatchObject({ interlude: { kind: 'mini' }, progress: null })
        }
        steps.push(`${interlude.game} after ${round!.index}`)
      }
      if (phase(own) === 'ranking') steps.push('ranking')
      if (phase(own) === 'question') {
        steps.push(interlude ? 'play' : `${round!.index}.${progress!.index} of ${progress!.total}`)
        expect(question!.kind).toBe(interlude ? 'mini' : 'truefalse')
        if (interlude) expect(question!.theme ?? null).toBeNull()
        expect(round!.double).toBe(!interlude && round!.index === 2)
        ask(own, [0, interlude ? perfect : bool(true), 1])
        gains.push(gain(own, 0))
      }
      next(own)
    }
    expect(steps).toEqual([
      '0.0 of 3', '0.1 of 3', '0.2 of 3', 'ranking', 'odd after 0', 'play',
      '1.0 of 3', '1.1 of 3', '1.2 of 3', 'ranking', 'simon after 1', 'play',
      '2.0 of 3', '2.1 of 3', '2.2 of 3',
    ])
    expect(gains).toEqual([75, 75, 75, 150, 75, 75, 75, 150, 150, 150, 150])
    expect(new Set(own.state.history.map(({ key }) => key)).size).toBe(11)
  })

  it('[MINI-31] the break before another game names it', () => {
    const own = table({ rules: sized(2), settings: { rounds: 3 } }, { game: 'odd', round: 1 })
    const told: string[][] = [[], []]
    while (phase(own) !== 'podium') {
      if (phase(own) === 'reveal' || phase(own) === 'ranking') {
        for (const [i, { nextInterlude, nextKind }] of [host(own), view(own, 0)].entries()) {
          told[i]!.push([phase(own), mini(own) ?? 'round', nextInterlude?.game, nextKind].join(' ').trim())
        }
      }
      next(own)
    }
    expect(told[0]).toEqual([
      'reveal round',
      'reveal round odd',
      'ranking round odd truefalse',
      'reveal odd  truefalse',
      'reveal round',
      'reveal round',
      'ranking round  truefalse',
      'reveal round',
      'reveal round',
    ])
    expect(told[1]).toEqual(told[0])
  })

  it('[FLOW-21] the break after a mini-game is the long one, after a restart too', () => {
    const own = table({ settings: { breaks: { reveal: 20, ranking: 90 } } }, { game: 'odd', round: 1 })
    const left = ({ state }: Table) => (state.endsAt! - Date.now()) / 1000
    until(own, 'reveal')
    expect(left(own)).toBe(20)
    until(own, 'ranking')
    expect(left(own)).toBe(90)
    until(own, 'reveal')
    expect(mini(own)).toBe('odd')
    expect(left(own)).toBe(90)
    pass(own, 60)
    // It begins anew.
    expect(left(reopen(own))).toBe(90)
  })

  it('[MINI-08] before a round, whose theme is chosen first', () => {
    const own = table({ nicks: ['Ana', 'Bob'] }, { game: 'count' })
    until(own, 'question')
    ask(own, [0, bool(true), 1])
    while (phase(own) !== 'ranking') next(own)
    for (const screen of [host(own), view(own, 0)]) {
      expect(screen).toMatchObject({ nextInterlude: { game: 'count' }, nextKind: 'truefalse', interlude: null })
    }
    const { themeChoice } = view(own, 1)
    const theme = themeChoice!.options[1]!
    own.game.chooseTheme(own.ids[1]!, theme)
    next(own)
    expect(mini(own)).toBe('count')
    expect(host(own).nextInterlude).toBeNull()
    ask(own, [1, perfect, 1])
    expect(gain(own, 1)).toBe(150)
    next(own)
    expect(host(own)).toMatchObject({ phase: 'intro', interlude: null, round: { index: 1, theme } })
    expect(place(own)).toEqual([1, 0, 1])
    // Counted with the round that it comes before.
    expect(own.state.history.at(-1)).toMatchObject({ kind: 'mini', round: 1 })
  })

  it('[MINI-09] says nothing of the level of the players', () => {
    const levels = (games: boolean) => {
      const own = table({ rules: sized(3), settings: { adaptive: true } }, ...(games ? [{}] : []))
      const seen: (number | null | undefined)[] = []
      while (phase(own) !== 'podium') {
        if (phase(own) === 'question') {
          const { interlude } = host(own)
          const before = own.state.level
          ask(own, [0, interlude ? perfect : bool(false), 1])
          if (interlude) {
            expect(own.state.level).toBe(before)
            expect(host(own).shift).toBeNull()
          } else seen.push(own.state.level)
        }
        next(own)
      }
      return seen
    }
    expect(levels(true)).toEqual(levels(false))
    expect(new Set(levels(true)).size).toBeGreaterThan(1)
  })

  it('[MINI-10] cancelled', () => {
    for (const when of ['reading', 'question', 'reveal'] as const) {
      const own = table({}, {})
      toMini(own)
      const before = score(own, 0)
      until(own, when === 'reading' ? 'reading' : 'question')
      if (when === 'reveal') {
        ask(own, [0, perfect, 1])
        expect(score(own, 0)).toBe(before + 150)
      }
      own.game.admin({ do: 'skip' })
      if (when === 'reveal') expect(score(own, 0)).toBe(before)
      expect(mini(own), when).toBeNull()
      until(own, 'question')
      expect(place(own), when).toEqual([1, 0, 1])
      while (phase(own) !== 'podium') {
        expect(mini(own)).toBeNull()
        next(own)
      }
    }
  })

  it('[MINI-11] the server restarts', () => {
    for (const when of ['intro', 'reading', 'question', 'reveal'] as const) {
      let own = table({ nicks: ['Ana', 'Bob'] }, {})
      while (!mini(own)) {
        if (phase(own) === 'ranking' && view(own, 1).themeChoice) {
          own.game.chooseTheme(own.ids[1]!, view(own, 1).themeChoice!.options[0]!)
        }
        next(own)
      }
      const theme = own.state.themeChoice?.chosen ?? own.state.interlude!.aside.theme
      setScore(own, 0, 30)
      until(own, when === 'reveal' ? 'question' : when)
      if (when === 'reveal') ask(own, [0, perfect, 1])
      own = reopen(own)
      expect(score(own, 0)).toBe(when === 'reveal' ? 180 : 30)
      const kept = when === 'intro' || when === 'reveal'
      expect(mini(own), when).toBe(kept || own.state.interlude ? 'sums' : null)
      own.game.admin({ do: 'resume' })
      let played = false
      for (let i = 0; i < 400 && !(phase(own) === 'question' && !mini(own)); i++) {
        if (mini(own) && phase(own) === 'question') played = true
        pass(own, 0.5)
      }
      expect(played, when).toBe(when === 'intro')
      expect(place(own), when).toEqual([1, 0, 1])
      expect(host(own).round!.theme).toBe(theme)
      // And once more in the question after it.
      own = reopen(own)
      own.game.admin({ do: 'resume' })
      while (phase(own) !== 'podium') {
        expect(mini(own)).toBeNull()
        next(own)
      }
    }
  })

  /** Three players at the last reveal before a mini-game: the last one is the furthest behind. */
  function beforeMini() {
    const own = table({ nicks: ['Cid', 'Bob', 'Ana'], settings: { actions: true } }, {})
    ask(own)
    setScore(own, 0, 1000)
    setScore(own, 1, 900)
    setScore(own, 2, 800)
    for (const i of [0, 1, 2]) expect(view(own, i).nextInterlude).toMatchObject({ game: 'sums' })
    const price = (i: number) => view(own, i).offer!.price
    const target = view(own, 0).me.side
    const buy = (i: number, act: 'double' | 'steal' | 'block') => {
      const price_ = price(i)
      const what = act === 'double' ? { do: act, price: price_ } : { do: act, target, price: price_ }
      expect(own.game.buy(own.ids[i]!, what)).toBeNull()
      return price_
    }
    return { own, price, buy }
  }
  it('[MINI-12] double and steal', () => {
    const { own, buy } = beforeMini()
    buy(1, 'steal')
    buy(2, 'double')
    toMini(own)
    expect(mini(own)).toBe('sums')
    ask(own, [0, perfect, 1], [1, perfect, 1], [2, perfect, 1])
    expect(host(own).actions!.map((one) => [one.do, one.paid])).toEqual(
      expect.arrayContaining([['steal', 40], ['double', 25]]),
    )
    // The stakes: 50 × 0.75, rounded up, for the second one, 50 × 0.5 for the last.
    expect(everyone(own, gain)).toEqual([75, 150 + 75 - 40, 300 - 25])
    expect(view(own, 1).nextInterlude).toBeNull()
    expect(view(own, 1).offer!.actions).toMatchObject({ steal: { why: 'used' }, double: { why: null } })
    // The last one has free actions since the ranking: the one paid for is used up all the same.
    expect(view(own, 2).offer!.actions).toMatchObject({ double: { free: true }, steal: { free: true } })
  })
  it('[MINI-12] block', () => {
    const { own, buy } = beforeMini()
    buy(2, 'block')
    toMini(own)
    ask(own, [0, perfect, 1], [2, perfect, 1])
    expect(gain(own, 0)).toBe(0)
    expect(gain(own, 2)).toBe(150 - 25)
  })
  it('[MINI-12] nothing is paid for a mini-game that is cancelled', () => {
    const { own, buy } = beforeMini()
    buy(1, 'steal')
    buy(2, 'double')
    toMini(own)
    until(own, 'question')
    own.game.admin({ do: 'skip' })
    expect(everyone(own, score)).toEqual([1000, 900, 800])
    ask(own, [0, bool(true), 1], [1, bool(true), 1], [2, bool(true), 1])
    expect(host(own).actions).toEqual([])
    expect(everyone(own, gain)).toEqual([75, 75, 75])
  })

  it('[SCORE-07] the time of a mini-game separates nobody', () => {
    const own = table({ nicks: ['Ana', 'Bob'] }, {})
    ask(own, [0, bool(true), 5], [1, bool(true), 1])
    toMini(own)
    ask(own, [0, perfect, 1], [1, perfect, 30])
    expect(everyone(own, gain).every((points) => points > 0)).toBe(true)
    for (const i of [0, 1]) setScore(own, i, 300)
    expect([0, 1].map((i) => view(own, i).me.rank)).toEqual([2, 1])
  })

  it('[MINI-13] before a ladder, the actions are for the mini-game only', () => {
    const rules = mergeRules({ kinds: { truefalse: { questions: 2 } } })
    const own = table(
      { nicks: ['Ana', 'Bob'], rules, settings: { actions: true, rounds: 2 } },
      {},
    )
    own.state.plan[1] = 'ladder'
    ask(own)
    next(own)
    ask(own)
    for (const i of [0, 1]) setScore(own, i, 1000)
    expect(view(own, 0)).toMatchObject({ nextInterlude: { game: 'sums' }, offer: { actions: { double: { why: null } } } })
    expect(own.game.buy(own.ids[0]!, { do: 'double', price: view(own, 0).offer!.price })).toBeNull()
    while (!mini(own)) next(own)
    ask(own, [0, perfect, 1])
    expect(host(own).actions).toHaveLength(1)
    expect(gain(own, 0)).toBeGreaterThan(150)
    expect(view(own, 0).offer).toBeNull()
  })

  it('[MINI-14] whole games, whatever the admin does', { timeout: 60_000 }, () => {
    const rules = mergeRules({
      kinds: Object.fromEntries(everyKind.filter((kind) => kind !== 'ladder').map((kind) => [kind, { questions: 3 }])),
    })
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const own = started({
        nicks: ['Ana', 'Bob'],
        rules,
        settings: { kinds: [...offeredKinds], rounds: 12, games: true, mixed: i % 2 === 0, actions: true },
      })
      const planned = own.state.interludes!.length
      expect(planned).toBe(miniGames.length)
      const came: MiniGame[] = []
      let skipped = false
      for (let step = 0; step < 3000 && phase(own) !== 'podium'; step++) {
        const game = mini(own)
        if (game && phase(own) === 'intro' && came.at(-1) !== game) came.push(game)
        if (own.state.current) own.game.markTrack(own.state.current.id, true)
        const skip = i % 4 !== 0 && random(12) === 0
        skipped ||= skip
        own.game.admin({ do: skip ? 'skip' : 'next' })
      }
      expect(phase(own)).toBe('podium')
      expect(new Set(came).size).toBe(came.length)
      came.forEach((game) => seen.add(game))
      if (!skipped) {
        // The rising ladder stops when nobody climbs: a mini-game never waits inside it.
        expect(came).toHaveLength(planned)
        for (const [round, kind] of own.state.plan.entries()) {
          const asked = own.state.history.filter((one) => one.round === round && one.kind === kind)
          expect(asked.length, kind).toBe(kind === 'ladder' ? asked.length : 3)
        }
      }
    }
    expect([...seen].sort()).toEqual([...miniGames].sort())
  })

  it('[MINI-15] left out of the summary, its points and its actions aside', () => {
    const own = table(
      { nicks: ['Ana', 'Bob'], rules: sized(4), settings: { actions: true, rounds: 3 } },
      { game: 'odd', round: 1 },
      { game: 'sums', round: 2 },
    )
    let won = 0
    while (phase(own) !== 'podium') {
      if (phase(own) === 'question') {
        if (mini(own)) {
          ask(own, [0, perfect, 1])
          won += gain(own, 0)
        } else ask(own, [0, bool(false), 1], [1, bool(true), 1])
        if (view(own, 0).nextInterlude?.game === 'odd') {
          setScore(own, 0, 500)
          expect(own.game.buy(own.ids[0]!, { do: 'double', price: view(own, 0).offer!.price })).toBeNull()
        }
      }
      next(own)
    }
    expect(won).toBeGreaterThanOrEqual(300)
    const recap = host(own).recap!
    const told = JSON.stringify(recap)
    expect(told).not.toMatch(/mini/i)
    expect(told).toContain('double')
    const answered = view(own, 0).recap!
    expect(JSON.stringify(answered)).not.toMatch(/mini/i)
    // Twelve questions, all wrong for one and right for the other.
    const same = table({ nicks: ['Ana', 'Bob'], rules: sized(4), settings: { rounds: 3 } })
    while (phase(same) !== 'podium') {
      if (phase(same) === 'question') ask(same, [0, bool(false), 1], [1, bool(true), 1])
      next(same)
    }
    for (const i of [0, 1]) {
      const { right, partial, missed, silent, average, streak, bestKind } = view(same, i).recap!
      expect(view(own, i).recap).toMatchObject({ right, partial, missed, silent, average, streak, bestKind })
    }
    const { questions, answers, share, hardest, easiest } = host(same).recap!
    expect(recap).toMatchObject({ questions, answers, share })
    expect([recap.hardest === null, recap.easiest === null]).toEqual([hardest === null, easiest === null])
    // Those of each one are in the round before which it came.
    const [first, second, third] = view(own, 0).recap!.rounds
    expect(first!.points).toBe(500)
    expect(second!.points).toBeGreaterThan(150 - 4 * 25)
    expect(third!.points).toBe(150 - 4 * 25)
  })

  it('[MINI-15] no summary after mini-games only', () => {
    const own = table({}, {})
    until(own, 'question')
    own.game.admin({ do: 'skip' })
    own.state.interludes = [{ ...own.state.interludes![0]! }]
    toMini(own)
    ask(own, [0, perfect, 1])
    own.game.admin({ do: 'stop' })
    expect(phase(own)).toBe('podium')
    expect(host(own).recap).toBeNull()
    expect(view(own, 0).recap).toBeNull()
  })

  it.each(['music', 'picture'] as const)('[MINI-16] before a round of %s: nothing to load under it', (kind) => {
    const own = table({ rules: mergeRules({ kinds: { [kind]: { questions: 1 } } }), settings: { kinds: [kind] } }, {})
    const loaded = () => (kind === 'music' ? host(own).track : host(own).picture)
    ask(own)
    toMini(own)
    ask(own, [0, perfect, 1])
    for (const wanted of ['reveal', 'intro']) {
      expect(phase(own)).toBe(wanted)
      if (wanted === 'reveal') expect(loaded()).toBeNull()
      next(own)
    }
    const { id } = own.state.current!
    expect(loaded()).toMatchObject({ id })
    own.playsMusic = false
    pass(own, 5)
    expect(phase(own)).toBe('loading')
    own.game.markTrack(id, true)
    until(own, 'question')
    expect(place(own)).toEqual([1, 0, 1])
  })

  it('[MINI-17] a game saved before the mini-games', () => {
    let own = started({ settings: { kinds: ['sudoku'], rounds: 2 }, rules: sized(4) })
    ask(own, [0, solved, 5])
    delete own.state.interludes
    delete own.state.interlude
    delete own.state.settings.games
    own = reopen(own)
    own.game.admin({ do: 'resume' })
    let rounds = 0
    while (phase(own) !== 'podium') {
      expect(mini(own)).toBeNull()
      if (phase(own) === 'intro') {
        rounds++
        expect(host(own).round!.kind).toBe('sudoku')
      }
      if (phase(own) === 'question') {
        ask(own, [0, solved, 60])
        // The points of the round of sudoku, as before.
        expect(gain(own, 0)).toBe(defaultRules.kinds.sudoku.points)
      }
      next(own)
    }
    expect(rounds).toBe(1)
  })

  it('[MINI-30] a game saved when mini-games could come inside a round', () => {
    const old = table({ rules: sized(3) }, { game: 'odd' }, { game: 'count' })
    ;(old.state.interludes![1] as Planned & { after: number }).after = 2
    const own = reopen(old)
    own.game.admin({ do: 'resume' })
    const steps: string[] = []
    while (phase(own) !== 'podium') {
      if (phase(own) === 'question') steps.push(mini(own) ?? place(own).slice(0, 2).join('.'))
      next(own)
    }
    expect(steps).toEqual(['0.0', '0.1', '0.2', 'odd', '1.0', '1.1', '1.2'])
  })

  it('[MINI-28] eight sides at most', () => {
    const nicks = Array.from({ length: 10 }, (_, i) => `P${i}`)
    const own = table({ nicks }, {})
    toMini(own)
    until(own, 'question')
    const { id } = own.state.current!
    own.ids.forEach((player, i) => own.game.markProgress(player, id, i))
    const first = () => host(own).race!.sides.map(({ name, done }) => [name, done])
    expect(first()).toEqual([9, 8, 7, 6, 5, 4, 3, 2].map((i) => [`P${i}`, i]))
    own.ids.forEach((_, i) => {
      give(own, i, play((right) => right.map((value, at) => (at < 10 - i ? value : (value + 1) % 4))), 1)
    })
    until(own, 'reveal')
    expect(first()).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`P${i}`, 10 - i]))
  })

  it('[MINI-19] counted in the duration', () => {
    const seconds = (rounds: number, over: Partial<Settings>, rules = defaultRules) => {
      const plan: Kind[] = Array.from({ length: rounds }, () => 'truefalse')
      return estimateSeconds(rules, plan, { ...settings({ kinds: ['truefalse'] }), ...over })
    }
    const more = (rounds: number, rules = defaultRules) =>
      seconds(rounds, { games: true }, rules) - seconds(rounds, { games: false }, rules)
    expect(more(4)).toBeCloseTo(3 * 164)
    expect(more(1)).toBe(0)
    expect(more(20)).toBeCloseTo(10 * 164)
    const limits = Object.fromEntries(miniGames.map((game) => [game, game === 'odd' ? 30 : 0]))
    expect(more(4, mergeRules({ minigames: { limits } }))).toBeCloseTo(11 + 22.5 + 120)
  })
})
