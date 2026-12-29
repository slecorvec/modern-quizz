import type { Sudoku } from './sudoku.ts'

export const kinds = [
  'risk',
  'truefalse',
  'hints',
  'estimate',
  'timeline',
  'sudoku',
  'ladder',
] as const
export type Kind = (typeof kinds)[number]
export type Engine = 'choice' | 'reveal' | 'estimate' | 'arrange' | 'game' | 'ladder'
export const engineOf: Record<Kind, Engine> = {
  risk: 'choice',
  truefalse: 'choice',
  hints: 'reveal',
  estimate: 'estimate',
  timeline: 'arrange',
  sudoku: 'game',
  ladder: 'ladder',
}
/** Kinds of rounds without a theme: nobody chooses one before them. */
export const themeless = (kind: Kind) => kind === 'sudoku' || kind === 'ladder'

export const langs = ['fr', 'en'] as const
export type Lang = (typeof langs)[number]

export const difficulties = {
  easy: [1, 2],
  normal: [1, 2, 3],
  hard: [3, 4, 5],
} as const
export type Difficulty = keyof typeof difficulties

interface Common {
  /** Pack name and identifier: unique on the server. */
  key: string
  theme: string
  difficulty: number
  text: string
  explanation?: string
}
export interface ChoiceQuestion extends Common {
  type: 'choice'
  answer: string
  accept?: string[]
  /** The first one is the decoy when only two choices are offered. */
  wrong: string[]
  typed?: boolean
}
export interface TrueFalseQuestion extends Common {
  type: 'truefalse'
  answer: boolean
}
export interface HintsQuestion extends Common {
  type: 'hints'
  answer: string
  accept?: string[]
  hints: string[]
}
export interface EstimateQuestion extends Common {
  type: 'estimate'
  answer: number
  unit?: string
  /** Gap worth all the points, in the unit; a share of the answer by default. */
  tolerance?: number
  clue?: string
}
export interface OrderQuestion extends Common {
  type: 'order'
  /** From what to what: "from the oldest to the newest". */
  direction: string
  /** In the right order. */
  items: { label: string; value: string }[]
}
/** What a pack holds. */
export type Question =
  | ChoiceQuestion
  | TrueFalseQuestion
  | HintsQuestion
  | EstimateQuestion
  | OrderQuestion
/** Drawn by the server: in no pack, and without a theme. */
export interface SudokuQuestion extends Sudoku {
  type: 'sudoku'
  key: string
  text: string
  explanation?: undefined
}
export type Playable = Question | SudokuQuestion
export const typeOf: Record<Kind, Playable['type']> = {
  risk: 'choice',
  truefalse: 'truefalse',
  hints: 'hints',
  estimate: 'estimate',
  timeline: 'order',
  sudoku: 'sudoku',
  ladder: 'choice',
}

export interface Settings {
  lang: Lang
  difficulty: Difficulty
  rounds: number
  kinds: Kind[]
  themes: string[]
  packs: string[]
  lastDouble: boolean
  teams: boolean
  /** Only with teams. */
  actions: boolean
}

export type Answer =
  | { mode: 'two' | 'four'; choice: number }
  | { mode: 'typed'; text: string }
  | { mode: 'bool'; value: boolean }
  | { mode: 'number'; value: number }
  /** Positions of the items as they were dealt, in the player's order. */
  | { mode: 'order'; order: number[] }
  /** The whole grid, zero in the cells left empty. */
  | { mode: 'grid'; cells: number[] }
  | { mode: 'pass' }

export const lifelines = ['fifty', 'room', 'peek'] as const
export type Lifeline = (typeof lifelines)[number]
/** Rising ladder. `target`: the side whose answer is looked at. */
export type Use = { do: 'fifty' | 'room' } | { do: 'peek'; target: string }

export const attacks = ['steal', 'block'] as const
/** What a team buys for the next question; the price is the one it was shown. */
export type Purchase =
  | { do: 'double'; price: number }
  | { do: (typeof attacks)[number]; target: string; price: number }
export type Action = Purchase['do']

/** `partial`: a part of the points, in the rounds where every answer scores a little. */
export type Verdict = 'right' | 'close' | 'partial' | 'wrong' | 'none'
