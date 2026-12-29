import type { Action, Answer, Kind, Lang, Purchase, Settings, Verdict } from './types.ts'

export type Phase =
  | 'lobby'
  | 'intro'
  | 'loading'
  | 'reading'
  | 'question'
  | 'holding'
  | 'reveal'
  | 'ranking'
  | 'podium'
  | 'closed'

/** A question as a screen may see it before it closes: never says which answer is right. */
export interface QuestionView {
  id: number
  kind: Kind
  /** Null for a sudoku. */
  theme: string | null
  text: string
  limit: number
  choices?: string[]
  /** Positions of the two choices kept when the player asks for two. */
  two?: number[]
  typed?: boolean
  hints?: string[]
  /** Estimate. */
  unit?: string
  clue?: string
  /** Timeline: the items, shuffled once for everybody. */
  items?: string[]
  direction?: string
  /** Sudoku: zero in the cells to fill. */
  givens?: number[]
}

/** What is right, once the question is closed. */
export interface Solution {
  /** Absent from a timeline and a sudoku. */
  answer?: string | boolean | number
  /** Timeline: in the right order. */
  items?: { label: string; value: string }[]
  /** Sudoku. */
  grid?: number[]
  explanation?: string
}

export interface TeamView {
  id: string
  name: string
  /** Number of its colour and symbol. */
  badge: number
  members: string[]
}

/** A line of the ranking: a team, or a player who plays alone. */
export interface Standing {
  id: string
  name: string
  team: TeamView | null
  score: number
  rank: number
  here: boolean
}

export interface ThemeChoice {
  /** The side that chooses: any member of a team may. */
  chooser: string | null
  options: string[]
  chosen: string | null
  endsAt: number
}

/** An action once its question is revealed. */
export interface ActionView {
  do: Action
  team: TeamView
  target: TeamView | null
  free: boolean
  /** Less than the price when the score has been corrected since. */
  paid: number
  /** What it moved: zero when it is lost. */
  points: number
}

/** What a team can buy for the next question. */
export interface Offer {
  price: number
  free: boolean
  /** False when the team cannot pay. */
  possible: boolean
  /** The teams ahead, the best one first. */
  targets: TeamView[]
}

export interface BoughtView {
  do: Action
  target: TeamView | null
  price: number
  free: boolean
  /** Nickname of the buyer. */
  by: string
}

/** What the rules shown to the players depend on. */
export type Options = Pick<Settings, 'kinds' | 'teams' | 'actions' | 'lastDouble'>

export interface CommonView {
  code: string
  lang: Lang
  options: Options
  phase: Phase
  /** Server time at which the phase ends; null when somebody decides. */
  endsAt: number | null
  /** Server time from which answers are open. */
  openAt: number | null
  paused: { resumeAt: number | null; auto: boolean } | null
  players: number
  /** Null when the game has no teams, and on phones once it has started. */
  teams: TeamView[] | null
  round: { index: number; total: number; kind: Kind; theme: string | null; double: boolean } | null
  progress: { index: number; total: number } | null
  question: QuestionView | null
  /** Set only once the question is closed. */
  solution: Solution | null
  /** Set only at the reveal: nobody is told of an action before. */
  actions: ActionView[] | null
  nextKind: Kind | null
  themeChoice: ThemeChoice | null
}

export interface Me {
  id: string
  nick: string
  /** Identifier of the player's line in the ranking. */
  side: string
  team: TeamView | null
  /** Score and rank of the side. */
  score: number
  rank: number
  recovery: string
}

export interface PlayerView extends CommonView {
  role: 'player'
  me: Me
  /** False when the player arrived while the question was running. */
  playing: boolean
  answer: Answer | null
  result: {
    verdict: Verdict
    /** What the score of the side changed by, actions included. */
    points: number
    /** The part of the gain of the side that speed brought. */
    bonus: number
    /** Of the player's own answer, as the server counted it; null without an answer. */
    seconds: number | null
    /** Whether this player has flagged the question. */
    flagged: boolean
    /** "I was right": a trace for the review file, never points. */
    claim: 'possible' | 'sent' | null
    /** How each team-mate did; empty for a lone player. */
    mates: { nick: string; verdict: Verdict }[]
  } | null
  offer: Offer | null
  /** The action of the team for the question to come: its own phones only. */
  bought: BoughtView | null
  /** The next action of the team costs nothing. */
  freeAction: boolean
  podium: Standing[] | null
}

export interface Spread {
  choices: { label: string | boolean; count: number; right: boolean }[]
  typed: { text: string; count: number; right: boolean }[]
  /** Estimate: the best answers, the closest first. */
  closest: { nick: string; value: number }[]
  /** Timeline: how many players put each item at its place, in the right order. */
  placed: number[]
  /** Sudoku: how many players solved it; null otherwise. */
  finished: number | null
  silent: number
}

export interface HostView extends CommonView {
  role: 'host'
  settings: Settings
  standings: Standing[]
  people: { id: string; nick: string; team: string | null; here: boolean }[]
  answered: number
  expected: number
  spread: Spread | null
  /** Text of the question that "Flag previous" targets, and whether it is done. */
  flag: { text: string; done: boolean } | null
}

export type View = PlayerView | HostView

export type ErrorCode =
  | 'no-game'
  | 'not-admin'
  | 'bad-key'
  | 'bad-recovery'
  | 'nick-taken'
  | 'nick-invalid'
  | 'full'
  | 'team-taken'
  | 'team-invalid'
  | 'team-full'
  | 'action-refused'
  | 'target-taken'
  | 'removed'

export type FlagReason = 'wrong' | 'ambiguous' | 'wording' | 'hard' | 'other'

export type AdminAction =
  | { do: 'start' | 'pause' | 'resume' | 'next' | 'skip' | 'stop' | 'close' }
  | { do: 'flag'; reason?: FlagReason }
  /** `id`: a player or a team. */
  | { do: 'adjust'; id: string; by: number }
  | { do: 'rename'; id: string; name: string }
  | { do: 'remove'; player: string }
  | { do: 'move'; player: string; team: string | null }

export type ClientMessage =
  | { type: 'hello'; role: 'host'; code: string; key: string }
  | { type: 'hello'; role: 'player'; code: string; key?: string }
  | { type: 'join'; nick: string }
  | { type: 'recover'; recovery: string }
  | { type: 'ping'; at: number }
  | { type: 'visible'; visible: boolean }
  | { type: 'ready'; question: number }
  | { type: 'answer'; question: number; answer: Answer; seconds: number }
  | { type: 'theme'; theme: string }
  | { type: 'team'; do: 'create'; name: string }
  | { type: 'team'; do: 'join'; team: string }
  | { type: 'team'; do: 'leave' }
  | { type: 'claim' }
  | { type: 'flag'; reason?: FlagReason }
  | ({ type: 'action' } & Purchase)
  | { type: 'admin'; action: AdminAction }

export type ServerMessage =
  | { type: 'pong'; at: number; now: number }
  /** The game exists, the phone must join. */
  | { type: 'welcome'; code: string; started: boolean; options: Options }
  | { type: 'joined'; key: string }
  | { type: 'prepare'; question: QuestionView }
  | { type: 'view'; view: View }
  | { type: 'error'; code: ErrorCode }
