import type { Ballot, Poll } from './ballot.ts'
import type { MiniGame, MiniItem } from './minigames.ts'
import type {
  Action,
  Answer,
  Clue,
  Interlude,
  Kind,
  Lang,
  Lifeline,
  Purchase,
  Settings,
  Use,
  Verdict,
} from './types.ts'

export type Phase =
  | 'lobby'
  /** The programme of the game, before its first round. */
  | 'plan'
  | 'intro'
  | 'loading'
  | 'reading'
  | 'question'
  | 'holding'
  /** "Categories": the players judge the unknown words. */
  | 'vote'
  /** What happens next: the main screen shows it, before the answer. */
  | 'sequel'
  | 'reveal'
  | 'ranking'
  /** The mystery star, whole. */
  | 'star'
  | 'podium'
  | 'closed'

/** A question as a screen may see it before it closes: never says which answer is right. */
export interface QuestionView {
  id: number
  kind: Kind | Interlude
  /** Its own when the round draws from every theme, and in a duel. Null for a rising ladder and a mini-game. */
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
  /** Chain of memory: its questions, and how many seconds each one is shown before the answers open. */
  steps?: string[]
  each?: number
  /** Sudoku: zero in the cells to fill. */
  givens?: number[]
  /** "Categories": their names, in the language of the game. */
  letter?: string
  categories?: string[]
  /** The other mini-games: what there is to do, one item after the other. */
  puzzle?: MiniItem[]
  /** Blind test: the artist is asked too. */
  song?: boolean
  /** Which video game: what the main screen has. */
  shows?: Clue
  /** Flags: the address of the one that the question shows, and those of the choices. */
  flag?: string
  flags?: string[]
  /** The choices are the flags: their names come at the reveal. */
  pick?: boolean
}

/** Hidden picture: only for the main screen, since it gives the answer away. */
export interface PictureView {
  /** Of its question. */
  id: number
  /** Null: the server must be asked for it, with the key of the game. */
  url: string | null
  effect: 'blur' | 'silhouette' | 'brand' | 'logo' | 'none'
}

/** Blind test and clips: where the main screen finds the next excerpt. It gives the answer away. */
export interface TrackView {
  /** Of its question. */
  id: number
  from: 'server' | 'deezer' | 'local' | 'youtube' | 'video'
  /** The number at Deezer, the video at YouTube, or the path in the folder of the admin; null: the server has it. */
  ref: string | null
  /** In seconds; null: for the main screen to choose. */
  start: number | null
  /** What happens next: seconds until the cut, then those of the continuation. */
  length?: number
  sequel?: number
}

/** What is right, once the question is closed. */
export interface Solution {
  /** Absent from a timeline, a list, a chain, a sudoku and "categories". */
  answer?: string | boolean | number
  /** Timeline: in the right order. */
  items?: { label: string; value: string }[]
  /** Avoid the intruder. */
  intruder?: string
  /** Chain of memory. */
  steps?: { text: string; answer: string }[]
  /** Sudoku. */
  grid?: number[]
  /** The other mini-games: for each item, what was to answer. */
  play?: number[][]
  explanation?: string
  /** Hidden picture: its author and its licence. */
  credit?: string
}

export interface TeamView {
  id: string
  name: string
  /** Number of its colour and symbol. */
  badge: number
  members: string[]
}

/** Who acts or is attacked: a team, or a lone player, who has neither a badge nor members. */
export type SideView = Omit<TeamView, 'badge'> & { badge: number | null }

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
}

/** Before it, when the next round has no theme to choose: which one comes now, the planned one first. */
export interface RoundChoice {
  chooser: string
  options: Kind[]
  chosen: Kind | null
}

/** What the last side of a ranking can still do. */
export type Advantage = 'round' | 'theme' | 'duel' | 'actions'

/** An action once its question is revealed. */
export interface ActionView {
  do: Action
  /** Who has used it, a lone player too. */
  team: SideView
  target: SideView | null
  /** Not an action, but what a duel doubles. */
  duel?: true
  /** In the games that date from when actions had a price, what this one has cost. */
  paid?: number
  /** What it moved: zero when it is lost. */
  points: number
}

/** What a side can do for the next question. */
export interface Offer {
  /**
   * `left`: how many times each one can be used. `why` it is not possible: already used, nobody ahead, or
   * the next gain already doubled by a duel; null when it is.
   */
  actions: Record<Action, { left: number; why: 'used' | 'first' | 'duel' | null }>
  /** The sides just ahead, the best one first. */
  targets: SideView[]
}

/** The name dates from when actions had a price. */
export interface BoughtView {
  do: Action
  target: SideView | null
  /** Nickname of who tapped. */
  by: string
}

/** How a side left the rising ladder. */
export type Left = 'stopped' | 'wrong' | 'top'

/** Rising ladder: what everybody may know. */
export interface LadderView {
  /** Points of each question, doubled in a doubled round. */
  points: number[]
  safe: number[]
  /** Position of the running or revealed question. */
  step: number
  /** How many sides are still climbing. */
  climbing: number
  /** For a right answer in the audience. */
  audience: number
}

/** Rising ladder: what a side knows of its own climb. */
export interface ClimbView {
  /** `audience`: arrived after the start of the round. */
  left: Left | 'audience' | null
  /** It has just left, at the revealed question. */
  leftNow: boolean
  /** Points it would keep by stopping now, or has kept. */
  now: number
  /** Points it would have after a right answer, then after a wrong one. */
  ifRight: number
  ifWrong: number
  lifelines: { do: Lifeline; used: boolean; possible: boolean }[]
  /** Whom to peek at; only for who can. */
  targets: { id: string; name: string; badge: number | null }[]
  /** 50:50: the two choices left. */
  two: number[] | null
  /** Ask the room: answers by choice, out of how many players. */
  room: { counts: number[]; total: number } | null
  /** A choice, a stop, silence, or not known yet. */
  peek: { name: string; saw: number | 'stops' | 'silent' | 'waiting' } | null
  /** The 50:50 has removed what this player had voted for: they can vote again. */
  again: boolean
}

/** The bonus tokens of a side: on its own phones only. */
/** Mystery star: nothing here says who it is before `result`. */
export interface StarView {
  /** The number under which the main screen asks for the picture. */
  id: number
  text: string
  /** The tiles that are gone, from 0. */
  open: number[]
  /** What it is worth at this ranking. */
  points: number
  /** Once it is shown. `by`: nobody when it was not found. */
  result: { answer: string; credit: string | null; by: SideView[]; points: number } | null
  /** Main screen: how many sides have proposed a name. */
  named?: number
  /** Phones: the name proposed by the side at this ranking; just after it, one that was wrong. `by`: null for a lone player. */
  mine?: { text: string; by: string | null; wrong: boolean } | null
}

export interface TokenView {
  left: number
  /** One can be placed or taken back, now. */
  open: boolean
  /** Nickname of who has placed one on the running round. */
  by: string | null
  /** This phone can take it back. */
  own: boolean
  /** The one of this round has been given back. */
  back: boolean
}

/** What the rules shown to the players depend on. */
export type Options = Pick<
  Settings,
  'kinds' | 'teams' | 'actions' | 'lastDouble' | 'mixed' | 'games' | 'duels' | 'tokens' | 'pot' | 'star'
> & {
  /** Kinds that are not among these, whose questions come in other rounds. */
  guests?: Kind[]
}

/** Somebody named in the summary of the game: a player, or a side. */
export interface Named {
  name: string
  /** Of their team, or of the side itself. */
  badge: number | null
}

export type Award =
  | { for: 'fastest'; who: Named[]; seconds: number }
  | { for: 'accurate'; who: Named[]; share: number; answers: number }
  | { for: 'streak'; who: Named[]; count: number }
  | { for: 'comeback'; who: Named[]; from: number; to: number }
  | { for: 'action'; action: ActionView }

/** The hardest or the easiest question: how many found it, out of the phones that were there. */
export interface Remarkable {
  text: string
  answer: string | boolean
  found: number
  asked: number
}

/** The summary of the game, on the main screen. */
export interface Recap {
  questions: number
  answers: number
  /** Of right answers; null when no round tells right from wrong. */
  share: number | null
  duels: number
  awards: Award[]
  /** The best performing member of the first teams. */
  best: { team: Named; nicks: string[]; right: number }[]
  hardest: Remarkable | null
  easiest: Remarkable | null
  /** The scores of the first sides after each round; `rounds` starts at 0, before the first one. */
  curve: { rounds: number[]; lines: (Named & { id: string; scores: (number | null)[] })[] } | null
}

export interface Mate {
  nick: string
  right: number
  average: number | null
  /** How many times their answer was the one that counted for the team. */
  counted: number
  best: boolean
}

/** The summary of the game, on a phone: what concerns its player and its side. */
export interface PlayerRecap {
  right: number
  partial: number
  missed: number
  silent: number
  /** Time of the right answers, in seconds. */
  average: number | null
  streak: number
  bestKind: Kind | null
  bestQuestion: { text: string; points: number } | null
  /** `token`: played with a bonus token. `pot`: the points were shared. */
  rounds: { index: number; kind: Kind; theme: string | null; points: number; token?: true; pot?: true }[]
  /** Who the mystery star was, and what the side won with it, apart from its rounds. */
  star?: { answer: string; points: number }
  /** Of the side; null when it has played none. `nobody`: neither was right. */
  duels: { won: number; lost: number; nobody: number } | null
  /** Null for a player alone. */
  team: { mates: Mate[] } | null
  /** Used or suffered by the side. */
  actions: ActionView[]
}

/** The last side of a ranking against one ahead, once the duel is asked for. */
export interface DuelView {
  challenger: SideView
  opponent: SideView
  /** Among which the challenger chooses; empty until the intro. */
  options: string[]
  /** Null until it is chosen. */
  theme: string | null
  /** Only at the reveal; null: neither was right. */
  winner?: 'challenger' | 'opponent' | null
  /** A right answer of another side, if there is any, doubles its next gain: not when only a ladder is left. */
  doubles: boolean
  /** Only at the reveal: whose next gain is doubled. */
  doubled?: SideView[]
  /** Who has answered the running question, never what: for the main screen only. */
  answered?: { challenger: boolean; opponent: boolean }
}

/** A step of the game: a round, or the mini-game that comes before that round. Both from 0. */
export type PlanStep = { round: number; kind: Kind; game?: never } | { round: number; game: MiniGame; kind?: never }

/** During a break: how many of the connected players have said that they are ready. */
export interface ReadyView {
  /** Changes with the page: a tap meant for the one before counts for nothing. */
  page: number
  count: number
  total: number
}

/** Something that is not a round, nor a duel: a mini-game. */
export interface InterludeView {
  kind: Exclude<Interlude, 'duel'>
  game: MiniGame
}

/** How far each side is in a mini-game, the first ones only. */
export interface Race {
  /** What there is to answer. */
  total: number
  sides: (Named & {
    /** Answers given, right or not; once revealed, right ones only. */
    done: number
    /** Null until the reveal. */
    points: number | null
  })[]
}

export interface CommonView {
  code: string
  lang: Lang
  options: Options
  phase: Phase
  /** Server time at which the phase ends; null when somebody decides. */
  endsAt: number | null
  /** Server time from which answers are open. */
  openAt: number | null
  /** `music`: the main screen does not say whether it has the next excerpt, or the next picture. */
  paused: { resumeAt: number | null; auto: boolean; music?: true } | null
  players: number
  /** Null when the game has no teams, and on phones once it has started. */
  teams: TeamView[] | null
  round: {
    index: number
    total: number
    kind: Kind
    theme: string | null
    double: boolean
    /** This one, that one or both: the two options of the whole round. */
    options?: string[]
    /** The points of each of its questions are shared. */
    pot: boolean
  } | null
  star: StarView | null
  /** Shared pot, at the reveal: between how many sides, and what each one has before a token or an action. */
  shared: { sides: number; points: number } | null
  /** Null too during an interlude. */
  progress: { index: number; total: number } | null
  /** What is being played in the place of a question of the round. */
  interlude: InterludeView | null
  /** What comes before the next round. */
  nextInterlude: InterludeView | null
  /** Asked for, at the ranking, then being played in the place of a question. */
  duel: DuelView | null
  /** A duel comes, or may come, before the next question: actions do not apply to it. */
  duelAhead: boolean
  question: QuestionView | null
  /** The kind of the question that is about to come: it may wait for a music, a picture or a video. */
  loads: Kind | Interlude | null
  /** Set only once the question is closed. */
  solution: Solution | null
  /**
   * Set only at the reveal: nobody is told of an action before. When there are many, a phone only gets
   * those that concern it.
   */
  actions: ActionView[] | null
  ladder: LadderView | null
  nextKind: Kind | null
  themeChoice: ThemeChoice | null
  roundChoice: RoundChoice | null
  /** At a ranking; null when nobody is last. */
  last: { side: SideView; can: Advantage[] } | null
  /** The steps of the game: on its own page, then on the main screen at each ranking. */
  plan: PlanStep[] | null
  /** Null outside of a break, where there is something to wait for. */
  ready: ReadyView | null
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

/** What a team-mate has done with the running question. */
export interface MateView {
  nick: string
  did: 'waiting' | 'passed' | 'answered'
  /** In clear; null for an order, a list, a chain, a grid, five words or a mini-game, too long to be told. */
  answer: Answer | null
}

/** "Categories", on a phone during the vote. */
export interface VoteView {
  /** The words that this player judges: nothing says whose they are. */
  words: { id: number; category: string; text: string; said: boolean | null }[]
  /** Those of their side, that the others judge. */
  own: { category: string; text: string }[]
  /** Nothing is waited for from this player any more. */
  done: boolean
}

/** "Categories", at the reveal: what became of a word of this player; `empty`: nothing written. */
export interface OwnWord {
  text: string
  state: 'accepted' | 'refused' | 'misfit' | 'empty'
  /** Alone: in a team, only the best word of each category counts. */
  points: number
}

/** "Categories", on the main screen: the words of a category that are being judged. */
export interface DoubtView {
  category: string
  words: string[]
  /** How many others. */
  more: number
}

/** The same, at the reveal. */
export interface FoundView {
  category: string
  words: { text: string; points: number; nicks: string[]; more: number }[]
  more: number
  refused: string[]
  moreRefused: number
}

export interface PlayerView extends CommonView {
  role: 'player'
  me: Me
  /** This player has said that they are ready, on this page. */
  isReady: boolean
  /** False when the player arrived while the question was running. */
  playing: boolean
  /** The player's own, whatever the team has decided. */
  answer: Answer | null
  /** Only for the member of a team who has answered: before, one would copy. */
  mates: MateView[] | null
  /** "Categories", during the vote only; without a word when this player has nothing to judge. */
  vote: VoteView | null
  result: {
    /** Of the side, in the rounds where a team votes. */
    verdict: Verdict
    /** What the team has answered, there; null when it has said nothing. Absent elsewhere. */
    decided?: Answer | null
    /** What the score of the side changed by, actions included. */
    points: number
    /** The part of the gain of the side that speed brought. */
    bonus: number
    /** Of the player's own answer, as the server counted it; null without an answer. */
    seconds: number | null
    /** Chain of memory: which of the player's own answers were right at their place. */
    places?: boolean[]
    /** Whether this player has flagged the question. */
    flagged: boolean
    /** How each team-mate did; empty for a lone player. */
    mates: { nick: string; verdict: Verdict }[]
    /** "Categories": by category; null without an answer. */
    words: OwnWord[] | null
  } | null
  offer: Offer | null
  /** The action of the side for the question to come: its own phones only. */
  bought: BoughtView | null
  /** The side was the last of a ranking, and has actions again. */
  freeAction: boolean
  /**
   * A duel doubles the next gain of the side, until that question is over. `back`: the *double* that it had
   * used for it is given back. `later`: not before the end of a rising ladder.
   */
  doubled: { back: boolean; later: boolean } | null
  /** Whom the side can challenge, now, the best one first; null when it cannot. */
  rivals: SideView[] | null
  /** Null without bonus tokens. */
  token: TokenView | null
  climb: ClimbView | null
  podium: Standing[] | null
  recap: PlayerRecap | null
}

export interface Spread {
  choices: { label: string | boolean; count: number; right: boolean }[]
  typed: { text: string; count: number; right: boolean }[]
  /** Estimate: the best answers, the closest first. */
  closest: { nick: string; value: number }[]
  /**
   * Timeline: how many players put each item at its place, in the right order. Chain of memory: how many
   * had each answer.
   */
  placed: number[]
  /** Sudoku: how many players solved it; null otherwise. */
  finished: number | null
  silent: number
}

export interface HostView extends CommonView {
  role: 'host'
  settings: Settings
  standings: Standing[]
  people: { id: string; nick: string; team: string | null; here: boolean; ready: boolean }[]
  /** During a vote: how many have finished, out of those who vote. */
  answered: number
  expected: number
  /** "Categories": the words during the vote, then what became of them. */
  doubts: DoubtView[] | null
  /** The same vote: the nicknames of those who are waited for. */
  voting: string[] | null
  found: FoundView[] | null
  spread: Spread | null
  race: Race | null
  /** The difficulty has just changed, for the questions to come. */
  shift: 'up' | 'down' | null
  /** True or false: what each team has answered at the revealed question. */
  decided: { name: string; badge: number; answer: string | boolean; right: boolean }[]
  /** Who has placed a bonus token on the round: at its first reveal only. */
  tokens: SideView[]
  /** Rising ladder: who left it at the revealed question. */
  fallen: { name: string; badge: number | null; left: Left; points: number }[]
  /** Of the running question, or of the next one as soon as it is known. */
  track: TrackView | null
  /** Likewise, for a hidden picture. */
  picture: PictureView | null
  /** The one of the revealed question. */
  revealed: PictureView | null
  /** False when nothing can be played with what the game has: a folder of music is missing. */
  startable: boolean
  /** Text of the question that "Flag previous" targets, and whether it is done. */
  flag: { text: string; done: boolean } | null
  recap: Recap | null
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
  | 'duel-refused'
  | 'token-refused'
  | 'star-refused'
  | 'lifeline-refused'
  | 'removed'

export type FlagReason = 'wrong' | 'ambiguous' | 'wording' | 'hard' | 'other'

export type AdminAction =
  | { do: 'start' | 'pause' | 'resume' | 'next' | 'skip' | 'stop' | 'close' }
  | { do: 'flag'; reason?: FlagReason }
  /** The two breaks, in seconds, the running one included. */
  | { do: 'breaks'; reveal: number; ranking: number }
  /** `id`: a player or a team. */
  | { do: 'adjust'; id: string; by: number }
  | { do: 'rename'; id: string; name: string }
  | { do: 'remove'; player: string }
  | { do: 'move'; player: string; team: string | null }

/** What a phone can do when it is asked to vibrate; `off`: its player does not want it. */
export const vibrates = ['on', 'off', 'never'] as const
export type Vibrates = (typeof vibrates)[number]
/**
 * `vibration`: whether the browser has accepted to vibrate; `keyboard`: whether the keyboard has come, after it
 * was missing under a field.
 */
export const notices = ['vibration', 'keyboard'] as const
export type Notice = (typeof notices)[number]

export type ClientMessage =
  | { type: 'hello'; role: 'host'; code: string; key: string }
  | { type: 'hello'; role: 'player'; code: string; key?: string }
  | { type: 'join'; nick: string }
  | { type: 'recover'; recovery: string }
  | { type: 'ping'; at: number }
  | { type: 'visible'; visible: boolean }
  | { type: 'ready'; question: number }
  /** "I'm ready", or not any more, for the page of that number. */
  | { type: 'go'; page: number; on: boolean }
  | { type: 'answer'; question: number; answer: Answer; seconds: number }
  /** "Categories": is that word valid? */
  | { type: 'vote'; question: number; word: number; ok: boolean }
  /** The same: this player has finished, whatever is left to judge. */
  | { type: 'voted'; question: number }
  /** Mini-game: how many answers the player has given so far. */
  | { type: 'progress'; question: number; done: number }
  | { type: 'theme'; theme: string }
  | { type: 'round'; kind: Kind }
  | { type: 'duel'; do: 'ask'; target: string }
  | { type: 'duel'; do: 'theme'; theme: string }
  /** Places a bonus token on the round, or takes it back. */
  | { type: 'token'; on: boolean }
  /** Who the mystery star is, for this ranking. */
  | { type: 'star'; text: string }
  | { type: 'team'; do: 'create'; name: string }
  | { type: 'team'; do: 'join'; team: string }
  | { type: 'team'; do: 'leave' }
  | { type: 'flag'; reason?: FlagReason }
  | ({ type: 'action' } & Purchase)
  | ({ type: 'lifeline'; question: number } & Use)
  /** The main screen has loaded the excerpt or the picture of a question, or cannot. */
  | {
      type: 'track'
      question: number
      ok: boolean
      /** Seconds from the beginning of the video to its excerpt. */
      start?: number
    }
  /** For the journal only: what this phone is, then what only it can see. */
  | { type: 'device'; browser: string; system: string; vibrates: Vibrates }
  | { type: 'notice'; of: Notice; ok: boolean }
  | { type: 'admin'; action: AdminAction }
  /** Tier list: the main screen opens its votes, or opens them again. */
  | { type: 'hello'; role: 'main'; code: string; key: string }
  /** `key`: drawn by the browser, the same after a reload. */
  | { type: 'hello'; role: 'voter'; code: string; key: string }
  /** What is voted on, from the main screen. */
  | { type: 'poll'; poll: Poll | null }
  /** The votes already given decide, or the host does with `choice`. */
  | { type: 'decide'; poll: number; choice?: number }
  | { type: 'choose'; poll: number; choice: number }

export type ServerMessage =
  | { type: 'pong'; at: number; now: number }
  /** The game exists, the phone must join. */
  | { type: 'welcome'; code: string; started: boolean; options: Options }
  | { type: 'joined'; key: string }
  | { type: 'prepare'; question: QuestionView }
  | { type: 'view'; view: View }
  | { type: 'ballot'; ballot: Ballot }
  | { type: 'error'; code: ErrorCode }
