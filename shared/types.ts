import type { Sudoku } from './sudoku.ts'

export const kinds = [
  'risk',
  'truefalse',
  'hints',
  'estimate',
  'timeline',
  'music',
  'picture',
  'flags',
  'sudoku',
  'ladder',
] as const
export type Kind = (typeof kinds)[number]
export type Engine = 'choice' | 'reveal' | 'estimate' | 'arrange' | 'music' | 'game' | 'ladder'
export const engineOf: Record<Kind, Engine> = {
  risk: 'choice',
  truefalse: 'choice',
  hints: 'reveal',
  estimate: 'estimate',
  timeline: 'arrange',
  music: 'music',
  picture: 'reveal',
  flags: 'choice',
  sudoku: 'game',
  ladder: 'ladder',
}
/** Kinds of rounds without a theme: nobody chooses one before them. */
export const themeless = (kind: Kind) =>
  kind === 'sudoku' || kind === 'ladder' || kind === 'flags'
/** Those that the server makes itself: they never run out, and need no pack. */
export const endless = (kind: Kind) => kind === 'sudoku' || kind === 'flags'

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
/** A picture that gets clearer on the main screen. One source among `file`, `url` and `tmdb`. */
export interface PictureQuestion extends Common {
  type: 'picture'
  answer: string
  accept?: string[]
  /** In the media folder of the pack. */
  file?: string
  /** On one of the hosts of `pictures.ts`. */
  url?: string
  /** Number of a film at TMDB: its poster. */
  tmdb?: number
  effect?: 'blur' | 'silhouette'
  /** Author and licence, shown at the reveal. */
  credit?: string
}
/** What a pack holds. */
export type Question =
  | ChoiceQuestion
  | TrueFalseQuestion
  | HintsQuestion
  | EstimateQuestion
  | OrderQuestion
  | AudioQuestion
  | PictureQuestion
/** Drawn by the server: in no pack, and without a theme. */
export interface SudokuQuestion extends Sudoku {
  type: 'sudoku'
  key: string
  text: string
  explanation?: undefined
}
/** Drawn by the server too. The flags are named by the code of their country, which no screen receives. */
export interface FlagQuestion {
  type: 'flag'
  key: string
  text: string
  difficulty: number
  answer: string
  wrong: string[]
  explanation?: string
  /** The flag that the question shows. */
  shown?: string
  /** Shown without its colours. */
  grey?: boolean
  /** The flag of each choice that is a country. */
  flags?: Record<string, string>
  /** The choices are the flags themselves. */
  pick?: boolean
}
export type Playable = Question | SudokuQuestion | FlagQuestion
export const typeOf: Record<Kind, Playable['type']> = {
  risk: 'choice',
  truefalse: 'truefalse',
  hints: 'hints',
  estimate: 'estimate',
  timeline: 'order',
  music: 'audio',
  picture: 'picture',
  flags: 'flag',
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

export type Answer =
  | { mode: 'two' | 'four'; choice: number }
  | { mode: 'typed'; text: string }
  /** Blind test: one of the two may be empty. */
  | { mode: 'song'; artist: string; title: string }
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
