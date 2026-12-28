import type { Answer, Kind, Lang, Settings, Verdict } from './types.ts'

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
  theme: string
  text: string
  limit: number
  choices?: string[]
  /** Positions of the two choices kept when the player asks for two. */
  two?: number[]
  typed?: boolean
  hints?: string[]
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

export interface CommonView {
  code: string
  lang: Lang
  phase: Phase
  /** Server time at which the phase ends; null when somebody decides. */
  endsAt: number | null
  /** Server time from which answers are open. */
  openAt: number | null
  paused: { resumeAt: number | null; auto: boolean } | null
  players: number
  /** Null when the game has no teams, and on phones once it has started. */
  teams: TeamView[] | null
  round: { index: number; total: number; kind: Kind; theme: string; double: boolean } | null
  progress: { index: number; total: number } | null
  question: QuestionView | null
  /** Set only once the question is closed. */
  solution: { answer: string | boolean; explanation?: string } | null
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
    /** What the score of the side changed by. */
    points: number
    claim: 'possible' | 'sent' | 'accepted' | null
    /** How each team-mate did; empty for a lone player. */
    mates: { nick: string; verdict: Verdict }[]
  } | null
  podium: Standing[] | null
}

export interface Spread {
  choices: { label: string | boolean; count: number; right: boolean }[]
  typed: { text: string; count: number; right: boolean }[]
  silent: number
}

export interface Claim {
  id: number
  nick: string
  text: string
  question: string
  answer: string
}

export interface HostView extends CommonView {
  role: 'host'
  settings: Settings
  standings: Standing[]
  people: { id: string; nick: string; team: string | null; here: boolean }[]
  answered: number
  expected: number
  spread: Spread | null
  claims: Claim[]
  /** Text of the question that "Flag previous" targets, and whether it is done. */
  flag: { text: string; done: boolean } | null
}

export type View = PlayerView | HostView

export type ErrorCode =
  | 'no-game'
  | 'bad-token'
  | 'bad-key'
  | 'bad-recovery'
  | 'nick-taken'
  | 'nick-invalid'
  | 'full'
  | 'team-taken'
  | 'team-invalid'
  | 'team-full'
  | 'slow-down'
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
  | { do: 'claim'; id: number; accept: boolean }

export type ClientMessage =
  | { type: 'hello'; role: 'host'; code: string; token: string }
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
  | { type: 'admin'; action: AdminAction }

export type ServerMessage =
  | { type: 'pong'; at: number; now: number }
  /** The game exists, the phone must join. */
  | { type: 'welcome'; code: string; started: boolean }
  | { type: 'joined'; key: string }
  | { type: 'prepare'; question: QuestionView }
  | { type: 'view'; view: View }
  | { type: 'error'; code: ErrorCode }
