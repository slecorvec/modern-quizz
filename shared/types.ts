import type { Category } from './letters.ts'
import type { Medium } from './media.ts'
import type { Puzzle } from './minigames.ts'
import type { Sudoku } from './sudoku.ts'

export const kinds = [
  'risk',
  'truefalse',
  'hints',
  'estimate',
  'timeline',
  'music',
  'film',
  'year',
  'witness',
  'list',
  'pair',
  'chain',
  'picture',
  'videogame',
  'flags',
  'sudoku',
  'letters',
  'ladder',
] as const
export type Kind = (typeof kinds)[number]
/** What the setup offers. The sudoku has become a mini-game: older games and settings still have it. */
export const offeredKinds = kinds.filter((kind) => kind !== 'sudoku')
/** What comes between two rounds, and is not one. */
export type Interlude = 'mini' | 'duel'
export type Engine =
  | 'choice'
  | 'reveal'
  | 'guess'
  | 'estimate'
  | 'arrange'
  | 'music'
  | 'clip'
  | 'several'
  | 'memory'
  | 'game'
  | 'letters'
  | 'ladder'
export const engineOf: Record<Kind, Engine> = {
  risk: 'choice',
  truefalse: 'choice',
  hints: 'reveal',
  estimate: 'estimate',
  timeline: 'arrange',
  music: 'music',
  film: 'clip',
  year: 'clip',
  witness: 'clip',
  list: 'several',
  pair: 'choice',
  chain: 'memory',
  picture: 'reveal',
  videogame: 'guess',
  flags: 'choice',
  sudoku: 'game',
  letters: 'letters',
  ladder: 'ladder',
}
/** Kinds whose questions wait for something that the main screen plays: a sound or a video. */
export const clipKinds = ['film', 'year', 'witness'] as const satisfies readonly Kind[]
/** The folders that the host may fill. */
export const folderKinds = ['packs', 'music', 'videos', 'pictures'] as const
export type FolderKind = (typeof folderKinds)[number]
/** What the server found at startup; a folder that nobody set up is absent. */
export type Folders = Partial<Record<FolderKind, 'read' | 'unreachable'>>

export const isClip = (kind: Kind | Interlude | undefined) => clipKinds.some((one) => one === kind)
/** `videogame`: a sound sometimes, a picture otherwise. */
export const isPlayed = (kind: Kind | Interlude | undefined) => kind === 'music' || kind === 'videogame' || isClip(kind)
/** Kinds that need no question: they do not fill a game by themselves when all the others are empty. */
export const questionless = (kind: Kind | Interlude) =>
  kind === 'sudoku' || kind === 'flags' || kind === 'letters'
/** Kinds of rounds without a theme: nobody chooses one before them. */
export const themeless = (kind: Kind | Interlude) =>
  questionless(kind) || kind === 'ladder' || kind === 'mini'
/** Kinds whose number of questions cannot be set. */
export const fixedSize = (kind: Kind) => kind === 'ladder' || kind === 'chain'
/** Kinds whose questions are played whatever the difficulty of the game: they have their own. */
export const everyLevel = (kind: Kind | Interlude) =>
  kind === 'ladder' || kind === 'pair' || kind === 'chain'
/** Where a team gives a single answer, by majority. */
export const voted = (kind: Kind | Interlude) =>
  kind === 'truefalse' || kind === 'pair' || kind === 'ladder' || kind === 'duel'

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
/** A video that the main screen plays: one of YouTube, online, or a file of the server. */
interface Filmed extends Common {
  /** Its eleven characters. Kept beside `media` when a file takes its place. */
  youtube?: string
  /** In the media folder of the pack. It is the one played when both are there. */
  media?: string
  /** In seconds; a share of the video by default, except in a witness question, which always says it. */
  start?: number
}
export const filmed = (question: { type: string } | undefined): question is ClipQuestion | YearQuestion | WitnessQuestion =>
  question?.type === 'clip' || question?.type === 'year' || question?.type === 'witness'
/** Film clips: what the video comes from. */
export interface ClipQuestion extends Filmed {
  type: 'clip'
  answer: string
  accept?: string[]
  /** Taken from the other clips of the theme when absent. */
  wrong?: string[]
  artist?: undefined
  acceptArtist?: undefined
}
/** The year in which a song came out. */
export interface YearQuestion extends Filmed {
  type: 'year'
  answer: number
  /** Gap worth all the points, in years; the one of the rules by default. */
  tolerance?: number
}
/** What happens next: the scene stops at its best moment, and the rest is shown before the answer. */
export interface WitnessQuestion extends Filmed {
  type: 'witness'
  start: number
  /** Where the scene stops, then where its continuation ends: seconds of the video, like `start`. */
  cut: number
  end: number
  answer: string
  wrong: string[]
}
export const clues = ['screenshot', 'artwork', 'logo', 'music', 'sound'] as const
/** `picture`: a hidden picture, shown clear in *choose your risk*; in no pack. */
export type Clue = (typeof clues)[number] | 'picture'
/** Which video game: a clear picture, a logo that gets clearer, or a sound. One source, as `shows` wants. */
export interface GameQuestion extends Common {
  type: 'game'
  shows: Clue
  answer: string
  accept?: string[]
  /** Taken from the other games when absent. */
  wrong?: string[]
  artist?: undefined
  acceptArtist?: undefined
  /** A picture: on one of the hosts of `pictures.ts`, or in the media folder of the pack. */
  url?: string
  file?: string
  credit?: string
  /** A sound: a track of Deezer, or a file of the media folder. */
  deezer?: number
  media?: string
  /** In seconds. */
  start?: number
}
export const isSound = (clue: Clue | undefined) => clue === 'music' || clue === 'sound'
/** Known by its title, that the choices offer among others. */
export type TitledQuestion = AudioQuestion | ClipQuestion | GameQuestion
export const titled = (question: Playable): question is TitledQuestion =>
  question.type === 'audio' || question.type === 'clip' || question.type === 'game'
/** Those of the kinds that are played: `isPlayed`. */
export type PlayedQuestion = TitledQuestion | YearQuestion | WitnessQuestion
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
  /** Set by the server, which has the file of a poster: its title can be read on it. */
  poster?: true
  effect?: 'blur' | 'silhouette' | 'brand'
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
  | ClipQuestion
  | YearQuestion
  | WitnessQuestion
  | ListQuestion
  | PairQuestion
  | ChainQuestion
  | PictureQuestion
  | GameQuestion
/** Drawn by the server: in no pack, and without a theme. */
export interface SudokuQuestion extends Sudoku {
  type: 'sudoku'
  key: string
  text: string
  explanation?: undefined
  /** As a mini-game: absent from a round of sudokus. */
  mini?: true
}
/** "Categories": drawn by the server too. */
export interface LettersQuestion {
  type: 'letters'
  key: string
  text: string
  letter: string
  categories: Category[]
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
/** The other mini-games. */
export interface MiniQuestion extends Puzzle {
  type: 'mini'
  key: string
  text: string
  explanation?: undefined
}
export type Playable = Question | SudokuQuestion | LettersQuestion | FlagQuestion | MiniQuestion
export const typeOf: Record<Kind, Playable['type']> = {
  risk: 'choice',
  truefalse: 'truefalse',
  hints: 'hints',
  estimate: 'estimate',
  timeline: 'order',
  music: 'audio',
  film: 'clip',
  year: 'year',
  witness: 'witness',
  list: 'list',
  pair: 'pair',
  chain: 'chain',
  picture: 'picture',
  videogame: 'game',
  flags: 'flag',
  sudoku: 'sudoku',
  letters: 'letters',
  ladder: 'choice',
}

export interface Settings {
  lang: Lang
  difficulty: Difficulty
  rounds: number
  kinds: Kind[]
  themes: string[]
  /** The sub-themes switched off, as `theme/sub-theme`: none in older games. */
  without?: string[]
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
  /** Seconds after each question and after each round, when they are not those of the rules. */
  breaks?: { reveal?: number; ranking?: number }
  /** Mini-games between the rounds. Absent: none, as in older games. */
  games?: boolean
  /** The last side of a ranking can ask for a duel. Absent: no, as in older games. */
  duels?: boolean
  /** Bonus tokens, to place on a round. Absent: none, as in older games. */
  tokens?: boolean
  /** One round shares its points between those who are right. Absent: none, as in older games. */
  pot?: boolean
  /** A picture uncovered from one ranking to the next. Absent: none, as in older games. */
  star?: boolean
  /** What questions may have besides their text. Absent: everything, as in older games. */
  media?: Medium[]
  /** Some of these questions come in the other rounds too. Absent: no, as in older games. */
  guests?: boolean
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
  /** One per category, in their order; empty for none. */
  | { mode: 'words'; words: string[] }
  /** Rising ladder: leaves it with the points reached. */
  | { mode: 'stop' }
  /** Mini-game: what was answered, item by item, up to where the player got. */
  | { mode: 'mini'; play: number[] }
  | { mode: 'pass' }

export const lifelines = ['fifty', 'room', 'peek'] as const
export type Lifeline = (typeof lifelines)[number]
/** Rising ladder. `target`: the side whose answer is looked at. */
export type Use = { do: 'fifty' | 'room' } | { do: 'peek'; target: string }

export const attacks = ['steal', 'block'] as const
/** What a side does to the next question. */
export type Purchase =
  | { do: 'double' }
  | { do: (typeof attacks)[number]; target: string }
export type Action = Purchase['do']
export const actions = ['double', ...attacks] as const

/** `partial`: a part of the points, in the rounds where every answer scores a little. */
export type Verdict = 'right' | 'close' | 'partial' | 'wrong' | 'none'
