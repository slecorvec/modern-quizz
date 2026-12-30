import type { Sudoku } from './sudoku.ts'

export const kinds = [
  'risk',
  'truefalse',
  'hints',
  'estimate',
  'timeline',
  'music',
  'list',
  'pair',
  'chain',
  'sudoku',
  'ladder',
] as const
export type Kind = (typeof kinds)[number]
export type Engine =
  | 'choice'
  | 'reveal'
  | 'estimate'
  | 'arrange'
  | 'music'
  | 'several'
  | 'memory'
  | 'game'
  | 'ladder'
export const engineOf: Record<Kind, Engine> = {
  risk: 'choice',
  truefalse: 'choice',
  hints: 'reveal',
  estimate: 'estimate',
  timeline: 'arrange',
  music: 'music',
  list: 'several',
  pair: 'choice',
  chain: 'memory',
  sudoku: 'game',
  ladder: 'ladder',
}
/** Kinds of rounds without a theme: nobody chooses one before them. */
export const themeless = (kind: Kind) => kind === 'sudoku' || kind === 'ladder'
/** Kinds whose number of questions cannot be set. */
export const fixedSize = (kind: Kind) => kind === 'ladder' || kind === 'chain'
/** Kinds whose questions are played whatever the difficulty of the game: they have their own. */
export const everyLevel = (kind: Kind) =>
  kind === 'ladder' || kind === 'pair' || kind === 'chain'
/** Kinds of rounds where a team gives a single answer, by majority. */
export const voted = (kind: Kind) => kind === 'truefalse' || kind === 'pair' || kind === 'ladder'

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
  subtheme?: string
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
/** Blind test. */
export interface AudioQuestion extends Common {
  type: 'audio'
  /** The title of a song, or the film, the game, the country that the text asks for. */
  answer: string
  accept?: string[]
  /** Songs only: asked too. */
  artist?: string
  acceptArtist?: string[]
  /** Labels; taken from the other tracks of the theme when absent. */
  wrong?: string[]
  /** One of the three: a file of the server, a track of Deezer, a file of the admin's computer. */
  media?: string
  deezer?: number
  local?: string
  /** In seconds. */
  start?: number
}
/** Avoid the intruder. */
export interface ListQuestion extends Common {
  type: 'list'
  /** Five propositions that fit the text, and one that does not. */
  fits: string[]
  intruder: string
}
/** This one, that one or both. The questions of a group share their options and their `subtheme`. */
export interface PairQuestion extends Common {
  type: 'pair'
  options: string[]
  /** Which of the options: the first, the second, or both. */
  answer: 'a' | 'b' | 'both'
}
/** One link of a chain of memory. */
export interface Step {
  text: string
  answer: string
  accept?: string[]
}
/** Chain of memory: the first ones are asked, as many as the difficulty wants. */
export interface ChainQuestion extends Common {
  type: 'chain'
  steps: Step[]
}
/** What a pack holds. */
export type Question =
  | ChoiceQuestion
  | TrueFalseQuestion
  | HintsQuestion
  | EstimateQuestion
  | OrderQuestion
  | AudioQuestion
  | ListQuestion
  | PairQuestion
  | ChainQuestion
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
  music: 'audio',
  list: 'list',
  pair: 'pair',
  chain: 'chain',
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
  /** The music of the blind test is in a folder of the admin's computer. */
  ownMusic?: boolean
  /** Rounds draw from every theme, instead of one each. The three below: absent from older games. */
  mixed?: boolean
  /** The difficulty follows the players. */
  adaptive?: boolean
  /** Of a round of each kind, when it is not the one of the rules. */
  questions?: Partial<Record<Kind, number>>
}
/** The most questions of a round that the setup can ask for. */
export const mostQuestions = 20
/** The same, for a kind: a group of `pair` holds twelve questions. */
export const mostOf = (kind: Kind) => (kind === 'pair' ? 12 : mostQuestions)

export type Answer =
  /** `four` too for the three choices of `pair`. */
  | { mode: 'two' | 'four'; choice: number }
  | { mode: 'typed'; text: string }
  /** Blind test: one of the two may be empty. */
  | { mode: 'song'; artist: string; title: string }
  | { mode: 'bool'; value: boolean }
  | { mode: 'number'; value: number }
  /** Positions of the items as they were dealt, in the player's order. */
  | { mode: 'order'; order: number[] }
  /** Avoid the intruder: positions of the propositions tapped, as they were dealt. */
  | { mode: 'picks'; picks: number[] }
  /** Chain of memory: one text per question, empty where nothing was typed. */
  | { mode: 'chain'; texts: string[] }
  /** The whole grid, zero in the cells left empty. */
  | { mode: 'grid'; cells: number[] }
  /** Rising ladder: leaves it with the points reached. */
  | { mode: 'stop' }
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
export const actions = ['double', ...attacks] as const

/** `partial`: a part of the points, in the rounds where every answer scores a little. */
export type Verdict = 'right' | 'close' | 'partial' | 'wrong' | 'none'
