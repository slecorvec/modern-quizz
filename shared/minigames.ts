import type { Difficulty } from './types.ts'

/**
 * Small games drawn by the server from a number, the seed, and the same for everybody. To add one:
 * its name below, its item, its generator, its limit in the rules, its texts, and its component.
 */
export const miniGames = [
  'sequence',
  'odd',
  'stroop',
  'sums',
  'count',
  'positions',
  'simon',
  'rotation',
  'difference',
  /** Has its own type of question: it was a kind of round before. */
  'sudoku',
] as const
export type MiniGame = (typeof miniGames)[number]
/** Those of this file. */
export type Drawn = Exclude<MiniGame, 'sudoku'>

/** They look the same whichever way they are turned, or are never turned. */
export const plain = ['circle', 'square', 'triangle', 'star', 'plus', 'hexagon', 'drop'] as const
/** They tell the four quarter turns apart. */
export const turning = ['arrow', 'heart', 'moon', 'flag'] as const
export type Shape = (typeof plain)[number] | (typeof turning)[number]
/** A symbol. Its colour is there for the eye: it never tells two symbols apart. */
export interface Glyph {
  shape: Shape
  /** Quarter turns, clockwise. */
  turn: number
  /** 0 to 3; null: the colour of the text. */
  ink: number | null
}
export type Term = number | Glyph
/** The cells of a shape made of squares: column, row. */
export type Blocks = [number, number][]

export const stroopColours = ['white', 'yellow', 'red', 'blue'] as const
/** On a dark card. Each one is darker than the one before, for whoever sees no red or no green. */
export const stroopInks = ['#ffffff', '#ffd000', '#ff5b45', '#3b7cff']

/** What the players see of an item: never which answer is right. */
export type MiniItem =
  | { game: 'sequence'; terms: Term[]; choices: Term[] }
  | { game: 'odd'; columns: number; cells: Glyph[] }
  /** Positions in `stroopColours`. */
  | { game: 'stroop'; word: number; ink: number }
  | { game: 'sums'; text: string; choices: number[] }
  | { game: 'count'; columns: number; target: Shape; cells: (Glyph | null)[]; choices: number[] }
  /** `lit` is what must be remembered: the phone has to know it. */
  | { game: 'positions'; columns: number; cells: number; lit: number[]; seconds: number }
  | { game: 'simon'; pads: number[] }
  | { game: 'rotation'; shape: Blocks; choices: Blocks[] }
  | { game: 'difference'; columns: number; before: Glyph[]; after: Glyph[] }

export interface Puzzle {
  game: Drawn
  items: MiniItem[]
  /** For each item, what to answer: one number, or as many as there are to remember. */
  right: number[][]
}

/** How many answers an item takes. */
export function slotsOf(item: MiniItem): number {
  if (item.game === 'positions') return item.lit.length
  return item.game === 'simon' ? item.pads.length : 1
}
/** How many different answers can be given to an item. */
export function rangeOf(item: MiniItem): number {
  switch (item.game) {
    case 'odd':
      return item.cells.length
    case 'difference':
      return item.after.length
    case 'positions':
      return item.cells
    case 'stroop':
      return stroopColours.length
    case 'simon':
      return 4
    default:
      return item.choices.length
  }
}
export const totalOf = (items: MiniItem[]) => items.reduce((sum, item) => sum + slotsOf(item), 0)

/** The answers, one after the other, cut item by item; the last ones may be missing. */
export function cut(items: MiniItem[], play: readonly number[]): number[][] {
  let from = 0
  return items.map((item) => play.slice(from, (from += slotsOf(item))))
}

/** Which answers to an item are right. The cells of a memory grid come in any order. */
export const marksOf = (item: MiniItem, given: readonly number[], right: readonly number[]) =>
  given.map((value, i) => (item.game === 'positions' ? right.includes(value) : value === right[i]))

/** The answers of a phone make sense: they start at the first item, and each one exists. */
export function playFits(items: MiniItem[], play: readonly number[]): boolean {
  if (play.length > totalOf(items)) return false
  return cut(items, play).every((given, i) => {
    const item = items[i]!
    if (given.some((value) => value < 0 || value >= rangeOf(item))) return false
    return item.game !== 'positions' || new Set(given).size === given.length
  })
}

/** How many answers are right, out of how many. */
export function countRight({ items, right }: Pick<Puzzle, 'items' | 'right'>, play: readonly number[]) {
  const marks = cut(items, play).flatMap((given, i) => marksOf(items[i]!, given, right[i]!))
  return { right: marks.filter(Boolean).length, total: totalOf(items) }
}

/** Always the same draws for the same seed (mulberry32). */
export class Dice {
  private state: number
  constructor(seed: number) {
    this.state = seed >>> 0
  }
  /** From 0 to n - 1. */
  below(n: number): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n)
  }
  /** Both ends included. */
  between = (least: number, most: number) => least + this.below(most - least + 1)
  pick = <T>(items: readonly T[]): T => items[this.below(items.length)]!
  shuffle = <T>(items: readonly T[]): T[] => {
    const list = [...items]
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.below(i + 1)
      ;[list[i], list[j]] = [list[j]!, list[i]!]
    }
    return list
  }
}

type Level = 0 | 1 | 2
const levelOf: Record<Difficulty, Level> = { easy: 0, normal: 1, hard: 2 }
interface Made {
  item: MiniItem
  right: number[]
}
const times = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i))

/** Four choices in any order, and where the right one is. */
function among<T>(dice: Dice, answer: T, wrong: readonly T[]) {
  const choices = dice.shuffle([answer, ...wrong.slice(0, 3)])
  return { choices, right: [choices.indexOf(answer)] }
}

// What comes next.

/** What each simple rule that fits the numbers says of the next one. */
export function nextNumbers(terms: readonly number[]): Set<number> {
  const found = new Set<number>()
  const n = terms.length
  const at = (i: number) => terms[i]!
  const every = (from: number, fits: (i: number) => boolean) =>
    times(n - from, (i) => i + from).every(fits)
  const step = (i: number) => at(i) - at(i - 1)
  // A step that grows by the same amount, by none at all too.
  if (every(3, (i) => step(i) - step(i - 1) === step(2) - step(1))) {
    found.add(at(n - 1) + step(n - 1) + step(2) - step(1))
  }
  // Two steps in turn.
  if (every(3, (i) => step(i) === step(i - 2))) found.add(at(n - 1) + step(n - 2))
  // Times something, plus something.
  for (const by of [0.5, 2, 3, 4, 5, -1]) {
    const plus = at(1) - at(0) * by
    if (every(1, (i) => at(i) === at(i - 1) * by + plus)) found.add(at(n - 1) * by + plus)
  }
  // Times something, then plus something, in turn; the other way round too.
  for (const by of [2, 3]) {
    for (const first of [0, 1]) {
      const plus = at(2 - first) - at(1 - first)
      const next = (value: number, i: number) => (i % 2 === first ? value * by : value + plus)
      if (every(1, (i) => at(i) === next(at(i - 1), i - 1))) found.add(next(at(n - 1), n - 1))
    }
  }
  // The sum of the last two.
  if (every(2, (i) => at(i) === at(i - 1) + at(i - 2))) found.add(at(n - 1) + at(n - 2))
  // Two series in turn, once each of them has three numbers.
  if (n >= 6 && every(4, (i) => at(i) - at(i - 2) === at(i - 2) - at(i - 4))) {
    found.add(2 * at(n - 2) - at(n - 4))
  }
  return found
}

function numbers(dice: Dice, level: Level): Made {
  const signed = () => dice.between(2, 9) * dice.pick([1, 1, -1])
  const steps: Record<Level, (() => (value: number, i: number, before: number) => number)[]> = {
    0: [
      () => {
        const step = signed()
        return (value) => value + step
      },
      () => (value) => value * 2,
    ],
    1: [
      () => {
        const [first, growth] = [dice.between(1, 6), dice.between(1, 4)]
        return (value, i) => value + first + i * growth
      },
      () => {
        const turns = [signed(), signed()]
        return (value, i) => value + turns[i % 2]!
      },
    ],
    2: [
      () => {
        const [plus, first] = [signed(), dice.below(2)]
        return (value, i) => (i % 2 === first ? value * 2 : value + plus)
      },
      () => (value, i, before) => (i === 0 ? value + dice.between(1, 6) : value + before),
    ],
  }
  for (;;) {
    const next = dice.pick(steps[level])()
    const all = [level === 0 ? dice.between(1, 40) : dice.between(1, 12)]
    const shown = level === 0 ? 5 : 6
    while (all.length <= shown) {
      all.push(next(all.at(-1)!, all.length - 1, all.at(-2) ?? 0))
    }
    const answer = all.pop()!
    if (Math.min(answer, ...all) < 0 || Math.max(answer, ...all) > 200) continue
    if (new Set([...all, answer]).size <= shown) continue
    const possible = nextNumbers(all)
    if (possible.size !== 1 || !possible.has(answer)) continue
    const near = [1, -1, 2, -2, 3, 10, -10].map((gap) => answer + gap)
    const step = answer - all.at(-1)!
    const wrong = dice.shuffle([...new Set([...near, answer + step, answer - step + 1])])
    const { choices, right } = among(
      dice,
      answer,
      wrong.filter((value) => value >= 0 && value !== answer),
    )
    return { item: { game: 'sequence', terms: all, choices }, right }
  }
}

/** The next value of a list that repeats itself, for each length of the pattern that fits. */
export function nextInTurn<T>(values: readonly T[]): Set<T> {
  const found = new Set<T>()
  // A pattern that has not come back at least twice says nothing.
  for (let size = 1; size <= values.length - 2; size++) {
    if (values.every((value, i) => i < size || value === values[i - size])) {
      found.add(values[values.length - size]!)
    }
  }
  return found
}
/** The same, or a symbol that turns by the same quarter each time. */
export function nextTurn(turns: readonly number[]): Set<number> {
  const found = nextInTurn(turns)
  const step = (turns[1]! - turns[0]! + 4) % 4
  if (turns.every((turn, i) => i === 0 || (turns[i - 1]! + step) % 4 === turn)) {
    found.add((turns.at(-1)! + step) % 4)
  }
  return found
}

const sameGlyph = (a: Glyph, b: Glyph) => a.shape === b.shape && a.turn === b.turn

function symbols(dice: Dice, level: Level): Made {
  for (;;) {
    const turns = level === 2 || (level === 1 && dice.below(2) === 0)
    const size = turns ? (level === 2 ? dice.between(2, 3) : 1) : level === 0 ? dice.between(2, 3) : 4
    const pool: Shape[] = dice.shuffle(turns ? turning : [...plain, ...turning])
    const pattern = pool.slice(0, size)
    // The same symbol may come twice in the pattern.
    if (size === 4) pattern[dice.between(2, 3)] = pattern[dice.below(2)]!
    const shown = turns && size === 1 ? 5 : size === 4 ? 7 : 6 + dice.below(2)
    const [first, step] = turns ? [dice.below(4), dice.pick([1, 3])] : [0, 0]
    const all = times(shown + 1, (i): Glyph => ({
      shape: pattern[i % size]!,
      turn: (first + i * step) % 4,
      ink: pool.indexOf(pattern[i % size]!) % 4,
    }))
    const answer = all.pop()!
    const shapes = nextInTurn(all.map(({ shape }) => shape))
    const ways = nextTurn(all.map(({ turn }) => turn))
    if (shapes.size !== 1 || !shapes.has(answer.shape)) continue
    if (ways.size !== 1 || !ways.has(answer.turn)) continue
    const others: Glyph[] = turns
      ? pattern.flatMap((shape) =>
          [0, 1, 2, 3].map((turn) => ({ shape, turn, ink: pool.indexOf(shape) % 4 })),
        )
      : pool.map((shape, i) => ({ shape, turn: 0, ink: i % 4 }))
    const wrong = others.filter((other) => !sameGlyph(other, answer))
    // First those that are in the series.
    const seen = dice.shuffle(wrong.filter((other) => all.some((term) => sameGlyph(term, other))))
    const rest = dice.shuffle(wrong.filter((other) => !seen.includes(other)))
    const { choices, right } = among(dice, answer, dice.shuffle([...seen, ...rest].slice(0, 3)))
    return { item: { game: 'sequence', terms: all, choices }, right }
  }
}

// Odd one out, how many, spot the difference.

/** Hard to tell apart at a glance. */
const lookalikes: [Shape, Shape][] = [
  ['circle', 'hexagon'],
  ['square', 'hexagon'],
  ['star', 'plus'],
  ['triangle', 'drop'],
]

function odd(dice: Dice, level: Level): Made {
  const [columns, rows] = [[3, 3], [4, 4], [4, 5]][level] as [number, number]
  const ink = dice.below(4)
  let pair: [Glyph, Glyph]
  if (level === 0 || dice.below(3) === 0) {
    const shapes = level === 0 ? dice.shuffle(plain).slice(0, 2) : dice.shuffle(dice.pick(lookalikes))
    pair = shapes.map((shape) => ({ shape, turn: 0, ink })) as [Glyph, Glyph]
  } else {
    const [shape, turn] = [dice.pick(turning), dice.below(4)]
    pair = [
      { shape, turn, ink },
      { shape, turn: (turn + dice.between(1, 3)) % 4, ink },
    ]
  }
  const at = dice.below(columns * rows)
  const cells = times(columns * rows, (i) => ({ ...pair[i === at ? 0 : 1] }))
  return { item: { game: 'odd', columns, cells }, right: [at] }
}

function count(dice: Dice, level: Level): Made {
  const [rows, least, most, others] = [
    [4, 4, 8, 2],
    [5, 6, 12, 3],
    [6, 9, 16, 4],
  ][level] as [number, number, number, number]
  const columns = 6
  const [target, ...rest] = dice.shuffle(plain) as [Shape, ...Shape[]]
  const answer = dice.between(least, most)
  const free = columns * rows - answer
  const filled = dice.between(Math.floor(free / 2), free - 2)
  const drawn = [
    ...times(answer, () => target),
    ...times(filled, () => rest[dice.below(others)]!),
  ].map((shape): Glyph => ({ shape, turn: 0, ink: dice.below(4) }))
  const cells = dice.shuffle([...drawn, ...times(free - filled, () => null)])
  // In order, the right one at any place.
  const from = answer - dice.below(4)
  return {
    item: { game: 'count', columns, target, cells, choices: times(4, (i) => from + i) },
    right: [answer - from],
  }
}

function difference(dice: Dice, level: Level): Made {
  const [columns, rows] = [[3, 3], [4, 3], [4, 4]][level] as [number, number]
  const draw = (): Glyph => ({
    shape: dice.pick([...plain, ...turning]),
    turn: 0,
    ink: dice.below(4),
  })
  const before = times(columns * rows, draw).map((glyph) => ({
    ...glyph,
    turn: turning.some((shape) => shape === glyph.shape) ? dice.below(4) : 0,
  }))
  const at = dice.below(before.length)
  const old = before[at]!
  const turns = turning.some((shape) => shape === old.shape)
  const changed: Glyph =
    turns && level > 0
      ? { ...old, turn: (old.turn + dice.between(1, 3)) % 4 }
      : { ...old, turn: 0, shape: dice.pick(plain.filter((shape) => shape !== old.shape)) }
  return {
    item: { game: 'difference', columns, before, after: before.with(at, changed) },
    right: [at],
  }
}

// Numbers and words.

function sums(dice: Dice, level: Level): Made {
  const plus = (least: number, most: number) => {
    const [a, b] = [dice.between(least, most), dice.between(least, most)]
    return { text: `${a} + ${b}`, answer: a + b }
  }
  const minus = (least: number, most: number) => {
    const [a, b] = [dice.between(least, most), dice.between(least, most)]
    return { text: `${a + b} − ${a}`, answer: b }
  }
  const by = (a: number, b: number) => ({ text: `${a} × ${b}`, answer: a * b })
  const divided = (a: number, b: number) => ({ text: `${a * b} ÷ ${a}`, answer: b })
  const digit = () => dice.between(3, 9)
  const makers = {
    0: [() => plus(2, 19), () => minus(2, 12), () => by(dice.pick([2, 5, 10]), digit())],
    1: [() => plus(11, 49), () => minus(6, 45), () => by(digit(), digit())],
    2: [
      () => plus(26, 89),
      () => minus(18, 79),
      () => by(dice.between(11, 19), digit()),
      () => divided(digit(), dice.between(6, 15)),
    ],
  }[level]
  const { text, answer } = dice.pick(makers)()
  // Two of the wrong ones end like the right one: the last digit is not enough.
  const tens = dice.shuffle([answer + 10, answer - 10, answer + 20]).filter((value) => value > 0)
  const units = dice.shuffle([1, -1, 2, -2]).map((gap) => answer + gap).filter((value) => value > 0)
  const { choices, right } = among(dice, answer, [...tens.slice(0, 2), ...units])
  return { item: { game: 'sums', text, choices }, right }
}

/** The word never names its colour, and no item is the one before. */
function stroop(dice: Dice, before?: MiniItem): Made {
  for (;;) {
    const [word, ink] = [dice.below(4), dice.below(4)]
    if (word === ink) continue
    if (before?.game === 'stroop' && before.word === word && before.ink === ink) continue
    return { item: { game: 'stroop', word, ink }, right: [ink] }
  }
}

// Same shape.

/** The same shape at the top left, its cells in order: equal when they are drawn the same. */
function settle(blocks: Blocks): Blocks {
  const left = Math.min(...blocks.map(([x]) => x))
  const top = Math.min(...blocks.map(([, y]) => y))
  return blocks
    .map(([x, y]): [number, number] => [x - left, y - top])
    .sort(([a, b], [c, d]) => b - d || a - c)
}
const turned = (blocks: Blocks, quarters: number): Blocks =>
  quarters === 0 ? settle(blocks) : turned(blocks.map(([x, y]) => [-y, x]), quarters - 1)
const mirrored = (blocks: Blocks): Blocks => settle(blocks.map(([x, y]) => [-x, y]))
const drawn = (blocks: Blocks) => blocks.join(' ')
/** The same text for a shape turned in any way, and for no other shape. */
const identity = (blocks: Blocks) => times(4, (n) => drawn(turned(blocks, n))).sort()[0]!

function grow(dice: Dice, cells: number): Blocks {
  const blocks: Blocks = [[0, 0]]
  while (blocks.length < cells) {
    const [x, y] = dice.pick(blocks)
    const [dx, dy] = dice.pick([[1, 0], [-1, 0], [0, 1], [0, -1]] as Blocks)
    const next: [number, number] = [x + dx, y + dy]
    if (!blocks.some(([a, b]) => a === next[0] && b === next[1])) blocks.push(next)
  }
  return settle(blocks)
}

function rotation(dice: Dice, level: Level): Made {
  for (;;) {
    const cells = level === 2 ? 6 : level === 1 ? 5 : dice.between(4, 5)
    const shape = grow(dice, cells)
    const own = identity(shape)
    // Four different ways to draw it, and none is its mirror image.
    if (new Set(times(4, (n) => drawn(turned(shape, n)))).size < 4) continue
    if (identity(mirrored(shape)) === own) continue
    // Too long to be drawn large.
    if (Math.max(...shape.flat()) > 3) continue
    const answer = turned(shape, dice.between(1, 3))
    const wrong: Blocks[] = []
    const mirrors = level === 0 ? 1 : 2
    for (let tries = 0; tries < 100 && wrong.length < 3; tries++) {
      const other = wrong.length < mirrors ? mirrored(shape) : grow(dice, cells)
      const candidate = turned(other, dice.below(4))
      if (identity(candidate) === own || Math.max(...candidate.flat()) > 3) continue
      if (!wrong.some((one) => drawn(one) === drawn(candidate))) wrong.push(candidate)
    }
    if (wrong.length < 3) continue
    const { choices, right } = among(dice, answer, wrong)
    return { item: { game: 'rotation', shape, choices }, right }
  }
}

// Memory.

function positions(dice: Dice, level: Level, i: number): Made {
  const columns = 3 + level
  const lit = dice.shuffle([...Array(columns * columns).keys()]).slice(0, 2 + level + i)
  const seconds = 1 + lit.length * 0.25
  return {
    item: { game: 'positions', columns, cells: columns * columns, lit, seconds },
    right: lit,
  }
}

function simon(dice: Dice, level: Level): Made[] {
  const longest = 5 + level
  const pads: number[] = []
  while (pads.length < longest) {
    const pad = dice.below(4)
    // Three times the same light in a row cannot be counted.
    if (pads.at(-1) !== pad || pads.at(-2) !== pad) pads.push(pad)
  }
  return times(4, (i) => {
    const part = pads.slice(0, longest - 3 + i)
    return { item: { game: 'simon', pads: part }, right: part }
  })
}

const makers: Record<Drawn, (dice: Dice, level: Level) => Made[]> = {
  sequence: (dice, level) =>
    dice.shuffle([numbers, numbers, numbers, symbols, symbols]).map((make) => make(dice, level)),
  odd: (dice, level) => times(5, () => odd(dice, level)),
  stroop: (dice) => {
    const made: Made[] = []
    while (made.length < 20) made.push(stroop(dice, made.at(-1)?.item))
    return made
  },
  sums: (dice, level) => {
    const made = new Map<string, Made>()
    while (made.size < 10) {
      const one = sums(dice, level)
      if (one.item.game === 'sums') made.set(one.item.text, one)
    }
    return [...made.values()]
  },
  count: (dice, level) => times(5, () => count(dice, level)),
  positions: (dice, level) => times(3, (i) => positions(dice, level, i)),
  simon,
  rotation: (dice, level) => times(5, () => rotation(dice, level)),
  difference: (dice, level) => times(5, () => difference(dice, level)),
}

export function makePuzzle(game: Drawn, difficulty: Difficulty, seed: number): Puzzle {
  const made = makers[game](new Dice(seed), levelOf[difficulty])
  return { game, items: made.map(({ item }) => item), right: made.map(({ right }) => right) }
}

/** The key holds all it takes to draw the game again, after a restart or from a flag. */
export const miniKey = (game: Drawn, difficulty: Difficulty, seed: number) =>
  `mini/${game}/${difficulty}/${seed}`
let last: { key: string; puzzle: Puzzle } | null = null
export function readMini(key: string): Puzzle | null {
  if (last?.key === key) return last.puzzle
  // Nothing else will do: a pack could be named "mini" too.
  const [, game, difficulty, seed] = /^mini\/([a-z]+)\/(easy|normal|hard)\/(\d{1,10})$/.exec(key) ?? []
  if (!game || !Object.hasOwn(makers, game)) return null
  const puzzle = makePuzzle(game as Drawn, difficulty as Difficulty, Number(seed))
  last = { key, puzzle }
  return puzzle
}

/** What the main screen shows before a game: always the same item, with its answer. */
export function exampleOf(game: Drawn): { item: MiniItem; right: number[] } {
  const { items, right } = makePuzzle(game, 'easy', 3)
  return { item: items[0]!, right: right[0]! }
}
