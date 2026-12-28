export const kinds = ['risk', 'truefalse', 'hints'] as const
export type Kind = (typeof kinds)[number]
export type Engine = 'choice' | 'reveal'
export const engineOf: Record<Kind, Engine> = {
  risk: 'choice',
  truefalse: 'choice',
  hints: 'reveal',
}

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
export type Question = ChoiceQuestion | TrueFalseQuestion | HintsQuestion
export const typeOf: Record<Kind, Question['type']> = {
  risk: 'choice',
  truefalse: 'truefalse',
  hints: 'hints',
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
  | { mode: 'pass' }

export const attacks = ['steal', 'block'] as const
/** What a team buys for the next question; the price is the one it was shown. */
export type Purchase =
  | { do: 'double'; price: number }
  | { do: (typeof attacks)[number]; target: string; price: number }
export type Action = Purchase['do']

export type Verdict = 'right' | 'close' | 'wrong' | 'none'
