import type { Planned } from '../shared/interludes.ts'
import type {
  ActionView,
  AdminAction,
  Advantage,
  BoughtView,
  ClimbView,
  CommonView,
  DuelView,
  ErrorCode,
  FlagReason,
  HostView,
  LadderView,
  MateView,
  Offer,
  Options,
  Phase,
  PictureView,
  PlanStep,
  PlayerView,
  QuestionView,
  Race,
  ReadyView,
  SideView,
  Solution,
  Spread,
  Standing,
  TeamView,
  StarView,
  TokenView,
  TrackView,
} from '../shared/messages.ts'
import { chainLength, chainTimes, judgeSteps } from '../shared/chain.ts'
import { pairChoices } from '../shared/pair.ts'
import { categoryNames, perLetter } from '../shared/letters.ts'
import { canCome, guestKinds, guestsIn, hosts, isOn, kindIn } from '../shared/media.ts'
import { playFits, readMini } from '../shared/minigames.ts'
import { levelsOf, planKinds, sizeOf } from '../shared/plan.ts'
import { breaksOf, planTime, readingOf, rewind, type Rules } from '../shared/rules.ts'
import { judge, placed, pointsOf, rightLabel, type Deal, type SideResult } from '../shared/scoring.ts'
import { makeSudoku, readSudoku, sudokuKey } from '../shared/sudoku.ts'
import { drawPot, leastSides, potKinds, potShare } from '../shared/pot.ts'
import { hasRankings, tilesGone } from '../shared/star.ts'
import { labelOf, readTrack, trackQuestion } from '../shared/tracks.ts'
import { judgeTyped, normalise } from '../shared/typed.ts'
import {
  isClip,
  isSound,
  isPlayed,
  everyLevel,
  filmed,
  questionless,
  lifelines,
  themeless,
  voted,
  type Action,
  type Answer,
  type AudioQuestion,
  type ChoiceQuestion,
  type FlagQuestion,
  type Interlude,
  type Kind,
  type LettersQuestion,
  type PictureQuestion,
  type Playable,
  type PlayedQuestion,
  type Purchase,
  type Question,
  type Settings,
  type TitledQuestion,
  titled,
  type Use,
  type Verdict,
} from '../shared/types.ts'
import {
  maxRivals,
  winnerOf,
  type Doubled,
  type DuelPlayed,
  type DuelResult,
} from './duel.ts'
import { drawFrom, gapTo, mix, templateOf, wrongTitles, type Title } from './draw.ts'
import { drawGroup, groupOf, largestGroups } from './groups.ts'
import { drawFlags, isStory, readFlag } from './flags.ts'
import {
  drawInterludes,
  givenIn,
  interludeView,
  isGame,
  lengthOf,
  raceOf,
  rightIn,
} from './interlude.ts'
import { inClear, ranking, revealed, type Fields, type Log } from './journal.ts'
import {
  drawLadder,
  held,
  newClimb,
  replacement,
  safe,
  type Climb,
  type Used,
} from './ladder.ts'
import {
  doubtViews,
  drawLetters,
  foundViews,
  gather,
  lettersLeft,
  ownWords,
  readLetters,
  settle,
  shareOut,
  sideWins,
  verdictOf,
  worth,
  type Vote,
  type Word,
} from './letters.ts'
import { firstLevel, nextLevel } from './level.ts'
import { clearKey, plainKey, type Library } from './library.ts'
import { makeKey, makeRecovery, nickKey, shuffle } from './random.ts'
import { counts, summarise, type Summary } from './recap.ts'
import { freeAt, offerOf, readFree, usedBefore } from './rights.ts'
import { drawStar, sameSubject, type Star } from './star.ts'
import { tokenOn, tokensLeft, type Token } from './tokens.ts'
import { decide } from './votes.ts'
import { wordLists, type WordLists } from './words.ts'

export const maxPlayers = 300
/** The most sides that a phone is offered to peek at or to attack, and the most actions it is told of. */
const maxTargets = 30

/** Blind test and film clips: what a theme must have to offer four choices. */
const leastTracks = 4
/** The rounds whose questions wait for the main screen: it must have their excerpt or their picture. */
const waits = (kind: Kind | Interlude | undefined) => isPlayed(kind) || kind === 'picture'
/** Where questions come from: those of a kind of rounds, or its hidden pictures, shown clear. */
type Source = Kind | 'clear'
/** The pages between two questions or two games, where each player can say that they are ready. */
const breaks: Phase[] = ['plan', 'reveal', 'ranking']
/** Beyond, each tap is not told to all the phones, only to the main screen. */
const mostTold = 50
/** The round ends after that many excerpts or pictures in a row that it cannot have. */
const maxFailures = 3

/** What is ranked: a team, or a player who plays alone. */
interface Side {
  id: string
  score: number
  /** Total time and number of right answers: the average separates equal scores. */
  rightSeconds: number
  rightCount: number
  /** The actions that it has again until the next ranking; `true` in the older saved games. */
  free?: Action[] | boolean
}

interface Player extends Side {
  key: string
  recovery: string
  nick: string
  /** Frozen when the game starts; the player's own score is then unused. */
  team: string | null
  /** Arrived after the start: never "the last player" who chooses the theme. */
  late: boolean
}

interface Team extends Side {
  name: string
  badge: number
}

/** An action, for the question to come: the name dates from when they had a price. */
interface Bought {
  /** Who acts, a lone player too: the name dates from when only teams could, and is in the saved games. */
  team: string
  do: Action
  target: string | null
  /** One of those that the last side has again. */
  free: boolean
  by: string
  /** Of who tapped, who may leave. */
  nick: string
}

/** The same, once its question is revealed. */
interface Played extends Bought {
  /** In the older games: what it has cost. */
  paid?: number
  /** Not an action, but what a duel doubles. */
  duel?: true
  /** What it moved: zero when it is lost. */
  points: number
}

interface Given {
  answer: Answer
  seconds: number
  /** Sent by the phone at the limit, for a player who has said nothing. */
  silent?: boolean
}

interface Outcome extends Given {
  verdict: Verdict
  side: string
}

interface Gain extends Omit<SideResult, 'counted'> {
  /** What the score really changed by: it never goes below zero. */
  delta: number
  /**
   * The player whose answer counted, or all those who voted for it. Absent when none did, and from the
   * games saved before the recap.
   */
  by?: string | string[]
}

interface Asked {
  /** Absent from the games saved before the journal. */
  id?: number
  key: string
  kind: Kind | Interlude
  /** The kind of its round, when this one has welcomed it. */
  host?: Kind
  double: boolean
  deal: Deal | null
  outcomes: Record<string, Outcome>
  /** By side. */
  gains: Record<string, Gain>
  participants: string[]
  /** By the admin. */
  flagged: boolean
  /** The number of each flag in the review file, by player; the admin's is `admin`. */
  flags?: Record<string, number>
  /**
   * Both absent from the games saved before the actions. An interlude is counted in the round that it
   * comes before.
   */
  round?: number
  actions?: Played[]
  /** `returned`: the *double* given back to the sides whose next gain it doubles. */
  duel?: DuelResult & { returned?: Bought[] }
  /** What each side decided, null for silence: on the rising ladder, and for the teams where they vote. */
  finals?: Record<string, Answer | null>
  /** Rising ladder: the climbs before that question. */
  before?: Record<string, Climb>
  /** Adaptive difficulty: what it changed the level by. */
  shift?: number
  /** "Categories": what became of each word. */
  words?: Word[]
  /** The sides whose gain a bonus token multiplied. */
  tokens?: string[]
  /** Shared pot: how many sides were right. */
  pot?: number
}

interface Round {
  /** During an interlude, the round of the game is put aside: see `Running`. */
  kind: Kind | Interlude
  /** Null for the kinds without a theme, and when the round draws from every theme. */
  theme: string | null
  keys: string[]
  index: number
  /** Rising ladder: by side. Whoever arrived since has none, and is in the audience. */
  climbs?: Record<string, Climb>
  /** Its points are shared between the sides that are right. */
  pot?: true
  /** How many questions were drawn: fewer are left when some cannot be played. */
  size?: number
}

/** An interlude being played, which has taken the place of a round. */
type Running = (Planned | DuelPlayed) & {
  aside: Round
  /** Above zero in the older games only, where a mini-game could interrupt a round. */
  after?: number
}

interface Current {
  id: number
  key: string
  deal: Deal | null
  openAt: number
  participants: string[]
  answers: Record<string, Given>
  /** Rising ladder: the lifelines of this question, and the climbs before it. */
  uses?: Used[]
  before?: Record<string, Climb>
  /** "Categories": once the answers are closed. */
  vote?: Vote
}

interface Ranking {
  round: number
  kind: Kind
  theme: string | null
  /** In the order of the ranking. */
  scores: { id: string; score: number }[]
}

/** Everything that survives a restart: plain JSON. */
export interface GameState {
  code: string
  /** Kept by the browser that created the game: whoever has it is the admin. */
  adminKey: string
  createdAt: number
  settings: Settings
  phase: Phase
  endsAt: number | null
  /** `music`: until the main screen has the next excerpt, or the next picture. */
  paused: { at: number; resumeAt: number | null; auto: boolean; music?: true } | null
  players: Player[]
  teams: Team[]
  plan: Kind[]
  roundIndex: number
  round: Round | null
  /** To come, drawn at the start; then the one being played. Absent without mini-games. */
  interludes?: Planned[]
  interlude?: Running | null
  /** All those drawn at the start, for the programme. Absent from the games saved before it. */
  games?: Pick<Planned, 'game' | 'round'>[]
  /** At a ranking, who can ask for a duel; then against whom. Null or absent: nobody can. */
  duel?: { challenger: string; opponent: string | null } | null
  /** The one that must not come twice in a row, a sudoku in between or not. */
  lastTheme: string | null
  current: Current | null
  nextId: number
  used: string[]
  history: Asked[]
  /** For the question to come. */
  bought: Bought[]
  /** Whose gain a duel doubles, at that question. Absent from the games saved before. */
  doubled?: Doubled[]
  themeChoice: {
    chooser: string | null
    options: string[]
    chosen: string | null
  } | null
  /** Before it, when the next round has no theme to choose: which one comes now, the planned one first. */
  roundChoice?: { chooser: string; options: { round: number; kind: Kind }[]; chosen: Kind | null } | null
  /** The last side of the ranking, which has the advantages. */
  last?: string | null
  /** Blind test: the paths of the files that the main screen has. */
  tracks?: string[]
  /** Adaptive difficulty only. */
  level?: number
  /** The round whose points are shared, if any. */
  pot?: number
  star?: Star
  /** The bonus tokens placed so far. */
  tokens?: Token[]
  /** The ranking after each round. Absent from the games saved before the recap. */
  rankings?: Ranking[]
}

export interface GameEvents {
  /** Something visible changed: send the views again. */
  changed(): void
  /** An answer came: only the main screen, which counts them, and these players need it. */
  progressed(players: string[]): void
  /** Only these players see a change. */
  told(players: string[]): void
  /** The next question can be loaded in advance. */
  prepare(question: QuestionView): void
  save(): void
  /**
   * Returns the number of the flag; with `row`, only changes the reason of that one. `answer`: what the
   * player had answered.
   */
  flagged(key: string, reason?: FlagReason, row?: number, answer?: string | null): number
  asked(key: string, played: number, right: number): void
  /** For the journal of the game. */
  log: Log
}

type Titles = Map<string, Map<string, TitledQuestion>>
/** Where the wrong choices of a question come from: its theme; for a picture, those that ask the same. */
const shelf = ({ theme, text, ...question }: TitledQuestion) =>
  question.type === 'game' && question.shows === 'picture' ? `${theme}|${text}` : theme

const played = (question: Playable | undefined): question is PlayedQuestion =>
  !!question && (question.type === 'audio' || question.type === 'game' || filmed(question))

interface Presence {
  lastSeen: number
  visible: boolean
  hiddenSince: number
}

const running: Phase[] = [
  'plan',
  'intro',
  'loading',
  'reading',
  'question',
  'holding',
  'vote',
  'sequel',
  'reveal',
  'ranking',
  'star',
]
const swapped = <T>(list: T[], a: number, b: number): T[] => list.with(a, list[b]!).with(b, list[a]!)
const asking: Phase[] = ['loading', 'reading', 'question', 'holding', 'sequel']

/**
 * One live game: the phases, the answers and the scores. It knows nothing of the network; time
 * comes from `Date.now()` and timers, which the tests replace.
 */
/** Its times separate equal scores. Those of an interlude, or of typing a whole chain, say nothing of how fast somebody answers. */
const timed = ({ kind }: Asked) => kind !== 'mini' && kind !== 'duel' && kind !== 'chain'

export class Game {
  readonly state: GameState
  private readonly library: Library
  private readonly rules: Rules
  private readonly events: GameEvents
  private readonly lists: WordLists
  private readonly presence = new Map<string, Presence>()
  private readonly ready = new Map<string, number>()
  /** Who has said "I'm ready" on the page of that number. Not saved: after a restart, the game is paused. */
  private readonly going = new Set<string>()
  private page = 0
  /** Mini-game: how many answers each player has given, for the main screen only. */
  private readonly progress = new Map<string, number>()
  private lastHere = ''
  /** The players that the journal says are here. */
  private readonly noted = new Set<string>()
  /** The last question whose excerpt or picture the main screen has, or cannot have. */
  private track: { id: number; ok: boolean } | null = null
  private failures = 0
  private loadingSince = 0
  /**
   * What can be offered as choices in each kind, by theme then by title: at the levels of the game, then
   * at all.
   */
  private readonly titlesByKind = new Map<Source, { own: Titles; all: Titles }>()
  /** What is left for each kind, and how many questions had been used then: this only shrinks. */
  private readonly stock = new Map<Source, { used: number; questions: Question[] }>()
  private ownTracks = new Map<string, AudioQuestion>()
  /** Null until it is asked for. */
  private startable: boolean | null = null
  private emptySince: number | null = null
  /** Computed once the game is over, for all its views. */
  private summary: Summary | null = null
  private timer: NodeJS.Timeout | undefined
  private readonly heartbeat: NodeJS.Timeout

  constructor(
    state: GameState,
    library: Library,
    rules: Rules,
    events: GameEvents,
    lists = wordLists,
  ) {
    this.state = state
    this.lists = lists
    this.library = library
    this.rules = rules
    this.events = events
    // Absent from the games saved before the actions.
    state.bought ??= []
    state.settings.actions ??= false
    for (const side of [...state.players, ...state.teams]) side.free = readFree(side.free)
    // Drawn when a mini-game could interrupt a round.
    state.interludes = state.interludes?.filter((planned) => !('after' in planned && planned.after))
    // Absent from the games saved before the sudoku.
    state.lastTheme ??= state.round?.theme ?? null
    if (state.settings.adaptive) state.level ??= firstLevel(rules, state.settings.difficulty)
    this.readTracks()
    this.heartbeat = setInterval(() => this.beat(), 500)
    this.heartbeat.unref()
  }

  static create(code: string, settings: Settings): GameState {
    return {
      code,
      adminKey: makeKey(24),
      createdAt: Date.now(),
      settings,
      phase: 'lobby',
      endsAt: null,
      paused: null,
      players: [],
      teams: [],
      plan: [],
      roundIndex: -1,
      round: null,
      lastTheme: null,
      current: null,
      nextId: 1,
      used: [],
      history: [],
      bought: [],
      themeChoice: null,
    }
  }

  dispose() {
    clearTimeout(this.timer)
    clearInterval(this.heartbeat)
  }

  log(...line: Parameters<Log>) {
    this.events.log(...line)
  }

  /** A player, with their team, for the journal. */
  who(id: string | null): Fields {
    const player = this.byId(id ?? '')
    return player ? { id, player: player.nick, team: this.teamView(player.team)?.name } : {}
  }

  private nameOf(id: string | null): string | null {
    return this.teamView(id)?.name ?? this.byId(id ?? '')?.nick ?? null
  }

  private notePresence(now: number) {
    for (const { id } of this.state.players) {
      const here = this.here(id, now)
      if (here === this.noted.has(id)) continue
      this.noted[here ? 'add' : 'delete'](id)
      this.log(here ? 'back' : 'left', this.who(id))
    }
  }

  /** After a restart: the interrupted question is cancelled, a vote begins again; the game waits, paused. */
  restore() {
    const { state } = this
    if (!running.includes(state.phase)) return
    const interrupted = asking.includes(state.phase) ? state.current?.id : undefined
    this.log('restarted', { phase: state.phase, cancelled: interrupted })
    state.paused = null
    if (asking.includes(state.phase)) {
      // Those used before a duel are for the question after it.
      if (!this.duelPlayed()) this.giveBack()
      this.redo(state.current?.before)
    }
    if (this.forgetMissing() || asking.includes(state.phase)) this.nextQuestion()
    else if (state.phase === 'ranking') this.enterRanking()
    else if (state.phase === 'star') this.star() ? this.showStar() : this.afterStar()
    else if (this.choosing()) this.enter('intro', this.rules.duel.choice)
    else {
      const { phase, current } = state
      // A vote saved by another version had been shared out otherwise.
      if (current?.vote) current.vote = this.ballots(current.vote.words)
      if (phase === 'vote') this.enter(phase, null)
      else this.enter(phase, this.breakTime() ?? this.rules.phases.intro)
    }
    this.pause()
  }

  /** The packs may have changed since. Says whether what was on screen does not exist any more. */
  private forgetMissing(): boolean {
    const { state } = this
    const { round, interlude } = state
    if (!round) return false
    const exists = (key: string | undefined) =>
      key !== undefined && this.find(key) !== undefined
    if (interlude) {
      const { aside } = interlude
      aside.keys = aside.keys.filter((key, i) => i <= aside.index || exists(key))
      const chosen = state.themeChoice?.chosen
      const kind = this.kindOfRound(state.roundIndex + 1)
      if (chosen && kind && !this.rankThemes(kind).has(chosen)) state.themeChoice = null
    }
    const undecided = this.choosing()
    if (undecided) {
      const left = this.duelThemes()
      undecided.options = undecided.options.filter((theme) => left.includes(theme))
      // Without any question, its only round is over.
      return undecided.options.length === 0
    }
    const done = state.phase === 'intro' ? 0 : round.index + 1
    round.keys = round.keys.filter((key, i) => i < done || exists(key))
    if (state.current && !exists(state.current.key)) {
      state.current = null
      if (state.phase === 'intro') {
        round.index = -1
        return true
      }
    }
    return state.phase === 'reveal' && !exists(state.history.at(-1)?.key)
  }

  // --- Players ---------------------------------------------------------------------------

  join(rawNick: string): { key: string; id: string } | ErrorCode {
    const { state } = this
    const nick = cleanNick(rawNick)
    if (!nick) return 'nick-invalid'
    if (state.players.length >= maxPlayers) return 'full'
    if (this.nickTaken(nick)) return 'nick-taken'
    const player: Player = {
      id: makeKey(6),
      key: makeKey(24),
      recovery: makeRecovery(),
      nick,
      team: null,
      score: 0,
      rightSeconds: 0,
      rightCount: 0,
      late: state.phase !== 'lobby',
    }
    state.players.push(player)
    this.seen(player.id)
    this.noted.add(player.id)
    this.log('joined', { ...this.who(player.id), late: player.late })
    this.events.save()
    this.events.changed()
    return { key: player.key, id: player.id }
  }

  byKey(key: string) {
    return this.state.players.find((player) => player.key === key)
  }

  byRecovery(recovery: string) {
    const code = recovery.toUpperCase().replace(/[^A-Z]/g, '')
    return this.state.players.find((player) => player.recovery === code)
  }

  private byId(id: string) {
    return this.state.players.find((player) => player.id === id)
  }

  private nickTaken(nick: string, except?: string) {
    const key = nickKey(nick)
    return this.state.players.some((p) => p.id !== except && nickKey(p.nick) === key)
  }

  // --- Teams -----------------------------------------------------------------------------

  private teamNameTaken(name: string, except?: string) {
    const key = nickKey(name)
    return this.state.teams.some((team) => team.id !== except && nickKey(team.name) === key)
  }

  private members(team: string) {
    return this.state.players.filter((player) => player.team === team)
  }

  createTeam(id: string, rawName: string): ErrorCode | null {
    const { state } = this
    const player = this.byId(id)
    if (!player || !state.settings.teams || state.phase !== 'lobby') return null
    const name = cleanNick(rawName)
    if (!name) return 'team-invalid'
    if (this.teamNameTaken(name)) return 'team-taken'
    let badge = 0
    while (state.teams.some((team) => team.badge === badge)) badge++
    const team = { id: makeKey(6), name, badge, score: 0, rightSeconds: 0, rightCount: 0 }
    state.teams.push(team)
    this.log('team', { ...this.who(id), created: name, teamId: team.id })
    return this.moveTo(id, team.id)
  }

  /** Only in the lobby: teams are frozen when the game starts. */
  moveTo(id: string, team: string | null): ErrorCode | null {
    const { state } = this
    const player = this.byId(id)
    if (!player || !state.settings.teams || state.phase !== 'lobby') return null
    if (player.team === team) return null
    if (team !== null) {
      if (!state.teams.some((entry) => entry.id === team)) return null
      if (this.members(team).length >= this.rules.teams.size) return 'team-full'
    }
    player.team = team
    this.log('moved', { ...this.who(id), team: this.nameOf(team) })
    this.dropEmptyTeams()
    this.events.save()
    this.events.changed()
    return null
  }

  private dropEmptyTeams() {
    this.state.teams = this.state.teams.filter(({ id }) => this.members(id).length > 0)
  }

  private freezeTeams() {
    // The only member of a team plays alone.
    for (const { id } of this.state.teams) {
      const members = this.members(id)
      if (members.length === 1) members[0]!.team = null
    }
    this.dropEmptyTeams()
  }

  private sideOf(player: Player): Side {
    return this.state.teams.find(({ id }) => id === player.team) ?? player
  }

  private sides(): Side[] {
    return [...this.state.teams, ...this.state.players.filter(({ team }) => !team)]
  }

  private sideHere(side: Side): boolean {
    const team = this.members(side.id)
    return team.length > 0 ? team.some(({ id }) => this.here(id)) : this.here(side.id)
  }

  // --- Presence --------------------------------------------------------------------------

  seen(id: string, visible?: boolean) {
    const now = Date.now()
    const known = this.presence.get(id)
    const shown = visible ?? known?.visible ?? true
    const wasHere = this.here(id)
    this.presence.set(id, {
      lastSeen: now,
      visible: shown,
      hiddenSince: shown ? now : known && !known.visible ? known.hiddenSince : now,
    })
    if (!wasHere) this.events.changed()
  }

  gone(id: string) {
    // Not erased: a phone counts as here for a few more seconds, the time to reconnect.
    const known = this.presence.get(id)
    if (known) known.visible = false
  }

  private here(id: string, now = Date.now()): boolean {
    const known = this.presence.get(id)
    if (!known) return false
    const since = known.visible ? known.lastSeen : Math.min(known.lastSeen, known.hiddenSince)
    return now - since < this.rules.network.droppedAfter * 1000
  }

  // --- Clockwork -------------------------------------------------------------------------

  private enter(phase: Phase, seconds: number | null) {
    this.enterUntil(phase, seconds === null ? null : Date.now() + seconds * 1000)
  }

  private enterUntil(phase: Phase, endsAt: number | null) {
    this.state.phase = phase
    this.state.endsAt = endsAt
    this.going.clear()
    this.page++
    this.log('phase', { phase, endsAt: endsAt && new Date(endsAt).toISOString() }, 'debug')
    this.arm()
    this.events.changed()
  }

  private arm() {
    clearTimeout(this.timer)
    const { endsAt, paused } = this.state
    const at = paused ? paused.resumeAt : endsAt
    if (at === null) return
    this.timer = setTimeout(() => this.due(), Math.max(0, at - Date.now()))
  }

  private due() {
    if (this.state.paused) {
      this.state.paused = null
      this.arm()
      this.events.changed()
      return
    }
    this.advance()
  }

  private advance() {
    switch (this.state.phase) {
      case 'plan':
        return this.beginRound()
      case 'intro':
        return this.choosing() ? this.settleDuelTheme() : this.enterLoading()
      case 'loading':
        return this.waitForTrack() || this.enterReading()
      case 'reading':
        return this.enterUntil('question', this.state.current!.openAt + this.limit() * 1000)
      case 'question':
        return this.extend() || this.closeQuestion()
      case 'holding':
        return this.close()
      case 'vote':
      case 'sequel':
        return this.reveal()
      case 'reveal':
        return this.nextQuestion()
      case 'ranking':
        return this.settleStar() ? this.showStar() : this.beginRound()
      case 'star':
        return this.afterStar()
      default:
        return
    }
  }

  private beat() {
    const { state, rules } = this
    if (state.phase === 'closed') return
    const now = Date.now()
    if (running.includes(state.phase) && !state.paused) {
      if (state.players.some(({ id }) => this.here(id, now))) this.emptySince = null
      // A phone is noticed missing a few seconds after it left.
      else this.emptySince ??= now - rules.network.droppedAfter * 1000
      // Phones go to sleep during a break: the game only waits for them once it is over.
      const waited = !breaks.includes(state.phase) && state.phase !== 'star'
      if (waited && this.emptySince && now - this.emptySince >= rules.network.pauseWhenEmptyAfter * 1000) {
        this.emptySince = null
        this.pause(true)
        return
      }
    }
    const here = state.players.map(({ id }) => (this.here(id, now) ? 1 : 0)).join('')
    if (here !== this.lastHere) {
      this.lastHere = here
      this.notePresence(now)
      // A side decides without its absent members, and may be looked at.
      if (this.observed() || this.readyView()) this.events.changed()
      else this.events.progressed([])
    }
    this.checkProgress()
  }

  /** Moves on as soon as nobody is left to wait for. */
  private checkProgress() {
    const { state } = this
    if (state.paused) return
    if (this.allReady()) {
      this.log('all-ready', { phase: state.phase, players: this.going.size })
      return this.advance()
    }
    if (!state.current) return
    if (state.phase === 'loading') {
      const waited = state.players.filter(({ id }) => this.here(id))
      const all = waited.every(({ id }) => (this.ready.get(id) ?? 0) >= state.current!.id)
      // A late excerpt does not give more time to the phones.
      const over = Date.now() >= this.loadingSince + this.rules.network.readyWait * 1000
      if ((all || (over && waits(this.kindAsked()))) && !this.needsTrack()) {
        this.enterReading()
      }
    } else if (state.phase === 'question') {
      const silent = this.silent()
      if (silent.some((id) => this.here(id))) return
      this.closeQuestion()
    } else if (state.phase === 'holding' && this.silent().length === 0) {
      this.close()
    } else if (state.phase === 'vote') {
      if (!this.jury().some(({ id, done }) => !done && this.here(id))) this.reveal()
    }
  }

  /** Participants who have not answered. */
  private silent(): string[] {
    const { current } = this.state
    return current?.participants.filter((id) => this.byId(id) && !current.answers[id]) ?? []
  }

  // --- Rounds ----------------------------------------------------------------------------

  private start() {
    const { state } = this
    if (state.phase !== 'lobby' || state.players.length === 0) return
    if (this.waitsForFolder()) return
    state.plan = this.plan()
    if (state.plan.length === 0) return
    state.interludes = drawInterludes(this.rules, state.settings, state.plan)
    state.games = state.interludes.map(({ game, round }) => ({ game, round }))
    const games = state.games.map(({ game, round }) => ({ game, round: round + 1 }))
    const pot = drawPot(state.settings, state.plan)
    if (pot !== undefined) state.pot = pot
    this.freezeTeams()
    const sides = this.standings().map(({ id, name, team }) => ({ id, name, members: team?.members }))
    this.log('started', { plan: state.plan, games, pot: pot === undefined ? undefined : pot + 1, sides })
    this.takeStar(1)
    const time = planTime(this.rules, state.settings)
    if (time === 0) return this.beginRound()
    this.enter('plan', time)
    this.events.save()
  }

  private used() {
    return new Set(this.state.used)
  }

  private size(kind: Kind) {
    return sizeOf(this.rules, this.state.settings, kind)
  }

  /**
   * How good a round of each theme would be, zero being the best: a full round near the level, a full
   * round, one whose questions all come from the same template, a shorter one.
   */
  private rankThemes(kind: Kind): Map<string, number> {
    const { level } = this.state
    const themes = new Map<string, { count: number; near: number; template: string | null }>()
    const questions = this.available(kind)
    for (const question of kind === 'pair' ? largestGroups(questions) : questions) {
      const near = level === undefined || everyLevel(kind) || gapTo(level, question) <= this.rules.adaptive.reach
      const template = templateOf(question)
      const known = themes.get(question.theme)
      if (!known) themes.set(question.theme, { count: 1, near: Number(near), template })
      else {
        known.count++
        known.near += Number(near)
        if (template !== known.template) known.template = null
      }
    }
    const full = this.size(kind)
    return new Map(
      [...themes].map(([theme, { count, near, template }]) => [
        theme,
        count < full ? 3 : template !== null ? 2 : near < full ? 1 : 0,
      ]),
    )
  }

  /** The best themes for a round, other than the one given when there is another. */
  private themesFor(kind: Kind, except?: string | null): string[] {
    const ranks = this.rankThemes(kind)
    const others = [...ranks].filter(([theme]) => theme !== except)
    const best = Math.min(...others.map(([, rank]) => rank))
    if (others.length === 0) return [...ranks.keys()]
    return others.filter(([, rank]) => rank === best).map(([theme]) => theme)
  }

  /** What is left to ask: during a game, only what is used is taken away. */
  private available(kind: Source): Question[] {
    const { length } = this.state.used
    const known = this.stock.get(kind)
    if (known?.used === length) return known.questions
    const questions = known ? this.unused(known.questions) : this.readStock(kind)
    this.stock.set(kind, { used: length, questions })
    return questions
  }

  private unused(questions: Question[]): Question[] {
    const used = this.used()
    const marks = this.marksOf(used)
    const groups = this.groupsOf(used)
    return questions.filter(
      (one) =>
        !this.marks(one).some((mark) => marks.has(mark)) &&
        (one.type !== 'pair' || !groups.has(groupOf(one))),
    )
  }

  /** What two questions of a game never have in common: what is played or shown, whatever its question. */
  private marks(question: Question): string[] {
    const url = 'url' in question ? question.url : undefined
    return [plainKey(question.key), ...(url ? [url] : []), ...(played(question) ? [this.titleOf(question)] : [])]
  }

  private marksOf(keys: Iterable<string>) {
    return new Set([...keys].flatMap((key) => {
      const question = this.find(key)
      return question && 'theme' in question ? this.marks(question) : plainKey(key)
    }))
  }

  /** In the packs, used or not. */
  private stocked(source: Source, levels: readonly number[]): Question[] {
    const { settings } = this.state
    const clear = source === 'clear'
    const known = this.library.available(settings, clear ? 'picture' : source, new Set(), levels)
    return clear ? known.flatMap(({ key }) => this.library.get(settings.lang, clearKey(key)) ?? []) : known
  }

  private ownMusic(): AudioQuestion[] {
    const { settings } = this.state
    return isOn(settings, 'sound') ? [...this.ownTracks.values()].filter(this.library.wanted(settings)) : []
  }

  private readStock(kind: Source): Question[] {
    // A group of which a part has been played does not come back.
    const questions = this.unused(this.stocked(kind, this.levels()))
    if (kind !== 'clear' && !isPlayed(kind)) return questions
    const own = kind === 'music' ? this.unused(this.ownMusic()) as AudioQuestion[] : []
    // One track or one clip per title, from a file rather than online.
    const online = (one: PlayedQuestion) => Number(one.media === undefined && ((one.type === 'audio' && one.deezer !== undefined) || filmed(one)))
    // Of several questions on the same video or the same game, any may be the one that is kept.
    const theirs = ['year', 'witness', 'videogame', 'clear'].includes(kind) ? shuffle(questions) : questions
    const all = [...own, ...(theirs as PlayedQuestion[])].sort((a, b) => online(a) - online(b))
    const titles = new Set<string>()
    return all.filter((question) => {
      const title = this.titleOf(question)
      if (titles.has(title)) return false
      if (titled(question)) {
        const { size } = this.titles(kind).own.get(shelf(question))!
        if (!question.wrong && size < leastTracks) return false
      }
      titles.add(title)
      return true
    })
  }

  private levels() {
    return levelsOf(this.rules, this.state.settings)
  }

  private titleOf(question: PlayedQuestion) {
    return this.library.titleOf(this.state.settings.lang, question)
  }

  private titlesOf(keys: Iterable<string>) {
    const questions = [...keys].map((key) => this.find(key))
    return new Set(questions.flatMap((one) => (played(one) ? this.titleOf(one) : [])))
  }

  private groupsOf(keys: Iterable<string>) {
    const questions = [...keys].map((key) => this.find(key))
    return new Set(questions.flatMap((one) => (one?.type === 'pair' ? groupOf(one) : [])))
  }

  /** What can be offered as choices: the tracks or the clips already played included. */
  private titles(kind: Source) {
    // Neither the settings nor the tracks change during a game: they are read once.
    let titles = this.titlesByKind.get(kind)
    if (!titles) {
      const own = this.readTitles(kind, this.levels())
      titles = { own, all: this.readTitles(kind, [1, 2, 3, 4, 5]) }
      this.titlesByKind.set(kind, titles)
    }
    return titles
  }

  private readTitles(kind: Source, levels: readonly number[]): Titles {
    const own = kind === 'music' ? this.ownMusic() : []
    const themes: Titles = new Map()
    for (const question of [...this.stocked(kind, levels), ...own] as TitledQuestion[]) {
      const titles = themes.get(shelf(question)) ?? new Map<string, TitledQuestion>()
      themes.set(shelf(question), titles)
      const title = this.titleOf(question)
      if (!titles.has(title)) titles.set(title, question)
    }
    return themes
  }

  /** What the plan of the game weighs: some need no question, a ladder a whole set of them. */
  private stockOf(kind: Kind): number {
    const { settings, used } = this.state
    if (kind === 'letters') return lettersLeft(settings.lang, used).length > 0 ? 1 : 0
    if (questionless(kind)) return 1
    if (kind === 'ladder') {
      return this.available(kind).length >= this.rules.kinds.ladder.questions ? 1 : 0
    }
    const ranks = [...this.rankThemes(kind).values()]
    // A round that draws from every theme takes what each one has.
    const full = settings.mixed ? 0 : ranks.filter((rank) => rank < 3).length
    return full || ranks.length
  }

  /** The planned kind, or another one when its questions have run out. */
  private kindOfRound(index: number): Kind | null {
    const { plan, settings } = this.state
    const planned = plan[index]
    if (!planned) return null
    // A kind with little content has one short round; after that, a full one of another kind is better.
    const first = !plan.slice(0, index).includes(planned)
    if ((first || themeless(planned)) && this.stockOf(planned) > 0) return planned
    // Those that need no question only fill in for the others when they are all empty.
    const others = settings.kinds.filter((kind) => kind !== planned && !themeless(kind))
    const candidates = [planned, ...others, ...settings.kinds.filter(questionless)]
    const full = candidates.filter((kind) => !themeless(kind) && this.fillsRound(kind))
    const last = this.mainRound()?.kind
    return (
      full.find((kind) => kind !== last && kind !== plan[index + 1]) ??
      full.find((kind) => kind !== last) ??
      full[0] ??
      candidates.find((kind) => this.stockOf(kind) > 0) ??
      null
    )
  }

  private fillsRound(kind: Kind): boolean {
    // A round of `pair` never draws from two groups.
    if (this.state.settings.mixed && kind !== 'pair') {
      return this.available(kind).length >= this.size(kind)
    }
    return [...this.rankThemes(kind).values()].some((rank) => rank < 3)
  }

  private beginRound() {
    const { state, rules } = this
    // Nobody has chosen: the planned round stays, and its theme is drawn.
    if (state.roundChoice && !state.roundChoice.chosen) this.settleRound(state.roundChoice.options[0]!.kind)
    if (state.themeChoice && !state.themeChoice.chosen) this.settleTheme()
    const kind = this.kindOfRound(state.roundIndex + 1)
    if (!kind) return this.finish()
    if (this.beginDuel()) return
    const interlude = this.interludeAt(state.roundIndex + 1)
    if (interlude) return this.beginInterlude(interlude)
    const chosen = state.themeChoice?.chosen
    const theme = this.withoutTheme(kind)
      ? null
      : chosen && this.rankThemes(kind).has(chosen)
        ? chosen
        : shuffle(this.themesFor(kind, state.lastTheme))[0]!
    const keys =
      kind === 'ladder'
        ? this.drawSteps()
        : kind === 'sudoku'
          ? this.drawGrids()
          : kind === 'flags'
            ? this.drawFlags(this.size(kind))
            : kind === 'letters'
              ? drawLetters(state.settings.lang, this.size(kind), state.used, this.lists)
              : this.drawQuestions(kind, theme, this.size(kind))
    state.roundIndex++
    state.themeChoice = null
    // The next ranking names another one, or nobody.
    state.last = null
    state.roundChoice = null
    state.lastTheme = theme ?? state.lastTheme
    state.round = { kind, theme, keys, index: 0, size: keys.length }
    if (state.pot === state.roundIndex) this.openPot(state.round)
    if (!state.round.pot) this.welcome(state.round, this.size(kind))
    if (kind === 'ladder') {
      this.giveBack()
      state.round.climbs = Object.fromEntries(this.sides().map(({ id }) => [id, newClimb()]))
    }
    const { pot } = state.round
    this.log('round', { round: state.roundIndex + 1, kind, theme, double: this.isDouble(), pot, keys: state.round.keys })
    this.deal()
    this.enter('intro', rules.phases.intro)
    this.events.prepare(this.questionView()!)
  }

  // --- Interludes ------------------------------------------------------------------------

  /** The round of the game, put aside during an interlude. */
  private mainRound(): Round | null {
    return this.state.interlude?.aside ?? this.state.round
  }

  /** What waits before a round. */
  private interludeAt(round: number): Planned | undefined {
    return this.state.interludes?.find((planned) => planned.round === round)
  }

  /** What comes before the next round, once this one is over. */
  private nextInterlude(): Planned | null {
    const round = this.mainRound()
    if (!round || this.goesOn(round)) return null
    const next = this.state.roundIndex + 1
    return (this.kindOfRound(next) && this.interludeAt(next)) || null
  }

  /** It takes the place of the round, which is put aside: whatever it is, it is played as one. */
  private beginInterlude(planned: Planned) {
    const { state, rules } = this
    // Whatever happens next, it does not come back.
    state.interludes = state.interludes!.filter((other) => other !== planned)
    state.interlude = { ...planned, aside: state.round! }
    state.round = { kind: planned.kind, theme: null, keys: planned.keys, index: 0 }
    const { kind, game, round, keys } = planned
    this.log('interlude', { kind, name: game, round: round + 1, keys })
    this.deal()
    this.enter('intro', rules.phases.intro)
    this.events.prepare(this.questionView()!)
    this.events.save()
  }

  /** An interlude before a round, as they all are now. */
  private playsBetween(): boolean {
    return !!this.state.interlude && !this.state.interlude.after
  }

  /** The game goes on where it was. */
  private endInterlude() {
    if (this.resumeRound()!.after) this.nextQuestion()
    else this.beginRound()
  }

  private resumeRound(): Running | null {
    const { state } = this
    const { interlude = null } = state
    if (interlude) state.round = interlude.aside
    state.interlude = null
    return interlude
  }

  /** Said by a phone, for the main screen: never counted in the score. */
  markProgress(id: string, question: number, done: number) {
    const { current, phase, interlude } = this.state
    if (!interlude || current?.id !== question || !['question', 'holding'].includes(phase)) return
    const played = this.question()
    if (!isGame(played) || !current.participants.includes(id)) return
    this.progress.set(id, Math.min(done, lengthOf(played)))
    this.events.progressed([])
  }

  /** The most advanced member speaks for a team; at the reveal, the one whose answer counted. */
  private raceView(): Race | null {
    const { state } = this
    const { interlude, phase, current } = state
    if (!interlude) return null
    const last = phase === 'reveal' ? state.history.at(-1)! : null
    if (!last && !['question', 'holding'].includes(phase)) return null
    const question = last ? this.find(last.key)! : this.question()
    if (!isGame(question)) return null
    const doneBy = (id: string) => {
      const answer = last ? last.outcomes[id]?.answer : current!.answers[id]?.answer
      if (last) return answer ? rightIn(question, answer) : 0
      return answer ? givenIn(question, answer) : (this.progress.get(id) ?? 0)
    }
    const participants = last?.participants ?? current!.participants
    const sides = this.ranked().flatMap(({ id }) => {
      const members = (this.teamView(id) ? this.members(id).map((one) => one.id) : [id]).filter((one) =>
        participants.includes(one),
      )
      if (members.length === 0) return []
      const { name, badge } = this.sideView(id)!
      const points = last ? (last.gains[id]?.points ?? 0) : null
      return [{ name, badge, done: Math.max(...members.map(doneBy)), points }]
    })
    return raceOf(question, sides)
  }

  // --- Duels -----------------------------------------------------------------------------

  private duelPlayed(): (DuelPlayed & { aside: Round }) | null {
    const { interlude } = this.state
    return interlude?.kind === 'duel' ? interlude : null
  }

  /** The duel whose theme is not known yet. */
  private choosing() {
    const duel = this.duelPlayed()
    return duel?.theme === null ? duel : null
  }

  /**
   * The themes of the questions with choices that are left: not that of the next round if possible, then
   * near the level if possible.
   */
  private duelThemes(): string[] {
    const { level, themeChoice } = this.state
    const all = this.available('risk')
    const others = all.filter(({ theme }) => theme !== themeChoice?.chosen)
    const left = others.length > 0 ? others : all
    const near = left.filter((one) => level === undefined || gapTo(level, one) <= this.rules.adaptive.reach)
    return [...new Set((near.length > 0 ? near : left).map(({ theme }) => theme))]
  }

  /** Is there a question that the rounds to come can do without? */
  private canDuel(): boolean {
    const { settings, plan, roundIndex } = this.state
    if (!settings.duels) return false
    const next = this.kindOfRound(roundIndex + 1)
    if (!next) return false
    const size = this.size('risk')
    const left = this.available('risk').length
    if (left === 0 || (next === 'risk' && left <= size && left <= size - this.guestsAhead())) return false
    const steps = this.rules.kinds.ladder.questions
    const ladder = plan.indexOf('ladder', roundIndex + 1)
    if (ladder < 0) return true
    // What it leaves to the rounds before the ladder. Without a whole ladder there is none to come.
    const before = plan.slice(roundIndex + 1, ladder).filter((kind) => kind === 'risk').length
    const spared = settings.guests ? guestsIn(this.rules, size) : 0
    const after = this.available('ladder').length - steps
    return after < before * (size - spared) || after > before * size
  }

  /** How many questions the next round, of *choose your risk*, will not take from those with choices. */
  private guestsAhead(): number {
    const { settings, plan, pot, roundIndex } = this.state
    // In a round of one theme, it depends on this theme, which may still be to choose.
    if (!settings.mixed || pot === roundIndex + 1) return 0
    // After the first round of a kind, another one takes its place without a full round of its own questions.
    if (plan.indexOf('risk') !== roundIndex + 1) return 0
    return this.drawGuests('risk', null, [], guestsIn(this.rules, this.size('risk'))).length
  }

  /** Whom the last side can challenge: the best one first. */
  private rivals(): SideView[] {
    const { phase, duel } = this.state
    if (phase !== 'ranking' || !duel || duel.opponent) return []
    const ranked = this.ranked()
    const at = ranked.findIndex(({ id }) => id === duel.challenger)
    const ahead = ranked.slice(0, Math.max(0, at)).filter((side) => this.sideHere(side))
    return ahead.slice(-maxRivals).map(({ id }) => this.sideView(id)!)
  }

  /** Null for a side that cannot ask for a duel. */
  private rivalsOf({ id }: Side): SideView[] | null {
    const rivals = this.state.duel?.challenger === id ? this.rivals() : []
    return rivals.length > 0 ? rivals : null
  }

  /** The last side of the ranking asks for a duel. */
  challenge(id: string, target: string): ErrorCode | null {
    const { state } = this
    const { duel, phase } = state
    const player = this.byId(id)
    if (phase !== 'ranking' || !duel || !player) return 'duel-refused'
    if (duel.challenger !== this.sideOf(player).id) return 'duel-refused'
    if (duel.opponent) {
      // A team-mate was quicker: the phone shows it.
      this.log('refused', { ...this.who(id), asked: { duel: target }, error: 'already-asked' })
      return null
    }
    if (!this.rivals().some((rival) => rival.id === target)) return 'duel-refused'
    duel.opponent = target
    this.log('duel', { ...this.who(id), target: this.nameOf(target) })
    // A round that would leave no question for it is not offered any more.
    if (state.roundChoice && !state.roundChoice.chosen) this.openChoice(this.kindOfRound(state.roundIndex + 1)!, duel.challenger)
    this.events.save()
    this.events.changed()
    return null
  }

  /** Right after the ranking where it was asked for, before a mini-game and the round. */
  private beginDuel(): boolean {
    const { state, rules } = this
    const { challenger, opponent } = state.duel ?? {}
    // Whatever happens next, it does not come back.
    state.duel = null
    if (!challenger || !opponent) return false
    const options = shuffle(this.duelThemes()).slice(0, 3)
    if (options.length === 0) return false
    const round = state.roundIndex + 1
    const duel: DuelPlayed = { kind: 'duel', challenger, opponent, options, theme: null, round }
    state.interlude = { ...duel, aside: state.round! }
    state.round = { kind: 'duel', theme: null, keys: [], index: 0 }
    state.current = null
    this.log('interlude', {
      ...{ kind: 'duel', name: 'duel', round: round + 1, options },
      ...{ challenger: this.nameOf(challenger), opponent: this.nameOf(opponent) },
    })
    this.enter('intro', rules.duel.choice)
    if (options.length === 1) this.settleDuelTheme()
    this.events.save()
    return true
  }

  chooseDuelTheme(id: string, theme: string) {
    const duel = this.choosing()
    const player = this.byId(id)
    if (!duel || !player || this.state.phase !== 'intro' || this.state.paused) return
    if (duel.challenger !== this.sideOf(player).id || !duel.options.includes(theme)) return
    this.settleDuelTheme(theme, id)
  }

  /** The question is drawn, and sent during what is left of the intro. */
  private settleDuelTheme(theme = shuffle(this.choosing()!.options)[0]!, by: string | null = null) {
    const { state, rules } = this
    this.choosing()!.theme = theme
    const round = state.round!
    round.theme = theme
    round.keys = this.drawQuestions('risk', theme, 1)
    this.log('duel-theme', { ...this.who(by), theme, drawn: by === null, keys: round.keys })
    this.deal()
    const began = state.endsAt! - rules.duel.choice * 1000
    const least = Date.now() + rules.duel.shown * 1000
    this.enterUntil('intro', Math.max(began + rules.phases.intro * 1000, least))
    this.events.prepare(this.questionView()!)
    this.events.save()
  }

  /**
   * The first of the two wins, a team by its vote: otherwise it would only have to spread over the choices.
   * Only the side that asked wins points. The next gain of the others who are right is doubled.
   */
  private scoreDuel(asked: Asked) {
    const duel = asked.duel!
    const times = new Map<string, number>()
    for (const { id } of this.sides()) {
      const [first] = this.votes(id, asked.outcomes)
      if (this.members(id).length > 0) (asked.finals ??= {})[id] = first?.answer ?? null
      if (first && asked.outcomes[first.id]!.verdict === 'right') times.set(id, first.seconds)
    }
    duel.winner = winnerOf(duel, (side) => times.get(side) ?? null)
    for (const side of this.sides()) {
      const points = side.id === duel.challenger && side.id === duel.winner ? this.rules.duel.points : 0
      side.score += points
      asked.gains[side.id] = { points, bonus: 0, seconds: times.get(side.id) ?? null, delta: points }
    }
    const right = [...times.keys()].filter((id) => id !== duel.challenger && id !== duel.opponent)
    // One that already waits stays as it is: they do not add up.
    duel.doubled = this.actionsNext() ? right.filter((id) => !this.isDoubled(id)) : []
    duel.returned = this.doubleNext(duel.doubled)
  }

  private isDoubled = (id: string) => !!this.state.doubled?.some(({ side }) => side === id)

  /** The next gain of these sides is doubled, and only once: returns the *double* that they had used for it. */
  private doubleNext(sides: string[]): Bought[] {
    const { state } = this
    const back = state.bought.filter((action) => action.do === 'double' && sides.includes(action.team))
    this.giveBack(back)
    const fresh = sides.filter((id) => !this.isDoubled(id))
    const given = fresh.map((side): Doubled => ({ side, ...(back.some(({ team }) => team === side) && { back: true }) }))
    state.doubled = [...(state.doubled ?? []), ...given]
    return back
  }

  /** Cancelled at its reveal: nothing is doubled, and the *double* given back applies again, unless its side has acted since. */
  private undoDuel({ doubled = [], returned = [] }: NonNullable<Asked['duel']>) {
    const { state } = this
    state.doubled = state.doubled?.filter(({ side }) => !doubled.includes(side))
    for (const action of returned) {
      const side = this.sides().find(({ id }) => id === action.team)
      if (!side || state.bought.some(({ team }) => team === side.id)) continue
      state.bought.push(action)
      if (action.free) side.free = readFree(side.free).filter((kind) => kind !== action.do)
    }
  }

  /**
   * When the actions next apply: to what is played or comes now, or only after a rising ladder, which has
   * none. Null when nothing else is left.
   */
  private actionsNext(): 'now' | 'later' | null {
    const { phase, round, roundIndex, plan } = this.state
    if (!round) return null
    const playing = (['intro', 'vote', ...asking].includes(phase) && !this.duelPlayed()) || this.goesOn()
    if (round.climbs ? !playing && this.nextInterlude() : playing || this.nextInterlude()) return 'now'
    const [next, ...others] = plan.slice(roundIndex + 1).map((_, i) => this.kindOfRound(roundIndex + 1 + i))
    if (next && next !== 'ladder' && !playing) return 'now'
    return [next, ...others].some((kind) => kind && kind !== 'ladder') ? 'later' : null
  }

  /** After a lone player, or the last member of a team, has been removed. */
  private forgetDuel() {
    const { state } = this
    const gone = (id: string) => !this.sides().some((side) => side.id === id)
    if (state.duel && gone(state.duel.challenger)) state.duel = null
    if (state.duel?.opponent && gone(state.duel.opponent)) state.duel.opponent = null
    const played = this.duelPlayed()
    if (!played || state.phase === 'reveal') return
    if (!gone(played.challenger) && !gone(played.opponent)) return
    this.log('duel-cancelled', { reason: 'a side has been removed' })
    const { paused } = state
    this.unpause()
    this.endInterlude()
    if (paused && !paused.resumeAt) this.pause(paused.auto)
  }

  /** The duel asked for at the ranking, or being played. */
  private duelView(): DuelView | null {
    const { state } = this
    const played = this.duelPlayed()
    const challenger = this.sideView((played ?? state.duel)?.challenger ?? null)
    const opponent = this.sideView((played ?? state.duel)?.opponent ?? null)
    // Removed since; or asked for at a ranking, and the star is shown first.
    if (!challenger || !opponent || state.phase === 'star') return null
    const view: DuelView = {
      ...{ challenger, opponent, options: played?.options ?? [], theme: played?.theme ?? null },
      doubles: this.sides().length > 2 && this.actionsNext() !== null,
    }
    if (state.phase === 'reveal') {
      const winner = state.history.at(-1)!.duel?.winner
      view.winner = !winner ? null : winner === challenger.id ? 'challenger' : 'opponent'
      view.doubled = (state.doubled ?? []).flatMap(({ side }) => this.sideView(side) ?? [])
    }
    return view
  }

  /** Actions are for the question after it: said as long as a duel can still come first. */
  private duelAhead(): boolean {
    const { state } = this
    if (this.duelPlayed()) return state.phase !== 'reveal'
    if (state.phase === 'ranking') return !!state.duel
    // A mini-game before a round comes after the ranking.
    if (state.phase !== 'reveal' || this.playsBetween() || this.sides().length < 2) return false
    return this.nextRound() === state.roundIndex + 1 && this.canDuel()
  }

  // --- Mystery star ----------------------------------------------------------------------

  /** Draws the picture of that number, and keeps the questions away from it. */
  private takeStar(id: number) {
    const { state, rules } = this
    delete state.star
    const drawn = drawStar(this.library, rules, state.settings, state.plan.length, this.askedSoFar(), id)
    if (!drawn) return
    state.star = drawn.star
    state.used.push(...drawn.keys)
    const { text, answer } = this.star()!
    this.log('star', { key: drawn.star.key, text, answer })
  }

  /** What a new star must not be: the questions of the running round, and every subject that has been asked. */
  private askedSoFar(): string[] {
    const { used, round, settings } = this.state
    const keys = [...used, ...(round?.keys ?? [])]
    const pictures = keys.flatMap((key) => {
      const question = this.find(plainKey(key))
      return question?.type === 'picture' ? sameSubject(this.library, settings.lang, question) : []
    })
    return [...keys, ...pictures]
  }

  /** The question that has its picture; null without a star, or once it has left the packs. */
  private star(): PictureQuestion | null {
    const question = this.state.star && this.find(this.state.star.key)
    return question?.type === 'picture' ? question : null
  }

  /** There is a star, and no screen has shown it yet. */
  private hidden(): boolean {
    const { star } = this.state
    return !!star && !star.over && !!this.star()
  }

  private goneTiles(): number[] {
    const { star, plan } = this.state
    const ranking = star!.round === undefined ? 0 : star!.round + 1
    return star!.order.slice(0, tilesGone(this.rules, ranking, plan.length - 1))
  }

  private starPoints() {
    return this.rules.star.points * (this.state.star!.order.length - this.goneTiles().length)
  }

  /** Some tiles leave, and each side has one more try; what was proposed before a restart is kept. */
  private openRanking(): { left: number; points: number } | null {
    const { star, roundIndex } = this.state
    if (!this.hidden()) return null
    if (star!.round !== roundIndex) {
      star!.round = roundIndex
      star!.named = []
    }
    return { left: star!.order.length - this.goneTiles().length, points: this.starPoints() }
  }

  /** The name that a side proposes for this ranking. */
  nameStar(id: string, text: string): ErrorCode | null {
    const { state } = this
    const { star, phase } = state
    const player = this.byId(id)
    if (!player || phase !== 'ranking' || !this.hidden() || !normalise(text)) return 'star-refused'
    const side = this.sideOf(player).id
    if (star!.named.some((one) => one.side === side)) return 'star-refused'
    star!.named.push({ side, by: id, nick: player.nick, text })
    this.log('star-name', { ...this.who(id), text, right: this.isStar(text) })
    this.events.save()
    // The main screen counts the names.
    this.events.progressed(player.team ? this.members(player.team).map((mate) => mate.id) : [id])
    return null
  }

  private isStar(text: string) {
    const { answer, accept = [] } = this.star()!
    return judgeTyped(text, [answer, ...accept]) !== 'wrong'
  }

  /** The ranking is over: did anybody find? */
  private settleStar(): boolean {
    const { star, roundIndex } = this.state
    if (!this.hidden() || star!.round !== roundIndex) return false
    const right = star!.named.filter(({ text }) => this.isStar(text)).map(({ side }) => side)
    const sides = this.sides().filter(({ id }) => right.includes(id))
    if (sides.length === 0) return false
    const points = this.starPoints()
    for (const side of sides) side.score += points
    star!.found = { round: roundIndex, sides: sides.map(({ id }) => id), points }
    star!.over = true
    this.noteRanking()
    const by = sides.map(({ id }) => this.nameOf(id))
    this.log('star-found', { by, points, ranking: ranking(this.standings()) })
    return true
  }

  /** The whole picture, once found, or before the podium. */
  private showStar() {
    const { star } = this.state
    if (!star!.over) this.log('star-shown', { answer: this.star()!.answer })
    star!.over = true
    this.enter('star', this.rules.star.shown)
    this.events.save()
  }

  private afterStar() {
    return this.kindOfRound(this.state.roundIndex + 1) ? this.beginRound() : this.finish()
  }

  /** What the server must give to the main screen: a file, or a free picture that it asks for. */
  starSource(id: number): { file: string } | { url: string } | null {
    const { state } = this
    const question = state.star?.id === id && running.includes(state.phase) ? this.star() : null
    if (!question) return null
    const file = this.library.file(state.settings.lang, question.key)
    return file ? { file } : question.url ? { url: question.url } : null
  }

  /** The server cannot have that picture. Once some of it was to be seen, it is too late for another one. */
  starLost(id: number) {
    const { star } = this.state
    if (star?.id !== id || star.round !== undefined || star.over) return
    this.takeStar(id + 1)
    this.log('star-lost', { key: star.key, by: this.state.star?.key ?? null })
    this.events.save()
    this.events.changed()
  }

  private starView(): StarView | null {
    const { state } = this
    const { star, phase } = state
    const question = running.includes(phase) ? this.star() : null
    if (!question || (phase !== 'star' && !this.hidden())) return null
    const { found } = star!
    const { answer, credit = null, text } = question
    return {
      id: star!.id,
      text,
      open: this.goneTiles(),
      points: this.starPoints(),
      result:
        phase === 'star'
          ? { answer, credit, by: this.ranked().flatMap(({ id }) => (found?.sides.includes(id) ? this.sideView(id)! : [])), points: found?.points ?? 0 }
          : null,
    }
  }

  /** What the side of a phone has proposed: at the ranking, then while the next round is announced. */
  private namedView(player: Player): StarView['mine'] {
    const { star, phase } = this.state
    const own = star!.named.find(({ side }) => side === this.sideOf(player).id)
    if (!own || !['ranking', 'intro'].includes(phase)) return null
    return { text: own.text, by: player.team ? own.nick : null, wrong: phase === 'intro' }
  }

  // --- Shared pot ------------------------------------------------------------------------

  /** The round drawn at the start begins: a later one takes its place when it cannot be a pot. */
  private openPot(round: Round) {
    const { state } = this
    if (potKinds.includes(round.kind as Kind) && this.sides().length >= leastSides) round.pot = true
    else state.pot = drawPot(state.settings, state.plan, state.roundIndex + 1)
  }

  private sharedView = (sides: number) => ({ sides, points: sides && potShare(this.rules, sides) })

  /** Between how many sides the question is shared: a team votes, or needs one right answer. */
  private countShares({ outcomes }: Asked, question: Playable): number {
    return this.sides().filter(({ id }) => {
      const own = Object.entries(outcomes).filter(([, { side }]) => side === id)
      const [first] = question.type === 'truefalse' ? this.votes(id, outcomes) : []
      const counted = question.type === 'truefalse' ? own.filter(([by]) => by === first?.id) : own
      return counted.some(([, { verdict }]) => verdict === 'right' || verdict === 'close')
    }).length
  }

  // --- Bonus tokens ----------------------------------------------------------------------

  /** Only during the intro of a round that has points of its own to multiply. */
  private tokensOpen() {
    const { settings, phase, interlude, round } = this.state
    return !!settings.tokens && phase === 'intro' && !interlude && !!round && !round.climbs
  }

  /** Places a token on the round, or takes back the one of the side. */
  placeToken(id: string, on: boolean): ErrorCode | null {
    const { state, rules } = this
    const player = this.byId(id)
    if (!player || !this.tokensOpen()) return 'token-refused'
    const side = this.sideOf(player).id
    const placed = tokenOn(state.tokens, side, state.roundIndex)
    // Tapped twice, or a team-mate was quicker: the phone shows it.
    if (on === !!placed) return null
    if (placed && !this.canTakeBack(placed, id)) return 'token-refused'
    if (on && tokensLeft(rules, state.tokens, side) < 1) return 'token-refused'
    state.tokens = (state.tokens ?? []).filter((token) => token !== placed)
    if (on) state.tokens.push({ side, round: state.roundIndex, by: id, nick: player.nick })
    this.log('token', { ...this.who(id), on, round: state.roundIndex + 1 })
    this.events.save()
    this.events.told(player.team ? this.members(player.team).map((mate) => mate.id) : [id])
    return null
  }

  private canTakeBack({ by }: Token, id: string) {
    return by === id || !this.byId(by)
  }

  /** The sides whose gains are multiplied, for the running question. */
  private boosted(): string[] {
    const { tokens = [], roundIndex, interlude } = this.state
    return interlude ? [] : tokens.filter(({ round }) => round === roundIndex).map(({ side }) => side)
  }

  private boostOf(side: string, { tokens }: Asked) {
    return tokens?.includes(side) ? this.rules.tokens.gain : 1
  }

  /** The questions of a round that have been revealed, whatever interrupted it left out. */
  private revealedIn(round: number) {
    const { history } = this.state
    return history.filter((one) => one.round === round && one.kind !== 'mini' && one.kind !== 'duel')
  }

  /** The round is over: was it cancelled, or cut short for want of questions? */
  private returnTokens() {
    const { round, roundIndex, tokens = [] } = this.state
    const placed = tokens.filter((token) => token.round === roundIndex && !token.back)
    if (!round || placed.length === 0) return
    const cut = round.keys.length < (round.size ?? 0)
    if (!cut && this.revealedIn(roundIndex).some(counts)) return
    for (const token of placed) token.back = true
    const sides = placed.flatMap(({ side }) => this.nameOf(side) ?? [])
    this.log('tokens-back', { round: roundIndex + 1, sides, reason: cut ? 'cut short' : 'cancelled' })
  }

  private tokenView(id: string, side: string): TokenView | null {
    const { settings, tokens, roundIndex, interlude } = this.state
    if (!settings.tokens) return null
    const placed = interlude ? undefined : tokenOn(tokens, side, roundIndex)
    return {
      left: tokensLeft(this.rules, tokens, side),
      open: this.tokensOpen(),
      by: placed ? (this.byId(placed.by)?.nick ?? placed.nick) : null,
      own: !!placed && this.canTakeBack(placed, id),
      back: !!placed?.back,
    }
  }

  /** Told to the room once the first question of the round is over, not before. */
  private tokensShown({ round, tokens = [] }: Asked): SideView[] {
    if (round === undefined || this.revealedIn(round).length !== 1) return []
    return this.ranked().flatMap(({ id }) => (tokens.includes(id) ? this.sideView(id)! : []))
  }

  // --- Draw ------------------------------------------------------------------------------

  /** Nobody chooses a theme before such a round. */
  private withoutTheme(kind: Kind) {
    return themeless(kind) || !!this.state.settings.mixed
  }

  /** Null: from every theme. `asked`: the questions of the round that are already played. */
  private drawQuestions(
    kind: Source,
    theme: string | null,
    count: number,
    asked: string[] = [],
    allowed: (question: Question) => boolean = () => true,
  ): string[] {
    const { level = null, history } = this.state
    const pool = this.available(kind).filter((one) => (theme === null || one.theme === theme) && allowed(one))
    const seen = new Map<string, number>()
    for (const { key } of history) {
      const past = this.themeOf(this.find(key))
      if (past !== null) seen.set(past, (seen.get(past) ?? 0) + 1)
    }
    if (kind === 'pair') return drawGroup(pool, count, seen).map(({ key }) => key)
    return drawFrom(pool, count, {
      asked: asked.flatMap((key) => (this.find(key) as Question | undefined) ?? []),
      level: kind !== 'clear' && everyLevel(kind) ? null : level,
      reach: this.rules.adaptive.reach,
      seen,
      rising: kind === 'risk',
    }).map(({ key }) => key)
  }

  /**
   * Some questions of a round, from that one on, give their place to others, with a music, a picture or a
   * video. `places`: of those drawn before, which these replace.
   */
  private welcome(round: Round, size: number, from = 0, places?: number[]) {
    const { kind, theme } = round
    const asked = round.keys.slice(0, from)
    const guests = this.drawGuests(kind, theme, asked, places?.length ?? guestsIn(this.rules, size))
    if (guests.length === 0) return
    let own = this.drawQuestions(kind as Kind, theme, size - guests.length, [...asked, ...guests])
    // Too few of its own questions: it is a shorter round, not one of music.
    while (!places && guests.length > guestsIn(this.rules, own.length + guests.length)) guests.pop()
    const questions = (keys: string[]) => keys.map((key) => this.find(key) as Question)
    const mixed = mix(questions(own), questions(guests), kind === 'risk', places)
    round.keys = [...asked, ...mixed.map(({ key }) => key)]
  }

  /** The kinds that a round welcomes, in turn. */
  private drawGuests(kind: Kind | Interlude, theme: string | null, asked: string[], count: number): string[] {
    const { settings } = this.state
    if (!settings.guests || count === 0) return []
    const seen = asked.map((key) => this.sourceOf(this.find(key), kind))
    const times = (source: Source) => seen.filter((one) => one === source).length
    const sources = shuffle(hosts[kind] ?? [])
      .map((one): Source => (kind === 'risk' && one === 'picture' ? 'clear' : one))
      .sort((a, b) => times(a) - times(b))
    const guests: string[] = []
    while (guests.length < count && sources.length > 0) {
      const source = sources.shift()!
      const round = [...asked, ...guests]
      const [key] = this.drawQuestions(source, theme, 1, round, this.spare(round))
      if (key === undefined) continue
      guests.push(key)
      sources.push(source)
    }
    return guests
  }

  private sourceOf(question: Playable | undefined, round = this.state.round!.kind): Source {
    if (question?.type === 'game' && question.shows === 'picture') return 'clear'
    return kindIn(round, question) as Kind
  }

  /** Is it neither in these questions, nor one that the rounds to come need? */
  private spare(taken: string[]): (question: Question) => boolean {
    const { plan, roundIndex, settings } = this.state
    const marks = this.marksOf(taken)
    const coming = plan.slice(roundIndex + 1).filter((kind) => waits(kind))
    for (const kind of new Set(coming)) {
      const left = this.available(kind).filter((one) => !this.marks(one).some((mark) => marks.has(mark)))
      const needed = this.size(kind) * coming.filter((one) => one === kind).length
      const themes = Map.groupBy(left, ({ theme }) => (settings.mixed ? '' : theme))
      for (const questions of themes.values()) {
        if (questions.length <= needed) for (const one of questions) for (const mark of this.marks(one)) marks.add(mark)
      }
    }
    return (question) => !this.marks(question).some((mark) => marks.has(mark))
  }

  private themeOf(question: Playable | undefined): string | null {
    return question && 'theme' in question ? question.theme : null
  }

  private drawSteps(): string[] {
    const pool = shuffle(this.available('ladder'))
    return drawLadder(pool, this.rules.kinds.ladder.questions).map(({ key }) => key)
  }

  private drawGrids(): string[] {
    const { difficulty } = this.state.settings
    return Array.from({ length: this.size('sudoku') }, () =>
      sudokuKey(makeSudoku(difficulty, shuffle)),
    )
  }

  private drawFlags(count: number, asked: string[] = []): string[] {
    const { settings, level = null, used } = this.state
    const { difficulty } = settings
    const { reach } = this.rules.adaptive
    return drawFlags({ count, levels: this.levels(), level, reach, difficulty, asked, used })
  }

  private find(key: string): Playable | undefined {
    const sudoku = readSudoku(key)
    const { lang, kinds } = this.state.settings
    if (sudoku) {
      // Where it is a kind of round, it is not a mini-game.
      const mini = !kinds.includes('sudoku') && { mini: true as const }
      return { type: 'sudoku', key, text: 'Sudoku', ...mini, ...sudoku }
    }
    const letters = readLetters(key)
    if (letters) {
      const text = lang === 'fr' ? 'La lettre' : 'The letter'
      return { type: 'letters', key, text: `${text} ${letters.letter}`, ...letters }
    }
    const puzzle = readMini(key)
    if (puzzle) {
      return { type: 'mini', key, text: lang === 'fr' ? 'Mini-jeu' : 'Mini-game', ...puzzle }
    }
    const flag = readFlag(key, lang)
    if (flag) return flag
    const own = this.ownTracks.get(key)
    if (own) return own
    return this.library.get(lang, key)
  }

  private question(): Playable {
    return this.find(this.state.current!.key)!
  }

  /** The kind of the running question, or of the next one: not that of its round when this one welcomes it. */
  private kindAsked(): Kind | Interlude | undefined {
    const { current, round } = this.state
    return round?.kind && kindIn(round.kind, current ? this.find(current.key) : undefined)
  }

  private limit(deal = this.state.current?.deal, kind = this.kindAsked()!) {
    if (deal?.count) return chainTimes(this.rules, deal.count).limit
    const { interlude } = this.state
    const { kinds, minigames } = this.rules
    if (interlude?.kind === 'mini') return minigames.limits[interlude.game]
    return kinds[kind === 'duel' ? 'risk' : (kind as Kind)].limit
  }

  /** Seconds before the answers open: a chain of memory shows its questions, *what happens next* its scene. */
  private reading() {
    const count = this.state.current!.deal?.count
    const question = this.question()
    if (question.type === 'witness') return question.cut - question.start
    return count ? chainTimes(this.rules, count).reading : readingOf(this.rules, this.kindAsked()!)
  }

  /** Draws the order of the choices or of the items, once: every screen shows the same one. */
  private deal() {
    const { state } = this
    const key = state.round!.keys[state.round!.index]!
    const question = this.find(key)!
    let deal: Deal | null = null
    if (question.type === 'choice') {
      const choices = shuffle([question.answer, ...question.wrong])
      const two = [choices.indexOf(question.answer), choices.indexOf(question.wrong[0]!)]
      deal = { choices, two: two.sort((a, b) => a - b) }
    } else if (question.type === 'order') {
      const labels = question.items.map(({ label }) => label)
      let choices = labels
      while (choices.every((label, i) => label === labels[i])) choices = shuffle(labels)
      deal = { choices, two: [] }
    } else if (question.type === 'witness') {
      deal = { choices: shuffle([question.answer, ...question.wrong]), two: [] }
    } else if (titled(question)) {
      deal = { choices: this.trackChoices(question), two: [] }
    } else if (question.type === 'list') {
      deal = { choices: shuffle([...question.fits, question.intruder]), two: [] }
    } else if (question.type === 'pair') {
      deal = { choices: pairChoices(question), two: [] }
    } else if (question.type === 'chain') {
      const { difficulty } = state.settings
      deal = { choices: [], two: [], count: chainLength(this.rules, difficulty, state.level) }
    } else if (question.type === 'flag') {
      deal = { choices: shuffle([question.answer, ...question.wrong]), two: [] }
    }
    state.used.push(key)
    state.current = {
      id: state.nextId++,
      key,
      deal,
      openAt: 0,
      participants: [],
      answers: {},
    }
  }

  private trackChoices(question: TitledQuestion): string[] {
    return shuffle([labelOf(question), ...(question.wrong ?? this.otherTitles(question))])
  }

  private otherTitles(question: TitledQuestion): string[] {
    const { settings, used } = this.state
    const { own, all } = this.titles(this.sourceOf(question))
    const known = (one: TitledQuestion) => this.library.known(settings.lang, one)
    const right = this.titleOf(question)
    const played = this.titlesOf(used)
    const playable = own.get(shelf(question))
    const titles = [...all.get(shelf(question))!].flatMap(([title, one]): Title[] => {
      if (title === right) return []
      const label = labelOf(one)
      const rank = played.has(title) ? 2 : playable?.has(title) ? 0 : 1
      return [{ question: one, label, rank, known: known(one) }]
    })
    const from = { question, known: known(question) }
    return wrongTitles(from, titles, leastTracks - 1, settings.difficulty)
  }

  // --- Blind test and clips --------------------------------------------------------------------------

  /** The files that the main screen can play: only before the start, so that the plan counts them. */
  setTracks(paths: string[]): { themes: Record<string, number>; ignored: number } | null {
    const { state } = this
    if (state.phase !== 'lobby' || !state.settings.ownMusic) return null
    state.tracks = paths.filter(readTrack)
    this.readTracks()
    const themes: Record<string, number> = {}
    for (const { theme } of this.ownTracks.values()) themes[theme] = (themes[theme] ?? 0) + 1
    this.log('tracks', { themes, ignored: paths.length - state.tracks.length })
    this.events.save()
    this.events.changed()
    return { themes, ignored: paths.length - state.tracks.length }
  }

  private readTracks() {
    const { settings, tracks = [] } = this.state
    this.ownTracks = new Map(
      tracks.map((path) => {
        const key = `local/${path}`
        const question = trackQuestion(readTrack(path)!, key, settings.lang)
        return [key, { ...this.library.withNames(settings.lang, question), local: path }]
      }),
    )
    this.titlesByKind.clear()
    this.stock.clear()
    this.startable = null
  }

  /** Whether the settings and the packs, or the folder of the admin, give a game to play. */
  private canStart(): boolean {
    return (this.startable ??= !this.waitsForFolder() && this.plan().length > 0)
  }

  /** The admin has said that the music is on their computer, and has not chosen its folder. */
  private waitsForFolder(): boolean {
    const { settings, tracks } = this.state
    return !!settings.ownMusic && canCome(settings, 'music') && !tracks?.length
  }

  private plan(): Kind[] {
    const { rounds, kinds } = this.state.settings
    return planKinds(rounds, kinds.map((kind) => ({ kind, themes: this.stockOf(kind) })))
  }

  private needsTrack(): boolean {
    const { current } = this.state
    if (!waits(this.kindAsked()) || !current) return false
    return !(this.track?.id === current.id && this.track.ok)
  }

  /** The phones have had their time; the main screen has a little more, then the game pauses. */
  private waitForTrack(): boolean {
    if (!this.needsTrack()) return false
    const { state, rules } = this
    const { readyWait, trackWait, clipWait } = rules.network
    // An advertisement may come before a clip.
    const most = isClip(this.kindAsked()) ? clipWait : trackWait
    if (state.endsAt! < this.loadingSince + most * 1000) {
      this.enterUntil('loading', this.loadingSince + Math.max(readyWait, most) * 1000)
    } else {
      this.pauseForMusic()
    }
    return true
  }

  /** Said by the main screen: a failure as early as the reveal before, a success once it matters. */
  markTrack(id: number, ok: boolean, start?: number) {
    const { state } = this
    if (!waits(this.kindAsked()) || state.current?.id !== id) return
    this.log(this.pictureView() ? 'picture' : 'excerpt', { question: id, key: state.current.key, ok, start }, ok && start === undefined ? 'debug' : 'info')
    if (state.phase === 'reading' || state.phase === 'question') {
      // Reloaded or stuck in the middle of the question: nobody hears or sees it any more.
      if (!ok && !state.paused) this.pauseForMusic()
      else if (ok && state.paused?.music) this.resume()
      return
    }
    if (state.phase === 'sequel') {
      // Nothing more to see: the answer says it in words.
      if (!ok && !state.paused) this.reveal()
      return
    }
    // Its sound may be switched off until then.
    if (ok && state.phase !== 'loading') return
    // Another main screen can play it.
    if (!ok && !this.needsTrack()) return
    this.track = { id, ok }
    if (state.phase !== 'loading') return
    if (state.paused?.music) this.resume()
    else if (!ok && !state.paused) this.replaceTrack()
    else this.checkProgress()
  }

  private pauseForMusic() {
    this.log(this.pictureView() ? 'no-picture' : 'no-excerpt', { question: this.state.current?.id })
    this.pause(true)
    this.state.paused!.music = true
  }

  /** A main screen has just been opened, perhaps in the place of the one that had the excerpt. */
  forgetTrack() {
    this.track = null
  }

  /**
   * Nobody has heard or seen it: another one, of the same kind, and theme if there is one, takes its place.
   * In a round that only welcomes it, one of this round when there is none.
   */
  private replaceTrack(failed = true) {
    const { state } = this
    const round = state.round!
    if (failed) this.failures++
    const lost = this.find(round.keys[round.index]!) as Question
    const source = this.sourceOf(lost)
    const welcomed = source !== round.kind
    const drawn = this.marksOf(round.keys)
    const spare = welcomed ? this.spare(round.keys) : (one: Question) => !this.marks(one).some((mark) => drawn.has(mark))
    const others = this.available(source).filter(spare)
    const same = others.filter((one) => one.theme === lost.theme)
    const pool = same.length > 0 || round.theme !== null ? same : others
    const { level = null } = state
    const { reach } = this.rules.adaptive
    let [other] = this.failures < maxFailures ? drawFrom(pool, 1, { level, reach }) : []
    if (!other && welcomed) {
      this.failures = 0
      const own = this.available(round.kind as Kind).filter(
        (one) => !round.keys.includes(one.key) && [null, one.theme].includes(round.theme),
      )
      // As difficult, where the difficulty rises.
      ;[other] = drawFrom(own, 1, { level: level ?? (lost.difficulty || null), reach })
    }
    this.log('replaced', { question: state.current!.id, key: state.current!.key, by: other?.key ?? null })
    if (other) round.keys[round.index] = other.key
    else if (this.failures < maxFailures) round.keys.splice(round.index, 1)
    else round.keys.length = round.index
    if (!round.keys[round.index]) {
      // For the screens, which count from the last question played.
      round.index = Math.max(0, round.index - 1)
      this.failures = 0
      return this.enterRanking()
    }
    this.deal()
    this.events.prepare(this.questionView()!)
    this.enterLoading()
  }

  /** Where the main screen finds the excerpt of the running question, or of the next one. */
  private trackView(): TrackView | null {
    const { current, phase } = this.state
    if (!isPlayed(this.kindAsked()) || !current || !running.includes(phase)) return null
    const question = this.question() as PlayedQuestion
    const { start = null } = question
    const { id } = current
    if (filmed(question)) {
      const { media, youtube = null } = question
      const source = media === undefined ? { from: 'youtube' as const, ref: youtube } : { from: 'video' as const, ref: null }
      if (question.type !== 'witness') return { id, ...source, start }
      const { cut, end } = question
      return { id, ...source, start, length: cut - question.start, sequel: end - cut }
    }
    if (question.type === 'game' && !isSound(question.shows)) return null
    const { deezer, local } = question as AudioQuestion
    if (deezer !== undefined) return { id, from: 'deezer', ref: String(deezer), start }
    if (local !== undefined) return { id, from: 'local', ref: local, start }
    return { id, from: 'server', ref: null, start }
  }

  /** Likewise for a picture; `revealed`: that of the question on the screen. */
  private pictureView(revealed = false): PictureView | null {
    const { current, phase, history } = this.state
    if (!running.includes(phase)) return null
    const from = revealed ? (phase === 'reveal' ? history.at(-1) : null) : current
    const question = from && this.find(from.key)
    if (question?.type === 'game' && !isSound(question.shows)) {
      return { id: from!.id!, url: question.url ?? null, effect: question.shows === 'logo' ? 'logo' : 'none' }
    }
    if (question?.type !== 'picture') return null
    return { id: from!.id!, url: question.url ?? null, effect: question.effect ?? 'blur' }
  }

  /** The key of a question of this game, the running one or an older one. */
  private keyOf(id: number): string | undefined {
    const { current, history } = this.state
    return current?.id === id ? current.key : history.findLast((asked) => asked.id === id)?.key
  }

  /** What the server must give of a picture: a file, or a film whose poster it asks for. */
  pictureSource(id: number): { file: string | null; tmdb?: number; lang: string } | null {
    const { lang } = this.state.settings
    const key = this.keyOf(id)
    const question = key && this.find(key)
    if (question && question.type === 'game' && !isSound(question.shows)) return { file: this.library.file(lang, question.key), lang }
    if (!question || question.type !== 'picture') return null
    const { tmdb } = question
    return { file: this.library.file(lang, question.key), lang, ...(tmdb !== undefined && { tmdb }) }
  }

  /** Whose flag a screen asks for: it only knows the number of the question and the place. */
  flagAt(id: number, place: string): { code: string; grey: boolean } | null {
    const { current, history } = this.state
    const running = current?.id === id
    const asked = running ? current : history.findLast((one) => one.id === id)
    const question = asked && this.find(asked.key)
    if (question?.type !== 'flag') return null
    const { shown, grey = false, flags, pick } = question
    if (place === 'shown') return shown ? { code: shown, grey } : null
    if (place === 'colours') return shown && !running ? { code: shown, grey: false } : null
    // Next to its name, a flag would answer the question.
    if (running && !pick) return null
    const code = /^[0-3]$/.test(place) ? flags?.[asked!.deal!.choices[Number(place)]!] : undefined
    return code ? { code, grey: false } : null
  }

  /** The file of the running question, when it is on the server. */
  trackFile(id: number): string | null {
    const { current, settings } = this.state
    return current?.id === id ? this.library.file(settings.lang, current.key) : null
  }

  private enterLoading() {
    this.loadingSince = Date.now()
    if (waits(this.kindAsked())) {
      const { current } = this.state
      if (this.track?.id === current!.id && !this.track.ok) return this.replaceTrack()
    }
    this.enter('loading', this.rules.network.readyWait)
    this.checkProgress()
  }

  private enterReading() {
    const { state } = this
    this.failures = 0
    this.progress.clear()
    state.current!.participants = state.players.map(({ id }) => id)
    this.prepareClimbs()
    state.current!.openAt = Date.now() + this.reading() * 1000
    this.log('question', this.questionLine())
    this.enterUntil('reading', state.current!.openAt)
    this.events.save()
  }

  private questionLine(): Fields {
    const { id, key, participants } = this.state.current!
    const question = this.question()
    const difficulty = 'difficulty' in question ? question.difficulty : undefined
    const shown = { ...this.questionView(), id: undefined }
    if (question.type === 'flag') {
      // The names, rather than the addresses that the screens get.
      Object.assign(shown, { choices: this.state.current!.deal!.choices, flags: undefined })
    }
    return { question: id, key, ...shown, difficulty, right: this.solution(question), players: participants.length }
  }

  /** Writes why an answer does not count. Phones repeat theirs until they know that it has arrived. */
  private turnDown(id: string, question: number, answer: Answer, claimed: number, reason: string) {
    const { current, history } = this.state
    const now = current?.id === question ? current : null
    const past = now ? undefined : history.findLast((asked) => asked.id === question)
    const repeated = id in (now?.answers ?? past?.outcomes ?? {})
    this.log(
      'not-counted',
      {
        ...this.who(id),
        question,
        answer: inClear(answer, (now ?? past)?.deal),
        claimed,
        reason: repeated ? 'repeated' : reason,
      },
      repeated || answer.mode === 'pass' ? 'debug' : 'info',
    )
    return true
  }

  answer(id: string, questionId: number, answer: Answer, claimed: number): boolean {
    const { state, rules } = this
    const { current } = state
    const refuse = (reason: string) => this.turnDown(id, questionId, answer, claimed, reason)
    if (!current || current.id !== questionId) return refuse('late')
    if (!current.participants.includes(id) || current.answers[id]) {
      return refuse(current.openAt ? 'not-playing' : 'early')
    }
    if (state.phase === 'vote' || state.phase === 'sequel') return refuse('late')
    const now = state.paused ? (state.paused.resumeAt ?? state.paused.at) : Date.now()
    const elapsed = (now - current.openAt) / 1000
    // The phone's clock can run a little ahead of the server's.
    if (state.phase === 'reading' ? elapsed < -1 : !['question', 'holding'].includes(state.phase)) {
      refuse('early')
      return false
    }
    const seconds = Math.max(0, Math.min(Math.max(claimed, elapsed - rules.network.grace), elapsed))
    const limit = this.limitOf(id)
    if (claimed < 0 || seconds > limit) return refuse(claimed < 0 ? 'early' : 'late')
    if (!this.fits(id, answer)) return refuse('not-offered')
    // The phone gave up before it knew that a lifeline had given it more time.
    if (answer.mode === 'pass' && claimed === this.limit() && limit > claimed) return refuse('more-time')
    const silent = answer.mode === 'pass' && claimed >= limit
    current.answers[id] = { answer, seconds, ...(silent && { silent }) }
    const said = { mode: answer.mode, answer: inClear(answer, current.deal), claimed, seconds, silent }
    this.log('answer', { ...this.who(id), question: questionId, ...said })
    if (this.observed()) this.events.changed()
    else this.events.progressed(this.informed(id))
    this.checkProgress()
    return true
  }

  /** A question with choices that leaves no choice of risk. */
  private onlyFour(): boolean {
    const { kind, pot } = this.state.round!
    return kind === 'duel' || (kind === 'risk' && !!pot)
  }

  /** Is this kind of answer offered by the running question? */
  private fits(id: string, answer: Answer): boolean {
    const question = this.question()
    const deal = this.state.current!.deal
    if (this.state.round!.climbs) {
      const side = this.sideOf(this.byId(id)!).id
      if (answer.mode === 'pass') return true
      if (answer.mode === 'stop') return this.state.round!.climbs[side]?.left === null
      if (answer.mode !== 'four' || deal!.choices[answer.choice] === undefined) return false
      return this.choicesOf(side)?.includes(answer.choice) ?? true
    }
    if (this.onlyFour() && !['pass', 'four'].includes(answer.mode)) return false
    switch (answer.mode) {
      case 'pass':
        return true
      case 'stop':
        return false
      case 'bool':
        return question.type === 'truefalse'
      case 'two':
        return deal?.two.includes(answer.choice) ?? false
      case 'four':
        return question.type !== 'list' && deal?.choices[answer.choice] !== undefined
      case 'typed':
        if (!answer.text.trim()) return false
        if (question.type === 'audio') return !question.artist
        if (['hints', 'picture', 'clip', 'game'].includes(question.type)) return true
        return question.type === 'choice' && question.typed !== false
      case 'song':
        return (
          question.type === 'audio' &&
          !!question.artist &&
          !!(answer.artist.trim() || answer.title.trim())
        )
      case 'number':
        return question.type === 'estimate' || question.type === 'year'
      case 'order':
        return (
          question.type === 'order' &&
          answer.order.length === question.items.length &&
          question.items.every((_, i) => answer.order.includes(i))
        )
      case 'picks':
        return (
          question.type === 'list' &&
          answer.picks.length > 0 &&
          new Set(answer.picks).size === answer.picks.length &&
          answer.picks.every((i) => deal!.choices[i] !== undefined)
        )
      case 'chain':
        return (
          question.type === 'chain' &&
          answer.texts.length === deal!.count &&
          answer.texts.some((text) => text.trim())
        )
      case 'grid': {
        if (question.type !== 'sudoku') return false
        const { givens } = question
        const { cells } = answer
        return (
          cells.length === givens.length &&
          cells.every((n, i) => n <= Math.sqrt(givens.length) && (!givens[i] || n === givens[i])) &&
          cells.some((n, i) => n > 0 && !givens[i])
        )
      }
      case 'words':
        return (
          question.type === 'letters' &&
          answer.words.length === perLetter &&
          answer.words.some((word) => normalise(word))
        )
      case 'mini':
        return question.type === 'mini' && answer.play.length > 0 && playFits(question.items, answer.play)
    }
  }

  private closeQuestion() {
    // Phones report at the limit even without an answer: this wait only covers the late ones.
    if (this.silent().length === 0) return this.close()
    // Nor is it worth waiting for a phone that left before this question.
    const from = this.state.current!.openAt - this.reading() * 1000
    const reachable = this.silent().some((id) => (this.presence.get(id)?.lastSeen ?? 0) >= from)
    if (!reachable) return this.close()
    this.enter('holding', this.rules.network.grace)
  }

  /** The answers are in: the reveal, or first the vote on the words that no list knows, or the rest of a scene. */
  private close() {
    if (this.openVote()) return
    const question = this.question()
    if (question.type !== 'witness') return this.reveal()
    this.enter('sequel', rewind + question.end - question.cut)
    this.events.save()
  }

  // --- Categories ----------------------------------------------------------------------------

  private readonly sideId = (id: string) => this.sideOf(this.byId(id)!).id
  private readonly exists = (id: string) => this.byId(id) !== undefined

  /** Says whether there is something to vote on, and somebody to do it. */
  private openVote(): boolean {
    const { state } = this
    const current = state.current!
    const question = this.question()
    if (question.type !== 'letters') return false
    const answers = Object.fromEntries(
      Object.entries(current.answers).filter(([id]) => this.exists(id)),
    )
    const words = gather(question, answers, state.settings.lang, this.lists)
    current.vote = this.ballots(words)
    const { ballots } = current.vote
    if (!Object.keys(ballots).some((id) => this.here(id))) return false
    this.log('vote', {
      question: current.id,
      words: words
        .filter((word) => word.state === 'doubtful')
        .map((word) => this.wordLine(question, word)),
      voters: Object.entries(ballots).map(([id, ballot]) => ({
        ...this.who(id),
        words: ballot.map((at) => words[at]!.text),
      })),
    })
    // Everybody judges at their own pace: it ends with the last of them.
    this.enter('vote', null)
    this.events.save()
    return true
  }

  /** Whoever is away for now has words too, to find on coming back: only who is here is waited for. */
  private ballots(words: Word[]): Vote {
    const ids = this.state.players.map(({ id }) => id)
    const here = ids.filter((id) => this.here(id))
    const share = (voters: string[]) => shareOut(words, voters, this.sideId, this.rules.kinds.letters.votes)
    // After a restart, nobody is back yet.
    const ballots = share(here.length > 0 ? here : ids)
    for (const id of ids) if (here.length > 0 && !here.includes(id)) Object.assign(ballots, share([id]))
    return { words, ballots, said: {} }
  }

  /** For the journal. */
  private wordLine({ categories }: LettersQuestion, word: Word): Fields {
    const by = word.by.flatMap((id) => this.byId(id)?.nick ?? [])
    return { category: categories[word.category], text: word.text, by, state: word.state }
  }

  vote(id: string, questionId: number, word: number, ok: boolean) {
    const { phase, paused, current } = this.state
    const vote = current?.vote
    if (phase !== 'vote' || paused || current?.id !== questionId || !this.exists(id)) return
    if (!vote?.ballots[id]?.includes(word)) return
    vote.said[id] = { ...vote.said[id], [word]: ok }
    this.log('voted', { ...this.who(id), question: questionId, word: vote.words[word]!.text, ok })
    this.events.progressed([id])
    this.checkProgress()
  }

  /** The player leaves to the others the words not judged. */
  endVote(id: string, questionId: number) {
    const { phase, paused, current } = this.state
    const vote = current?.vote
    if (phase !== 'vote' || paused || current?.id !== questionId || !this.exists(id)) return
    if (!vote?.ballots[id] || vote.done?.includes(id)) return
    vote.done = [...(vote.done ?? []), id]
    this.log('vote-ended', { ...this.who(id), question: questionId })
    this.events.progressed([id])
    this.checkProgress()
  }

  private jury(): { id: string; done: boolean }[] {
    const ids = Object.keys(this.state.current?.vote?.ballots ?? {})
    return ids.flatMap((id) => (this.exists(id) ? [{ id, done: this.hasJudged(id) }] : []))
  }
  private hasJudged(id: string): boolean {
    const { said, done } = this.state.current!.vote!
    return !!done?.includes(id) || this.ballot(id).every((at) => at in (said[id] ?? {}))
  }

  /** The words that a player has to judge, without those of the players removed since. */
  private ballot(id: string): number[] {
    const { words, ballots } = this.state.current!.vote!
    return (ballots[id] ?? []).filter((at) => this.stands(words[at]!))
  }

  private readonly stands = (word: Word) => word.by.some(this.exists)

  /** Nothing during a pause: nobody uses it to think. */
  private voteView(id: string): PlayerView['vote'] {
    const { phase, paused, current, settings } = this.state
    if (phase !== 'vote' || paused) return null
    const { words, said } = current!.vote!
    const question = this.question() as LettersQuestion
    const label = (category: number) => categoryNames[settings.lang][question.categories[category]!]
    const side = this.sideId(id)
    return {
      words: this.ballot(id).map((at) => {
        const { category, text } = words[at]!
        return { id: at, category: label(category), text, said: said[id]?.[at] ?? null }
      }),
      own: words
        .filter((word) => word.state === 'doubtful' && word.by.some((by) => this.exists(by) && this.sideId(by) === side))
        .sort((a, b) => a.category - b.category)
        .map(({ category, text }) => ({ category: label(category), text })),
      done: this.hasJudged(id),
    }
  }

  /** By the sides of that moment: a player may have been removed since. */
  private pointsOfWord({ double, outcomes }: Asked, boost = 1) {
    const sideOf = (id: string) => outcomes[id]?.side ?? id
    return (word: Word) => Math.round(worth(this.rules, word, sideOf) * (double ? 2 : 1) * boost)
  }

  /** The best word of the side in each category. Nothing to gain by being quick, nor to lose. */
  private scoreWords(side: Side, asked: Asked) {
    const team = this.members(side.id).map(({ id }) => id)
    const members = (team.length > 0 ? team : [side.id]).filter((id) => asked.outcomes[id])
    if (members.length === 0) return
    const won = sideWins(this.rules, asked.words!, members, this.sideId)
    const points = Math.round(won.points * (asked.double ? 2 : 1) * this.boostOf(side.id, asked))
    side.score += points
    asked.gains[side.id] = { points, bonus: 0, seconds: null, delta: points }
    if (won.by !== null) asked.gains[side.id]!.by = won.by
  }

  private reveal() {
    const { state, rules } = this
    const { current, round } = state
    const question = this.question()
    const double = this.isDouble()
    const duel = this.duelPlayed()
    const outcomes: Record<string, Outcome> = {}
    const gains: Record<string, Gain> = {}
    const words = current!.vote && settle(current!.vote, this.exists)
    for (const [id, given] of Object.entries(current!.answers)) {
      const player = this.byId(id)
      if (!player) continue
      const verdict = words
        ? verdictOf(words, id, given.answer)
        : judge(rules, question, given.answer, current!.deal ?? undefined)
      outcomes[id] = { ...given, verdict, side: this.sideOf(player).id }
    }
    const asked: Asked = {
      id: current!.id,
      key: current!.key,
      kind: this.kindAsked()!,
      ...(this.kindAsked() !== round!.kind && { host: round!.kind as Kind }),
      double,
      deal: current!.deal,
      outcomes,
      gains,
      participants: current!.participants,
      flagged: false,
      round: this.playsBetween() ? state.interlude!.round : state.roundIndex,
      // They are for the question after a duel.
      actions: duel ? [] : this.toPlay(),
      ...(this.boosted().length > 0 && { tokens: this.boosted() }),
      ...(duel && { duel: { challenger: duel.challenger, opponent: duel.opponent, winner: null } }),
      ...(words && { words }),
    }
    if (round!.pot) asked.pot = this.countShares(asked, question)
    if (!duel) state.bought = []
    // A ladder has no action: what a duel doubles waits for the question after it.
    if (!duel && !round!.climbs) state.doubled = []
    state.history.push(asked)
    if (round!.climbs) this.climb(asked, question as ChoiceQuestion)
    else if (words) for (const side of this.sides()) this.scoreWords(side, asked)
    else if (duel) this.scoreDuel(asked)
    else for (const side of this.sides()) this.score(side, asked, question)
    this.play(asked)
    const lines = words?.map((word) => ({
      ...this.wordLine(question as LettersQuestion, word),
      points: this.pointsOfWord(asked)(word),
    }))
    this.log('reveal', {
      ...revealed(rules, state, question, (side) => this.moved(side, asked)),
      ...(lines && { words: lines }),
    })
    const answered = Object.values(outcomes)
    this.count(current!.key, answered)
    state.current = null
    this.adapt(asked)

    if (!state.interlude && this.goesOn()) {
      round!.index++
      this.deal()
      this.events.prepare(this.questionView()!)
      round!.index--
    }
    this.enter('reveal', this.revealTime())
    this.events.save()
  }

  /** Before another game, the time to get ready for it; before a question of the same one, less. */
  private revealTime(): number {
    const { reveal, ranking } = breaksOf(this.rules, this.state.settings)
    return this.state.interlude ? ranking : reveal
  }

  /** How long the running break lasts in all; null outside of a break. */
  private breakTime(): number | null {
    const { phase, settings } = this.state
    if (phase === 'plan') return planTime(this.rules, settings)
    if (phase === 'reveal') return this.revealTime()
    if (phase !== 'ranking') return null
    return breaksOf(this.rules, settings).ranking + (this.hidden() ? this.rules.star.time : 0)
  }

  /** The admin changes the two breaks: the running one ends as if it had always lasted that long. */
  private setBreaks(reveal: number, ranking: number) {
    const { state } = this
    const before = this.breakTime()
    state.settings.breaks = { reveal, ranking }
    const after = this.breakTime()
    if (before === null || after === null || state.endsAt === null) return
    state.endsAt = Math.max(state.paused?.at ?? Date.now(), state.endsAt + (after - before) * 1000)
    this.arm()
  }

  // --- "I'm ready" -------------------------------------------------------------------------

  /** For the page that the phone was showing. */
  setReady(id: string, page: number, on: boolean) {
    const { state } = this
    if (!this.byId(id) || page !== this.page || !breaks.includes(state.phase) || state.paused) return
    if (on === this.going.has(id)) return
    this.going[on ? 'add' : 'delete'](id)
    this.log('go', { ...this.who(id), on }, 'debug')
    if (state.players.length > mostTold) this.events.progressed([id])
    else this.events.changed()
    this.checkProgress()
  }

  /** The connected players, and those of them who are ready. */
  private readyView(): ReadyView | null {
    const { phase, players } = this.state
    if (!breaks.includes(phase)) return null
    const here = players.filter(({ id }) => this.here(id))
    const count = here.filter(({ id }) => this.going.has(id)).length
    return { page: this.page, count, total: here.length }
  }

  private allReady(): boolean {
    const ready = this.going.size > 0 ? this.readyView() : null
    return !!ready && ready.count > 0 && ready.count === ready.total
  }

  // --- Programme ---------------------------------------------------------------------------

  /** The rounds as they were played, then as planned, and the mini-games between them. */
  private steps(): PlanStep[] {
    const { state } = this
    const { plan, roundIndex, rankings = [], games = state.interludes ?? [] } = state
    const kindAt = (round: number) =>
      (round === roundIndex ? (this.mainRound()?.kind as Kind) : rankings.find((one) => one.round === round)?.kind) ??
      (round === roundIndex + 1 ? this.kindOfRound(round) : null) ??
      plan[round]!
    return plan.flatMap((_, round): PlanStep[] => [
      ...games.filter((one) => one.round === round).map(({ game }) => ({ round, game })),
      { round, kind: kindAt(round) },
    ])
  }

  /** Is there another question in this round? A ladder that nobody climbs any more is over. */
  private goesOn({ keys, index, climbs } = this.state.round!): boolean {
    return index + 1 < keys.length && (!climbs || this.climbing(climbs) > 0)
  }

  /** Adaptive difficulty: the level follows the answers, and the questions to come follow it. */
  private adapt(asked: Asked) {
    const { state } = this
    const { level } = state
    if (level === undefined || asked.duel) return
    if (themeless(asked.kind) && asked.kind !== 'flags') return
    const silent = asked.participants.filter(
      (id) => !asked.outcomes[id] && this.byId(id) && this.here(id),
    )
    const outcomes = Object.values(asked.outcomes)
    const { difficulty } = state.settings
    state.level = nextLevel(this.rules, difficulty, level, this.limit(asked.deal, asked.kind), outcomes, silent.length)
    asked.shift = state.level - level
    if (!asked.shift) return
    this.redraw(state.round!.index + 1)
    this.logLevel(level)
  }

  private logLevel(from: number) {
    const { level, round } = this.state
    this.log('level', { from, to: level, keys: round!.keys })
  }

  /** The questions of the round from that one on, which nobody has seen. */
  private redraw(from: number) {
    const round = this.state.round!
    const count = round.keys.length - from
    // The questions of a group are played whatever the level.
    if (count <= 0 || everyLevel(round.kind)) return
    const asked = round.keys.slice(0, from)
    const others =
      round.kind === 'flags'
        ? this.drawFlags(count, asked)
        : this.drawQuestions(round.kind as Kind, round.theme, count, asked)
    const places = round.keys.slice(from).flatMap((key, i) => (kindIn(round.kind, this.find(key)) === round.kind ? [] : i))
    round.keys = [...asked, ...others]
    this.welcome(round, count, from, places)
  }

  /** Gives a side what its answers are worth. */
  private score(side: Side, asked: Asked, question: Playable) {
    let given = Object.entries(asked.outcomes).filter(([, outcome]) => outcome.side === side.id)
    const votes = voted(asked.kind) ? this.votes(side.id, asked.outcomes) : null
    if (votes && this.members(side.id).length > 0) {
      ;(asked.finals ??= {})[side.id] = votes[0]?.answer ?? null
    }
    if (given.length === 0) return
    // The first vote for what the team has decided stands for all of them.
    if (votes) given = given.filter(([id]) => id === votes[0]?.id)
    const boost = this.boostOf(side.id, asked)
    const result = pointsOf(
      this.rules,
      question,
      given.map(([, outcome]) => outcome),
      asked.double ? 2 : 1,
      asked.deal ?? undefined,
      boost,
    )
    const { seconds, counted } = result
    const shares = asked.pot && seconds !== null ? asked.pot : 0
    const points = shares ? potShare(this.rules, shares, boost) : result.points
    const bonus = shares ? 0 : result.bonus
    const before = side.score
    side.score = Math.max(0, before + points)
    asked.gains[side.id] = { points, bonus, seconds, delta: side.score - before }
    if (counted !== null) asked.gains[side.id]!.by = votes?.map(({ id }) => id) ?? given[counted]![0]
    if (seconds !== null && timed(asked)) {
      side.rightCount++
      side.rightSeconds += seconds
    }
  }

  /**
   * The success rate of a question, in the review file. What the server draws has nothing to correct,
   * nor has a file of the admin.
   */
  private count(key: string, outcomes: Outcome[], times: 1 | -1 = 1) {
    if (readSudoku(key) || readLetters(key) || readMini(key) || this.ownTracks.has(key)) return
    if (this.find(key)?.type === 'flag' && !isStory(key)) return
    const right = outcomes.filter(({ verdict }) => verdict === 'right' || verdict === 'close')
    this.events.asked(plainKey(key), times * outcomes.length, times * right.length)
  }

  private cancel(side: Side, asked: Asked) {
    const gain = asked.gains[side.id]
    if (!gain) return
    side.score = Math.max(0, side.score - gain.delta)
    if (gain.seconds !== null && timed(asked)) {
      side.rightCount--
      side.rightSeconds -= gain.seconds
    }
    delete asked.gains[side.id]
  }

  private isDouble() {
    const { settings, roundIndex, plan, interlude } = this.state
    return !interlude && settings.lastDouble && plan.length > 1 && roundIndex === plan.length - 1
  }

  private nextQuestion() {
    const { state } = this
    const round = state.round!
    if (!this.goesOn()) return state.interlude ? this.endInterlude() : this.enterRanking()
    round.index++
    // The next question is usually dealt during the reveal; not after a skip.
    if (state.current?.key !== round.keys[round.index]) {
      this.deal()
      this.events.prepare(this.questionView()!)
    }
    this.enterLoading()
  }

  private enterRanking() {
    const { state } = this
    this.settleClimbs()
    this.returnTokens()
    state.current = null
    const kind = this.kindOfRound(state.roundIndex + 1)
    if (!kind) return this.hidden() ? this.showStar() : this.finish()
    this.noteRanking()
    const star = this.openRanking()
    const ranked = this.ranked()
    const present = ranked.filter((side) => !this.byId(side.id)?.late && this.sideHere(side))
    // A team counts as one player, and the first is never the last.
    const last = present.at(-1) === ranked[0] ? undefined : present.at(-1)
    // Alone in the game, one chooses all the same.
    const chooser = ranked.length === 1 ? present[0] : last
    this.openChoice(kind, chooser?.id ?? null)
    // Nobody is there just after a restart: whoever has the actions again keeps them.
    if (present.length > 0) {
      // No action was possible during a ladder: those given before it are not lost.
      const kept = (side: Side) => (state.round?.kind === 'ladder' ? readFree(side.free) : [])
      for (const side of ranked) side.free = freeAt(side === last, kept(side))
      // So are the last side and the duel, asked for or not.
      state.last = last?.id ?? null
      state.duel = last && this.canDuel() ? { challenger: last.id, opponent: null } : null
    }
    this.log('ranking', {
      ranking: ranking(this.standings()),
      next: kind,
      options: state.themeChoice?.options ?? [],
      ...(state.roundChoice && { rounds: state.roundChoice.options.map((one) => one.kind) }),
      chooser: this.nameOf((state.roundChoice ?? state.themeChoice)?.chooser ?? null),
      ...(this.withActions() && last && { free: this.nameOf(last.id) }),
      ...(state.duel && { duel: this.nameOf(state.duel.challenger) }),
      ...(star && { star }),
    })
    state.phase = 'ranking'
    this.enter('ranking', this.breakTime())
    this.events.save()
  }

  // --- What the last side chooses -----------------------------------------------------------

  /** Opens the choice of the theme, or first that of the round when the next one has none to choose. */
  private openChoice(kind: Kind, chooser: string | null) {
    const { state } = this
    const { roundChoice: round, themeChoice: before } = state
    const next = state.roundIndex + 1
    // Just after a restart: whoever could choose still can, and what is chosen stays.
    if (round && !round.chosen) {
      const others = round.options.filter((one) => one.round !== next && this.canComeNow(one.round))
      round.options = [{ round: next, kind }, ...others]
      if (others.length > 0) return
      state.roundChoice = null
      return this.openTheme(kind, round.chooser)
    }
    if (before?.options.every((theme) => this.rankThemes(kind).has(theme))) return
    this.openTheme(kind, chooser)
    if (!chooser || state.settings.mixed || (state.themeChoice?.options.length ?? 0) > 1) return
    const others = this.otherRounds()
    if (others.length === 0) return
    state.themeChoice = null
    state.roundChoice = { chooser, options: [{ round: next, kind }, ...others], chosen: null }
  }

  private openTheme(kind: Kind, chooser: string | null) {
    const { state } = this
    const options =
      this.withoutTheme(kind) ? [] : shuffle(this.themesFor(kind, state.lastTheme)).slice(0, 3)
    const open = options.length > 1 ? chooser : null
    state.themeChoice =
      options.length === 0 ? null : { chooser: open, options, chosen: open ? null : options[0]! }
  }

  /** The rounds that can take the place of the next one: two at most, of different kinds. */
  private otherRounds(): { round: number; kind: Kind }[] {
    const { plan, roundIndex } = this.state
    const found = new Map<Kind, number>()
    for (const [round, kind] of plan.entries()) {
      if (round > roundIndex + 1 && !found.has(kind) && this.canComeNow(round)) found.set(kind, round)
    }
    return shuffle([...found]).slice(0, 2).map(([kind, round]) => ({ round, kind }))
  }

  /** Can that round change places with the next one? */
  private canComeNow(round: number): boolean {
    const { state } = this
    const { settings, plan, pot, duel, roundIndex } = state
    const next = roundIndex + 1
    const kind = plan[round]!
    if (kind === 'ladder' || plan[next] === 'ladder' || kind === this.kindOfRound(next)) return false
    if (settings.lastDouble && round === plan.length - 1) return false
    // What was really played before it, which may not be what was planned.
    const before = plan.with(roundIndex, this.mainRound()!.kind as Kind)
    const after = swapped(before, next, round)
    const repeats = (at: number) => after[at] === after[at - 1]
    if ([next, next + 1, round, round + 1].some(repeats)) return false
    const whole = this.leavesLadder()
    this.exchange(next, round)
    const fits =
      this.kindOfRound(next) === kind && (!duel?.opponent || this.canDuel()) && (!whole || this.leavesLadder())
    Object.assign(state, { plan, pot })
    return fits
  }

  /** Are there enough questions for the ladder to come, once the rounds before it have taken theirs? */
  private leavesLadder(): boolean {
    const { plan, roundIndex } = this.state
    const ladder = plan.indexOf('ladder', roundIndex + 1)
    if (ladder < 0) return true
    const before = plan.slice(roundIndex + 1, ladder).filter((kind) => kind === 'risk').length
    return this.available('ladder').length >= this.rules.kinds.ladder.questions + before * this.size('risk')
  }

  /** Two rounds change places. The mini-games stay where they are; the shared pot follows its round. */
  private exchange(a: number, b: number) {
    const { state } = this
    state.plan = swapped(state.plan, a, b)
    if (state.pot === a) state.pot = b
    else if (state.pot === b) state.pot = a
  }

  chooseRound(id: string, kind: Kind) {
    const { phase, roundChoice: choice } = this.state
    const player = this.byId(id)
    if (phase !== 'ranking' || !choice || choice.chosen || !player) return
    if (choice.chooser !== this.sideOf(player).id || !choice.options.some((one) => one.kind === kind)) return
    this.settleRound(kind, id)
    this.events.save()
    this.events.changed()
  }

  /** `by`: null when nobody has chosen. */
  private settleRound(kind: Kind, by: string | null = null) {
    const { state } = this
    const choice = state.roundChoice!
    const next = state.roundIndex + 1
    const { round } = choice.options.find((one) => one.kind === kind)!
    choice.chosen = kind
    const { pot } = state
    if (round !== next) {
      this.exchange(next, round)
      // This round may need the questions of a duel, or leave some for one.
      if (!state.duel?.opponent) {
        state.duel = state.last && this.canDuel() ? { challenger: state.last, opponent: null } : null
      }
    }
    this.openTheme(kind, choice.chooser)
    this.log('next-round', {
      ...this.who(by),
      ...{ round: next + 1, kind, planned: round + 1, drawn: by === null, plan: state.plan },
      ...(state.pot !== pot && { pot: state.pot! + 1 }),
      options: state.themeChoice?.options ?? [],
    })
  }

  chooseTheme(id: string, theme: string) {
    const choice = this.state.themeChoice
    const player = this.byId(id)
    if (!choice || choice.chosen || !player || !choice.options.includes(theme)) return
    if (choice.chooser !== this.sideOf(player).id) return
    choice.chosen = theme
    this.log('theme', { ...this.who(id), theme })
    this.events.save()
    this.events.changed()
  }

  /** The side that was choosing has been removed. */
  private forgetChoice() {
    const { state } = this
    const gone = (choice?: { chooser: string | null; chosen: string | null } | null) =>
      !!choice && !choice.chosen && !this.sides().some(({ id }) => id === choice.chooser)
    if (gone(state.roundChoice)) this.settleRound(state.roundChoice!.options[0]!.kind)
    if (gone(state.themeChoice)) this.settleTheme()
  }

  private settleTheme() {
    const choice = this.state.themeChoice!
    choice.chosen = shuffle(choice.options)[0]!
    this.log('theme', { theme: choice.chosen, drawn: true })
    this.events.save()
    this.events.changed()
  }

  private finish() {
    // Stopped by the admin: what was proposed counts.
    if (this.state.phase === 'ranking') this.settleStar()
    this.resumeRound()
    this.settleClimbs()
    this.state.bought = []
    this.state.doubled = []
    this.state.current = null
    this.state.themeChoice = null
    this.state.roundChoice = null
    this.state.duel = null
    this.log('podium', { ranking: ranking(this.standings()) })
    this.noteRanking()
    this.enter('podium', null)
    this.events.save()
  }

  /** The scores after a round, or after what has changed them since. */
  private noteRanking() {
    const { state } = this
    const { round, roundIndex: index } = state
    this.summary = null
    if (!round) return
    const rankings = (state.rankings ??= [])
    const scores = this.ranked().map(({ id, score }) => ({ id, score }))
    const last = rankings.at(-1)
    // A round stopped before its first reveal is not one.
    const played = state.history.some((asked) => asked.round === index && counts(asked))
    if (last && (last.round === index || !played)) last.scores = scores
    else if (played) rankings.push({ round: index, kind: round.kind as Kind, theme: round.theme, scores })
  }

  /** Null until the game is over. */
  private recap(standings: Standing[]): Summary | null {
    const { state } = this
    if (state.phase !== 'podium' && state.phase !== 'closed') return null
    return (this.summary ??= summarise(state, standings, {
      find: (key) => this.find(key),
      actions: (asked) => this.actionViews(asked),
    }))
  }

  // --- Admin -----------------------------------------------------------------------------

  admin(action: AdminAction): ErrorCode | null {
    const { state } = this
    const on = 'id' in action ? action.id : 'player' in action ? action.player : null
    // In the journal, `player` and `team` are who acts.
    const to = 'team' in action && { to: this.nameOf(action.team) }
    this.log('command', { ...action, player: undefined, team: undefined, on: this.nameOf(on), ...to })
    switch (action.do) {
      case 'start':
        this.start()
        return null
      case 'pause':
        this.pause()
        return null
      case 'resume':
        this.resume()
        return null
      case 'next':
        if (!running.includes(state.phase)) return null
        this.unpause()
        // The admin does not want to wait for this excerpt.
        if (state.phase === 'loading' && this.needsTrack()) {
          this.replaceTrack(false)
          return null
        }
        if (this.choosing()) this.settleDuelTheme()
        if (state.phase === 'reading') state.current!.openAt = Date.now()
        if (state.phase === 'question') this.close()
        else this.advance()
        return null
      case 'skip':
        this.skip()
        return null
      case 'stop':
        if (running.includes(state.phase)) {
          this.unpause()
          this.finish()
        }
        return null
      case 'close':
        state.phase = 'closed'
        this.log('closed')
        clearTimeout(this.timer)
        this.events.save()
        this.events.changed()
        return null
      case 'flag': {
        const last = state.history.at(-1)
        if (!last) return null
        this.note(last, 'admin', action.reason)
        last.flagged = true
        break
      }
      case 'adjust': {
        const side = this.sides().find(({ id }) => id === action.id)
        if (side) side.score = Math.max(0, side.score + Math.round(action.by))
        if (side) this.log('adjusted', { id: side.id, name: this.nameOf(side.id), score: side.score })
        break
      }
      case 'breaks':
        this.setBreaks(action.reveal, action.ranking)
        break
      case 'rename': {
        const player = this.byId(action.id)
        const team = state.teams.find(({ id }) => id === action.id)
        const name = cleanNick(action.name)
        if (player) {
          if (!name) return 'nick-invalid'
          if (this.nickTaken(name, player.id)) return 'nick-taken'
          player.nick = name
        } else if (team) {
          if (!name) return 'team-invalid'
          if (this.teamNameTaken(name, team.id)) return 'team-taken'
          team.name = name
        }
        break
      }
      case 'move':
        return this.moveTo(action.player, action.team)
      case 'remove':
        state.players = state.players.filter(({ id }) => id !== action.player)
        this.presence.delete(action.player)
        this.dropEmptyTeams()
        this.forgetActions()
        this.forgetDuel()
        this.forgetChoice()
        this.going.delete(action.player)
        this.checkProgress()
        break
    }
    if (state.phase === 'podium') this.noteRanking()
    this.events.save()
    this.events.changed()
    return null
  }

  private pause(auto = false) {
    const { state } = this
    if (!running.includes(state.phase)) return
    if (state.paused?.resumeAt) {
      // Paused again during the countdown: the time already moved is moved back.
      this.shift(state.paused.at - state.paused.resumeAt)
    } else if (state.paused) return
    state.paused = { at: state.paused?.at ?? Date.now(), resumeAt: null, auto }
    this.log('paused', { auto })
    this.arm()
    this.events.save()
    this.events.changed()
  }

  private resume() {
    const { state, rules } = this
    if (!state.paused || state.paused.resumeAt) return
    this.log('resumed')
    const now = Date.now()
    if (state.phase === 'loading') {
      state.paused = null
      return this.enterLoading()
    }
    const countdown = ['reading', 'question', 'vote'].includes(state.phase)
    const resumeAt = now + (countdown ? rules.phases.resume * 1000 : 0)
    this.shift(resumeAt - state.paused.at)
    state.paused.resumeAt = resumeAt
    if (!countdown) state.paused = null
    this.arm()
    this.events.changed()
  }

  private unpause() {
    const { state } = this
    if (!state.paused) return
    if (!state.paused.resumeAt) this.shift(Date.now() - state.paused.at)
    state.paused = null
  }

  /** Paused time is not counted. */
  private shift(by: number) {
    const { state } = this
    if (state.endsAt !== null) state.endsAt += by
    if (state.current?.openAt) state.current.openAt += by
  }

  private skip() {
    const { state } = this
    if (asking.includes(state.phase) || state.phase === 'vote') {
      this.log('cancelled', { question: state.current!.id, key: state.current!.key })
      this.unpause()
      if (!this.duelPlayed()) this.giveBack()
      this.redo(state.current?.before)
      this.nextQuestion()
    } else if (state.phase === 'reveal') {
      // The admin sees at the reveal that the question was bad: its points are taken back.
      this.unpause()
      const last = state.history.at(-1)!
      this.takeBack(last)
      if (last.duel) this.undoDuel(last.duel)
      for (const side of this.sides()) this.cancel(side, last)
      this.count(last.key, Object.values(last.outcomes), -1)
      last.outcomes = {}
      if (last.shift) {
        const level = state.level!
        state.level = level - last.shift
        delete last.shift
        // The phones already have the next question.
        this.redraw(state.round!.index + (state.current ? 2 : 1))
        this.logLevel(level)
      }
      if (state.round!.climbs) this.giveBack()
      this.redo(last.before)
      const after = ranking(this.standings())
      this.log('cancelled', { question: last.id, key: last.key, ranking: after })
      this.nextQuestion()
      this.events.save()
    }
  }

  // --- Actions ---------------------------------------------------------------------------

  private withActions() {
    return this.state.settings.actions && this.sides().length > 1
  }

  /** The next round is a ladder, and the last one: no action is possible any more. */
  private endsOnLadder(): boolean {
    const { phase, roundIndex } = this.state
    if (phase !== 'ranking' || this.kindOfRound(roundIndex + 1) !== 'ladder') return false
    return this.state.plan.length <= roundIndex + 2
  }

  /** The round of the next question, if there is one. */
  private nextRound(): number | null {
    const { roundIndex } = this.state
    if (this.goesOn(this.mainRound()!)) return roundIndex
    return this.kindOfRound(roundIndex + 1) ? roundIndex + 1 : null
  }

  /** What each side can do, now. */
  private offers(): Map<string, Offer> {
    const { state } = this
    const offers = new Map<string, Offer>()
    if (state.phase !== 'reveal' || !this.withActions()) return offers
    const next = this.nextRound()
    if (next === null) return offers
    const kind = next === state.roundIndex ? this.mainRound()!.kind : this.kindOfRound(next)
    // The ladder has its lifelines instead. They apply to an interlude, when it comes first.
    if (kind === 'ladder' && !this.nextInterlude()) return offers
    const before = usedBefore(state.history)
    const sides = this.ranked()
    const views = sides.map(({ id }) => this.sideView(id)!)
    sides.forEach((side, i) => {
      if (state.bought.some((action) => action.team === side.id)) return
      const targets = views.slice(Math.max(0, i - maxTargets), i)
      const used = (kind: Action) => before(side.id, kind)
      offers.set(side.id, offerOf(targets, readFree(side.free), used, this.isDoubled(side.id)))
    })
    return offers
  }

  buy(id: string, purchase: Purchase): ErrorCode | null {
    const { state } = this
    const player = this.byId(id)
    if (!player) return 'action-refused'
    const side = this.sideOf(player)
    // A team-mate was quicker: the phone shows it.
    if (state.phase === 'reveal' && state.bought.some((action) => action.team === side.id)) {
      this.log('refused', { ...this.who(id), asked: purchase, error: 'already-bought' })
      return null
    }
    const offer = this.offers().get(side.id)
    if (!offer || offer.actions[purchase.do].why) return 'action-refused'
    // Those that the side has again go first: they are lost at the next ranking.
    const free = readFree(side.free).includes(purchase.do)
    const target = purchase.do === 'double' ? null : purchase.target
    if (target !== null) {
      if (!offer.targets.some((entry) => entry.id === target)) return 'action-refused'
      if (state.bought.some((action) => action.target === target)) return 'target-taken'
    }
    state.bought.push({ team: side.id, do: purchase.do, target, free, by: id, nick: player.nick })
    this.log('action', { ...this.who(id), do: purchase.do, target: this.nameOf(target), again: free })
    if (free) side.free = readFree(side.free).filter((kind) => kind !== purchase.do)
    this.events.save()
    this.events.told(player.team ? this.members(player.team).map((mate) => mate.id) : [id])
    return null
  }

  /** The question to come is cancelled, and its actions with it: what was used can be used again. */
  private giveBack(lost: Bought[] = this.state.bought) {
    const { state } = this
    for (const { team, do: kind, free } of lost) {
      const side = this.sides().find(({ id }) => id === team)
      if (side && free) side.free = [...new Set([...readFree(side.free), kind])]
    }
    state.bought = state.bought.filter((action) => !lost.includes(action))
  }

  /** After a lone player, or the last member of a team, has been removed. */
  private forgetActions() {
    const sides = this.sides()
    const exists = (side: string | null) => side === null || sides.some(({ id }) => id === side)
    this.giveBack(this.state.bought.filter(({ team, target }) => !exists(team) || !exists(target)))
    this.state.doubled = this.state.doubled?.filter(({ side }) => exists(side))
  }

  /** What applies to the question being revealed: the actions, and the gains that a duel doubles. */
  private toPlay(): Played[] {
    const { bought, doubled = [], round } = this.state
    const won = round!.climbs ? [] : doubled
    return [
      ...bought.map((action) => ({ ...action, points: 0 })),
      ...won.map(({ side }): Played => {
        return { team: side, do: 'double', target: null, free: false, duel: true, by: side, nick: '', points: 0 }
      }),
    ]
  }

  /** Computed on each side's own gain: the order in which they were used does not matter. */
  private play(asked: Asked) {
    const own = (id: string) => Math.max(0, asked.gains[id]?.points ?? 0)
    const doubled = (id: string) => asked.actions!.some((a) => a.do === 'double' && a.team === id)
    for (const action of asked.actions!) {
      const { team, target } = action
      if (target === null) action.points = own(team)
      else {
        const gain = own(target) * (doubled(target) ? 2 : 1)
        if (action.do === 'block') action.points = gain
        else if (own(team) > 0) action.points = Math.round(gain * this.rules.actions.stolen)
      }
    }
    for (const side of this.sides()) side.score += this.moved(side.id, asked)
  }

  /** What the actions changed in the score of a side; in the older games, what its own has cost too. */
  private moved(id: string, { actions = [] }: Asked): number {
    let sum = 0
    for (const action of actions) {
      if (action.team === id) sum -= action.paid ?? 0
      if (action.target === id) sum -= action.points
      if (action.team === id && action.do !== 'block') sum += action.points
    }
    return sum
  }

  /** What speed brought to a side, once its own gain has been doubled, stolen or blocked. */
  private speedBonus(id: string, { gains, actions = [] }: Asked): number {
    const gain = gains[id]
    // Absent from the gains saved by an older version.
    if (!gain?.bonus) return 0
    let kept = gain.points
    for (const action of actions) {
      if (action.target === id) kept -= action.points
      if (action.team === id && action.do === 'double') kept += action.points
    }
    return Math.round((gain.bonus * kept) / gain.points)
  }

  /** The question is cancelled after its reveal. The own gains are taken back next. */
  private takeBack(asked: Asked) {
    for (const side of this.sides()) {
      side.score -= this.moved(side.id, asked)
    }
    const actions = asked.actions ?? []
    asked.actions = []
    this.giveBack(actions)
    this.doubleNext(actions.flatMap(({ duel, team }) => (duel && this.nameOf(team) ? [team] : [])))
  }

  private actionViews({ actions = [] }: Asked): ActionView[] {
    return actions.flatMap(({ do: kind, team, target, duel, paid, points }) => {
      const by = this.sideView(team)
      const against = this.sideView(target)
      // A side removed since has no name any more.
      if (!by || (target !== null && !against)) return []
      return [{ do: kind, team: by, target: against, ...(duel && { duel }), ...(paid && { paid }), points }]
    })
  }

  private boughtView(side: string): BoughtView | null {
    const action = this.state.bought.find((entry) => entry.team === side)
    if (!action) return null
    const { do: kind, target, by, nick } = action
    const name = this.byId(by)?.nick ?? nick
    return { do: kind, target: this.sideView(target), by: name }
  }

  private doubledView(id: string): PlayerView['doubled'] {
    const own = this.state.doubled?.find(({ side }) => side === id)
    const when = own && this.actionsNext()
    return when ? { back: !!own.back, later: when === 'later' } : null
  }

  // --- Rising ladder -----------------------------------------------------------------------

  private climbing(climbs = this.state.round!.climbs): number {
    return this.sides().filter(({ id }) => climbs?.[id]?.left === null).length
  }

  /** Points a side would keep by stopping now, or has kept. */
  private kept({ level, left }: Climb): number {
    const points = left === 'wrong' ? safe(this.rules, level) : held(this.rules, level)
    return points * (this.isDouble() ? 2 : 1)
  }

  private prepareClimbs() {
    const { current, round } = this.state
    if (!round?.climbs) return
    current!.before = structuredClone(round.climbs)
    current!.uses = []
  }

  /** The two choices left to a side by its 50:50. */
  private choicesOf(side: string): number[] | undefined {
    const { uses, deal } = this.state.current!
    return uses?.some((use) => use.side === side && use.do === 'fifty') ? deal!.two : undefined
  }

  /** The members of a team, or a lone player. */
  private voters(side: string): Player[] {
    const alone = this.byId(side)
    return alone ? [alone] : this.members(side)
  }

  /** The votes for what a side answers, the first given first; none while they are all blank. */
  private votes(side: string, answers: Record<string, Given> = this.state.current!.answers) {
    return decide(
      this.voters(side).flatMap(({ id }) => (answers[id] ? [{ ...answers[id], id }] : [])),
    )
  }

  /** Have all the members who are here voted? The absent ones are not waited for. */
  private hasDecided(side: string): boolean {
    const { answers } = this.state.current!
    const voters = this.voters(side)
    return (
      voters.some(({ id }) => answers[id]) &&
      voters.every(({ id }) => answers[id] || !this.here(id))
    )
  }

  /** The time of a player: longer once their side waits for the answers of others. */
  private limitOf(id: string): number {
    const side = this.sideOf(this.byId(id)!).id
    const waits = this.state.current?.uses?.some((use) => use.side === side && use.do !== 'fifty')
    return this.limit() + (waits ? this.rules.kinds.ladder.extra : 0)
  }

  /** At the limit, goes on for those who have more time. */
  private extend(): boolean {
    const { current } = this.state
    const limit = Math.max(this.limit(), ...this.silent().map((id) => this.limitOf(id)))
    const endsAt = current!.openAt + limit * 1000
    if (endsAt <= this.state.endsAt!) return false
    this.enterUntil('question', endsAt)
    return true
  }

  /** Rising ladder: does somebody look at the answers of the others? */
  private observed(): boolean {
    return !!this.state.current?.uses?.some((use) => use.do !== 'fifty')
  }

  /** Who sees the answer of this player: the members of the team who have already answered. */
  private informed(id: string): string[] {
    const { team } = this.byId(id)!
    if (!team) return []
    const { answers } = this.state.current!
    return this.members(team).flatMap((mate) => (mate.id !== id && answers[mate.id] ? [mate.id] : []))
  }

  /** Null for whoever has not answered: the server never tells them, so that nobody copies. */
  private matesView({ id, team }: Player): MateView[] | null {
    const { phase, current } = this.state
    if (!team || !current || !asking.includes(phase) || !current.answers[id]) return null
    return this.members(team)
      .filter((mate) => mate.id !== id)
      .map(({ id: mate, nick }) => {
        const answer = current.answers[mate]?.answer
        if (!answer) return { nick, did: 'waiting', answer: null }
        if (answer.mode === 'pass') return { nick, did: 'passed', answer: null }
        const long = ['order', 'picks', 'chain', 'grid', 'words', 'mini'].includes(answer.mode)
        return { nick, did: 'answered', answer: long ? null : answer }
      })
  }

  useLifeline(id: string, questionId: number, use: Use): ErrorCode | null {
    const { state } = this
    const { current, round, phase } = state
    const player = this.byId(id)
    if (!player || !round?.climbs || current?.id !== questionId) return 'lifeline-refused'
    const side = this.sideOf(player).id
    const climb = round.climbs[side]
    // Tapped twice: the phone shows its result.
    if (climb?.used.includes(use.do)) return null
    const seconds = (Date.now() - current.openAt) / 1000
    // As for an answer, the phone's clock can run a little ahead.
    const open = phase === 'question' || (phase === 'reading' && seconds >= -1)
    if (!open || state.paused || seconds > this.limitOf(id)) return 'lifeline-refused'
    if (!climb || !this.canUse(player, use.do)) return 'lifeline-refused'
    if (use.do === 'peek' && !this.targets(side).some((other) => other.id === use.target)) {
      return 'lifeline-refused'
    }
    climb.used.push(use.do)
    const back = this.outdated(side, use.do)
    current.uses!.push({
      ...(use.do === 'peek' ? { do: use.do, target: use.target } : { do: use.do }),
      side,
      ...(back.length > 0 && { back }),
    })
    for (const mate of back) delete current.answers[mate]
    const target = use.do === 'peek' ? this.nameOf(use.target) : undefined
    const again = back.length > 0 ? back.map((mate) => this.nameOf(mate)) : undefined
    this.log('lifeline', { ...this.who(id), question: questionId, do: use.do, target, again })
    this.events.save()
    this.events.changed()
    return null
  }

  /**
   * The members whose vote does not hold any more after a lifeline: for a choice that the 50:50 removes,
   * or sent by a phone at the end of a time that has just been extended.
   */
  private outdated(side: string, lifeline: Use['do']): string[] {
    const { answers, deal } = this.state.current!
    return this.voters(side).flatMap(({ id }) => {
      const { answer, silent } = answers[id] ?? {}
      const removed = answer?.mode === 'four' && !deal!.two.includes(answer.choice)
      return (lifeline === 'fifty' ? removed : silent) ? [id] : []
    })
  }

  /** Any member of a team who has not voted yet: the first tap decides. */
  private canUse(player: Player, lifeline: Use['do']): boolean {
    const { round, current } = this.state
    const side = this.sideOf(player).id
    const climb = round!.climbs![side]
    if (!climb || climb.left || climb.used.includes(lifeline)) return false
    if (!current?.uses || current.answers[player.id]) return false
    return lifeline === 'fifty' || this.sides().length > 1
  }

  /** Whom a side can peek at: those still climbing first, then the best ranked. */
  private targets(side: string): Side[] {
    const { climbs } = this.state.round!
    const others = this.ranked().filter(({ id }) => id !== side)
    const climbing = ({ id }: Side) => climbs![id]?.left === null
    return [...others.filter(climbing), ...others.filter((other) => !climbing(other))].slice(
      0,
      maxTargets,
    )
  }

  /** Each side goes up, stops or falls; the audience scores a little. */
  private climb(asked: Asked, question: ChoiceQuestion) {
    const { state, rules } = this
    const { climbs, index, keys } = state.round!
    const correct = asked.deal!.choices.indexOf(question.answer)
    asked.before = state.current!.before!
    asked.finals = {}
    for (const side of this.sides()) {
      const votes = this.votes(side.id)
      const final = votes[0]?.answer ?? null
      asked.finals[side.id] = final
      const right = final?.mode === 'four' && final.choice === correct
      const climb = climbs![side.id]
      let points = 0
      if (!climb || climb.left) {
        points = right ? rules.kinds.ladder.audience * (asked.double ? 2 : 1) : 0
      } else {
        if (right) climb.level++
        if (final?.mode !== 'four') climb.left = 'stopped'
        else if (!right) climb.left = 'wrong'
        else if (index + 1 === keys.length) climb.left = 'top'
        if (climb.left) points = this.kept(climb)
      }
      side.score += points
      asked.gains[side.id] = { points, bonus: 0, seconds: null, delta: points }
      if (right) asked.gains[side.id]!.by = votes.map(({ id }) => id)
    }
  }

  /** The round ends early: those who are still climbing keep what they have reached. */
  private settleClimbs() {
    const { round } = this.state
    if (!round?.climbs) return
    for (const side of this.sides()) {
      const climb = round.climbs[side.id]
      if (!climb || climb.left) continue
      climb.left = 'stopped'
      side.score += this.kept(climb)
      const name = this.nameOf(side.id)
      this.log('kept', { id: side.id, name, points: this.kept(climb), score: side.score })
    }
  }

  /** A question of the ladder is cancelled: another one of the same level takes its place. */
  private redo(before: Record<string, Climb> | undefined) {
    const { state } = this
    const round = state.round!
    if (!round.climbs) return
    if (before) round.climbs = before
    const level = this.library.get(state.settings.lang, round.keys[round.index]!)?.difficulty ?? 1
    const pool = shuffle(this.available('ladder')).filter(
      ({ key }) => !round.keys.includes(key),
    )
    const other = replacement(pool, level)
    round.keys.splice(round.index, 1, ...(other ? [other.key] : []))
    round.index--
  }

  private ladderView(): LadderView | null {
    const { round, phase } = this.state
    if (!round?.climbs || phase === 'ranking' || !running.includes(phase)) return null
    const { points, safe: steps, questions, audience } = this.rules.kinds.ladder
    const factor = this.isDouble() ? 2 : 1
    return {
      points: points.slice(0, questions).map((value) => value * factor),
      safe: steps,
      step: round.index,
      climbing: this.climbing(),
      audience: audience * factor,
    }
  }

  private climbView(player: Player): ClimbView | null {
    const { state, rules } = this
    if (!this.ladderView()) return null
    const side = this.sideOf(player).id
    const climb = state.round!.climbs![side] ?? null
    const { left, level, used } = climb ?? { ...newClimb(), left: 'audience' as const }
    const factor = this.isDouble() ? 2 : 1
    const last = state.phase === 'reveal' ? state.history.at(-1) : null
    // The next question is dealt during the reveal: nothing is known of it yet.
    const current = asking.includes(state.phase) ? state.current : null
    const uses = current?.uses?.filter((use) => use.side === side) ?? []
    const peeked = uses.find((use) => use.do === 'peek')
    return {
      left,
      leftNow: !!left && last?.before?.[side]?.left === null,
      now: climb ? this.kept(climb) : 0,
      ifRight: held(rules, level + 1) * factor,
      ifWrong: safe(rules, level) * factor,
      lifelines: lifelines.map((name) => ({
        do: name,
        used: used.includes(name),
        possible: this.canUse(player, name),
      })),
      targets:
        current && this.canUse(player, 'peek')
          ? this.targets(side).map(({ id }) => {
              const team = this.teamView(id)
              return { id, name: team?.name ?? this.byId(id)!.nick, badge: team?.badge ?? null }
            })
          : [],
      two: current ? (this.choicesOf(side) ?? null) : null,
      room: uses.some((use) => use.do === 'room') ? this.roomView(side) : null,
      peek: peeked ? this.peekView(peeked.target) : null,
      again: uses.some((use) => use.do === 'fifty' && !!use.back?.includes(player.id)),
    }
  }

  /** The answers of all the players of the other sides. */
  private roomView(side: string): ClimbView['room'] {
    const { answers, participants, deal } = this.state.current!
    const others = participants.flatMap((id) => {
      const player = this.byId(id)
      return player && this.sideOf(player).id !== side ? [id] : []
    })
    const given = others.map((id) => answers[id]?.answer)
    return {
      counts: deal!.choices.map(
        (_, i) => given.filter((answer) => answer?.mode === 'four' && answer.choice === i).length,
      ),
      total: others.length,
    }
  }

  private peekView(target: string): ClimbView['peek'] {
    const side = this.sides().find(({ id }) => id === target)
    if (!side) return null
    const name = this.teamView(target)?.name ?? this.byId(target)!.nick
    if (!this.hasDecided(target)) return { name, saw: 'waiting' }
    const answer = this.votes(target)[0]?.answer
    if (answer?.mode === 'four') return { name, saw: answer.choice }
    return { name, saw: answer ? 'stops' : 'silent' }
  }

  /** What each team has answered, where it votes; the ladder tells it otherwise. */
  private decided({ key, deal, finals }: Asked): HostView['decided'] {
    const question = this.find(key)
    if (!finals || (question?.type !== 'truefalse' && question?.type !== 'pair')) return []
    const right = rightLabel(question)
    return this.ranked().flatMap(({ id }) => {
      const team = this.teamView(id)
      const answer = inClear(finals[id], deal)
      if (!team || (typeof answer !== 'string' && typeof answer !== 'boolean')) return []
      const { name, badge } = team
      return [{ name, badge, answer, right: answer === right }]
    })
  }

  /** Who left the ladder at the revealed question. */
  private fallen(asked: Asked): HostView['fallen'] {
    const { climbs } = this.state.round!
    if (!climbs || !asked.before) return []
    return this.ranked().flatMap(({ id }) => {
      const climb = climbs[id]
      if (!climb?.left || asked.before![id]?.left) return []
      const team = this.teamView(id)
      const name = team?.name ?? this.byId(id)!.nick
      return [{ name, badge: team?.badge ?? null, left: climb.left, points: this.kept(climb) }]
    })
  }

  // --- Flags -----------------------------------------------------------------------------

  /** A player flags the question whose result is on their screen, whatever the reason. No score changes. */
  flag(id: string, reason?: FlagReason) {
    const { state } = this
    if (state.phase !== 'reveal' || !this.byId(id)) return
    this.note(state.history.at(-1)!, id, reason)
    this.events.save()
    this.events.changed()
  }

  /** One flag per person and question: a second tap only adds the reason. */
  private note(asked: Asked, by: string, reason?: FlagReason) {
    const flags = (asked.flags ??= {})
    if (by in flags && !reason) return
    const answer = asked.outcomes[by]?.answer
    this.log('flagged', {
      ...this.who(by),
      admin: by === 'admin',
      key: asked.key,
      asked: this.find(asked.key)?.text,
      answer: inClear(answer, asked.deal) ?? undefined,
      reason,
    })
    flags[by] = this.events.flagged(plainKey(asked.key), reason, flags[by], answer && inWords(answer, asked.deal))
  }

  private stepsOf({ key, deal }: Pick<Asked, 'key' | 'deal'>) {
    const question = this.find(key)
    return question?.type === 'chain' ? question.steps.slice(0, deal?.count) : []
  }

  // --- Views -----------------------------------------------------------------------------

  private ranked(): Side[] {
    const average = (s: Side) => (s.rightCount > 0 ? s.rightSeconds / s.rightCount : Infinity)
    return this.sides().sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score
      const [x, y] = [average(a), average(b)]
      return x === y ? 0 : x - y
    })
  }

  private teamView(id: string | null): TeamView | null {
    const team = this.state.teams.find((entry) => entry.id === id)
    if (!team) return null
    const members = this.members(team.id).map(({ nick }) => nick)
    return { id: team.id, name: team.name, badge: team.badge, members }
  }

  /** Null for a side that does not exist any more. */
  private sideView(id: string | null): SideView | null {
    const team = this.teamView(id)
    if (team) return team
    const player = this.state.players.find((entry) => entry.id === id)
    return player ? { id: player.id, name: player.nick, badge: null, members: [] } : null
  }

  private standings(): Standing[] {
    return this.ranked().map((side, i) => {
      const team = this.teamView(side.id)
      return {
        id: side.id,
        name: team?.name ?? this.byId(side.id)!.nick,
        team,
        score: side.score,
        rank: i + 1,
        here: this.sideHere(side),
      }
    })
  }

  questionView(): QuestionView | null {
    const { state } = this
    if (!state.current || !state.round) return null
    const question = this.question()
    const kind = this.kindAsked()!
    const { deal } = state.current
    return {
      id: state.current.id,
      kind,
      theme: themeless(kind) ? null : this.themeOf(question),
      text: question.text,
      limit: this.limit(),
      ...(question.type === 'choice' &&
        // On the ladder, the two choices of the 50:50 are only for who uses it. A duel and a pot have none.
        (kind === 'ladder' || this.onlyFour()
          ? { choices: deal!.choices }
          : { ...deal!, typed: question.typed !== false })),
      ...this.shown(question, deal),
      ...(question.type === 'flag' && this.flagView(question, state.current.id, deal!, false)),
    }
  }

  /** Before the reveal, a flag is only a place in a question: a phone must not read its country. */
  private flagView(
    { shown, pick, flags }: FlagQuestion,
    id: number,
    { choices }: Deal,
    revealed: boolean,
  ): Partial<QuestionView> {
    const address = (place: string | number) => `/api/games/${this.state.code}/flag/${id}/${place}`
    return {
      choices: pick && !revealed ? ['A', 'B', 'C', 'D'] : choices,
      ...(pick && { pick }),
      ...(shown && { flag: address(revealed ? 'colours' : 'shown') }),
      ...(flags && (pick || revealed) && { flags: choices.map((_, i) => address(i)) }),
    }
  }

  /** What the screens show of a question from its start to its reveal, choices aside. */
  private shown(question: Playable, deal: Deal | null): Partial<QuestionView> {
    switch (question.type) {
      case 'hints':
        return { hints: question.hints }
      case 'estimate': {
        const { unit, clue } = question
        return { ...(unit && { unit }), ...(clue && { clue }) }
      }
      case 'order':
        return { items: deal!.choices, direction: question.direction }
      case 'sudoku':
        return { givens: question.givens }
      case 'list':
      case 'pair':
        return { choices: deal!.choices }
      case 'chain':
        return {
          steps: question.steps.slice(0, deal!.count).map(({ text }) => text),
          each: this.rules.kinds.chain.each,
        }
      case 'letters': {
        const names = categoryNames[this.state.settings.lang]
        return { letter: question.letter, categories: question.categories.map((one) => names[one]) }
      }
      case 'mini':
        return { puzzle: question.items }
      case 'audio':
        return { choices: deal!.choices, song: !!question.artist }
      case 'clip':
      case 'witness':
        return { choices: deal!.choices }
      case 'game':
        return { choices: deal!.choices, shows: question.shows }
      default:
        return {}
    }
  }

  private solution(question: Playable, deal = this.state.current?.deal): Solution {
    const { explanation } = question
    const right =
      question.type === 'order'
        ? { items: question.items }
        : question.type === 'sudoku'
          ? { grid: question.solution }
          : question.type === 'letters'
            ? {}
            : question.type === 'mini'
              ? { play: question.right }
              : question.type === 'list'
                ? { intruder: question.intruder }
                : question.type === 'chain'
                  ? {
                      steps: question.steps
                        .slice(0, deal?.count)
                        .map(({ text, answer }) => ({ text, answer })),
                    }
                  : { answer: rightLabel(question) }
    const credit = (question.type === 'picture' || question.type === 'game') && question.credit
    return { ...right, ...(explanation && { explanation }), ...(credit && { credit }) }
  }

  options(): Options {
    const { settings, plan } = this.state
    const { teams, actions, lastDouble, rounds, mixed = false, games = false, duels = false, tokens = false, pot = false, star = false } = settings
    const kinds = settings.kinds.filter((kind) => canCome(settings, kind))
    // The plan is made at the start; nothing is doubled in a game of one round.
    // Nor is there a ranking before another round.
    const several = (plan.length || rounds) > 1
    return { kinds, guests: guestKinds(settings), teams, actions, lastDouble: lastDouble && several, mixed, games, duels: duels && several, tokens, pot: pot && (plan.length > 0 ? this.state.pot !== undefined && (this.mainRound()?.pot || this.sides().length >= leastSides) : kinds.some((kind) => potKinds.includes(kind))),
      star: star && (plan.length > 0 ? !!this.state.star : hasRankings(this.rules, rounds)) }
  }

  private common(): CommonView {
    const { state } = this
    const round = this.mainRound()
    const open = ['reading', 'question', 'holding'].includes(state.phase)
    const shown = open || state.phase === 'vote' || state.phase === 'sequel'
    const revealed = state.phase === 'reveal' ? state.history.at(-1)! : null
    let question = shown ? this.questionView() : null
    let solution: CommonView['solution'] = null
    if (revealed) {
      const source = this.find(revealed.key)!
      question = {
        id: 0,
        kind: revealed.kind,
        theme: themeless(revealed.kind) ? null : this.themeOf(source),
        text: source.text,
        limit: this.limit(revealed.deal, revealed.kind),
        ...(source.type === 'choice' && { choices: revealed.deal!.choices }),
        ...this.shown(source, revealed.deal),
        ...(source.type === 'flag' && this.flagView(source, revealed.id!, revealed.deal!, true)),
      }
      solution = this.solution(source, revealed.deal)
    }
    // A duel comes before a mini-game: the actions already used are for that one.
    const before =
      ['reveal', 'ranking'].includes(state.phase) || (state.phase === 'intro' && !!this.duelPlayed())
    return {
      code: state.code,
      lang: state.settings.lang,
      options: this.options(),
      phase: state.phase,
      endsAt: state.endsAt,
      openAt: open ? state.current!.openAt : null,
      paused: state.paused && {
        resumeAt: state.paused.resumeAt,
        auto: state.paused.auto,
        ...(state.paused.music && { music: true }),
      },
      players: state.players.length,
      teams: state.settings.teams ? state.teams.map(({ id }) => this.teamView(id)!) : null,
      round: round && {
        index: state.roundIndex,
        total: state.plan.length,
        kind: round.kind as Kind,
        theme: round.theme,
        double: this.isDouble(),
        ...(round.kind === 'pair' && { options: this.optionsOf(round.keys[round.index]!) }),
        pot: !!round.pot,
      },
      star: this.starView(),
      shared: revealed?.pot === undefined ? null : this.sharedView(revealed.pot),
      interlude: state.interlude?.kind === 'mini' ? interludeView(state.interlude) : null,
      nextInterlude: before ? interludeView(this.nextInterlude()) : null,
      duel: this.duelView(),
      duelAhead: this.duelAhead(),
      progress: state.interlude || !round?.keys.length ? null : { index: round.index, total: round.keys.length },
      question,
      solution,
      actions: revealed && this.actionViews(revealed),
      ladder: this.ladderView(),
      loads: state.phase === 'loading' ? this.kindAsked()! : null,
      nextKind: state.phase === 'ranking' || (state.phase === 'reveal' && this.playsBetween()) ? this.kindOfRound(state.roundIndex + 1) : null,
      themeChoice: state.phase === 'ranking' ? state.themeChoice : null,
      roundChoice: this.roundChoiceView(),
      last: this.lastView(),
      plan: state.phase === 'plan' ? this.steps() : null,
      ready: this.readyView(),
    }
  }

  private roundChoiceView(): CommonView['roundChoice'] {
    const { phase, roundChoice } = this.state
    if (phase !== 'ranking' || !roundChoice) return null
    return { ...roundChoice, options: roundChoice.options.map(({ kind }) => kind) }
  }

  /** At a ranking: the last side, and what it can still do. */
  private lastView(): CommonView['last'] {
    const { phase, last, duel, themeChoice, roundChoice } = this.state
    // `last` is absent from the games saved before it.
    const id = last ?? duel?.challenger
    const side = this.sides().find((one) => one.id === id)
    if (phase !== 'ranking' || !side) return null
    const can: Advantage[] = []
    if (roundChoice && !roundChoice.chosen) can.push('round')
    if (themeChoice && !themeChoice.chosen) can.push('theme')
    if (this.rivalsOf(side)) can.push('duel')
    if (this.actsAgain(side)) can.push('actions')
    return { side: this.sideView(side.id)!, can }
  }

  private actsAgain({ free }: Side) {
    return this.withActions() && readFree(free).length > 0 && !this.endsOnLadder()
  }

  private optionsOf(key: string): string[] {
    const question = this.find(key)
    return question?.type === 'pair' ? question.options : []
  }

  playerView(
    id: string,
    common = this.common(),
    standings = this.standings(),
    offers = this.offers(),
  ): PlayerView | null {
    const { state } = this
    const player = this.byId(id)
    if (!player) return null
    const last = state.phase === 'reveal' ? state.history.at(-1)! : null
    const outcome = last?.outcomes[id]
    const participants = last ? last.participants : (state.current?.participants ?? [])
    const side = this.sideOf(player)
    const over = state.phase === 'podium' || state.phase === 'closed'
    // Absent for a lone player in true or false, and for who arrived since.
    const decided = last?.finals?.[side.id]
    const climb = this.climbView(player)
    let { question } = common
    if (climb && question && !last) question = { ...question, limit: this.limitOf(id) }
    let verdict = outcome?.verdict ?? 'none'
    if (last && decided !== undefined) {
      const { key, deal } = last
      verdict = decided ? judge(this.rules, this.find(key)!, decided, deal ?? undefined) : 'none'
    }
    const concerned = ({ team, target }: ActionView) => [team.id, target?.id].includes(side.id)
    const many = (common.actions?.length ?? 0) > maxTargets
    return {
      ...common,
      question,
      star: common.star && { ...common.star, mine: this.namedView(player) },
      actions: many ? common.actions!.filter(concerned) : common.actions,
      teams: state.phase === 'lobby' ? common.teams : null,
      role: 'player',
      me: {
        id,
        nick: player.nick,
        side: side.id,
        team: this.teamView(player.team),
        score: side.score,
        rank: standings.find((standing) => standing.id === side.id)!.rank,
        recovery: player.recovery,
      },
      isReady: this.going.has(id),
      playing: participants.includes(id),
      answer: outcome?.answer ?? state.current?.answers[id]?.answer ?? null,
      mates: this.matesView(player),
      vote: this.voteView(id),
      result: last && {
        verdict,
        ...(player.team && decided !== undefined && { decided }),
        points: (last.gains[side.id]?.delta ?? 0) + this.moved(side.id, last),
        bonus: this.speedBonus(side.id, last),
        seconds: outcome && outcome.verdict !== 'none' ? outcome.seconds : null,
        ...(outcome?.answer.mode === 'chain' && {
          places: judgeSteps(this.stepsOf(last), outcome.answer.texts).map((one) => one !== 'wrong'),
        }),
        flagged: id in (last.flags ?? {}),
        mates: player.team
          ? this.members(player.team)
              .filter((mate) => mate.id !== id)
              .map((mate) => ({
                nick: mate.nick,
                verdict: last.outcomes[mate.id]?.verdict ?? 'none',
              }))
          : [],
        words:
          last.words && outcome
            ? ownWords(last.words, id, outcome.answer, this.pointsOfWord(last, this.boostOf(outcome.side, last)))
            : null,
      },
      offer: offers.get(side.id) ?? null,
      bought: this.boughtView(side.id),
      rivals: this.rivalsOf(side),
      freeAction: this.actsAgain(side),
      doubled: this.doubledView(side.id),
      token: this.tokenView(id, side.id),
      climb,
      podium: over ? standings.slice(0, 3) : null,
      recap: this.recap(standings)?.players.get(id) ?? null,
    }
  }

  hostView(common = this.common(), standings = this.standings()): HostView {
    const { state } = this
    let { question } = common
    if (['risk', 'music', 'film', 'videogame'].includes(question?.kind ?? '') && !state.round?.pot && state.phase !== 'reveal') {
      // Shown on the television, the choices would give the free answer away.
      question = { ...question! }
      delete question.choices
      delete question.two
    }
    const last = state.history.at(-1)
    const { current } = state
    const present = current?.participants.filter((id) => this.byId(id)) ?? []
    let answered = present.filter((id) => current!.answers[id]).length
    let expected = present.length
    const { duel } = common
    if (common.ladder && question && state.phase !== 'reveal') {
      const sides = new Set(present.map((id) => this.sideOf(this.byId(id)!).id))
      expected = sides.size
      answered = [...sides].filter((side) => this.hasDecided(side)).length
      // Longer when a lifeline has given more time to somebody.
      if (state.phase === 'question') {
        const limit = Math.round((state.endsAt! - current!.openAt) / 1000)
        question = { ...question, limit }
      }
    }
    if (state.phase === 'vote') {
      // Those who left without finishing are not waited for.
      const voters = this.jury().filter(({ id, done }) => done || this.here(id))
      expected = voters.length
      answered = voters.filter(({ done }) => done).length
    }
    const labels = question?.categories ?? []
    return {
      ...common,
      question,
      star: common.star && { ...common.star, named: state.star!.named.length },
      role: 'host',
      settings: state.settings,
      standings,
      people: state.players.map(({ id, nick, team }) => ({
        id,
        nick,
        team,
        here: this.here(id),
        ready: this.going.has(id),
      })),
      plan: common.plan ?? (state.phase === 'ranking' ? this.steps() : null),
      answered,
      expected,
      doubts:
        state.phase === 'vote' && !state.paused
          ? doubtViews(labels, current!.vote!.words.filter(this.stands))
          : null,
      voting:
        state.phase === 'vote' && !state.paused
          ? this.jury().flatMap(({ id, done }) => (!done && this.here(id) ? [this.byId(id)!.nick] : []))
          : null,
      found:
        state.phase === 'reveal' && last!.words
          ? foundViews(labels, last!.words, this.pointsOfWord(last!), (id) => this.byId(id)?.nick)
          : null,
      ...(duel &&
        question &&
        state.phase !== 'reveal' && {
          duel: {
            ...duel,
            answered: {
              challenger: this.hasDecided(duel.challenger.id),
              opponent: this.hasDecided(duel.opponent.id),
            },
          },
        }),
      spread: state.phase === 'reveal' ? this.spread(last!) : null,
      race: this.raceView(),
      shift: state.phase === 'reveal' ? this.shiftOf(last!) : null,
      decided: state.phase === 'reveal' ? this.decided(last!) : [],
      tokens: state.phase === 'reveal' ? this.tokensShown(last!) : [],
      fallen: state.phase === 'reveal' ? this.fallen(last!) : [],
      track: this.trackView(),
      picture: this.pictureView(),
      revealed: this.pictureView(true),
      startable: state.phase !== 'lobby' || this.canStart(),
      flag: last
        ? {
            text: this.find(last.key)?.text ?? last.key,
            done: last.flagged,
          }
        : null,
      recap: this.recap(standings)?.game ?? null,
    }
  }

  /** Said only when there is a question left to feel it. */
  private shiftOf({ shift }: Asked): HostView['shift'] {
    if (!shift || this.nextRound() === null) return null
    return shift > 0 ? 'up' : 'down'
  }

  private spread(asked: Asked): Spread {
    const question = this.find(asked.key)!
    const outcomes = Object.values(asked.outcomes)
    const count = (test: (answer: Answer) => boolean) =>
      outcomes.filter(({ answer }) => test(answer)).length
    const dealt = asked.deal?.choices ?? []
    const typed = new Map<string, Spread['typed'][number]>()
    for (const { answer, verdict } of outcomes) {
      const text = said(answer)
      if (text === null) continue
      const same = normalise(text)
      const entry = typed.get(same) ?? { text, count: 0, right: false }
      entry.count++
      entry.right ||= verdict === 'right' || verdict === 'close'
      typed.set(same, entry)
    }
    let choices: Spread['choices'] = []
    if (question.type === 'truefalse') {
      choices = [true, false].map((value) => ({
        label: value,
        count: count((answer) => answer.mode === 'bool' && answer.value === value),
        right: value === question.answer,
      }))
    } else if (question.type === 'list') {
      choices = dealt.map((label, i) => ({
        label,
        count: count((a) => a.mode === 'picks' && a.picks.includes(i)),
        right: label !== question.intruder,
      }))
    } else if (
      question.type === 'choice' ||
      titled(question) ||
      question.type === 'witness' ||
      question.type === 'pair' ||
      question.type === 'flag'
    ) {
      const answer = rightLabel(question)
      choices = asked.deal!.choices.map((label, i) => ({
        label,
        count: count((a) => (a.mode === 'two' || a.mode === 'four') && a.choice === i),
        right: label === answer,
      }))
    }
    const spoken = count(({ mode }) => mode !== 'pass' && mode !== 'stop')
    return {
      choices,
      typed: [...typed.values()].sort((a, b) => b.count - a.count).slice(0, 5),
      closest:
        question.type === 'estimate' || question.type === 'year'
          ? this.closest(asked, question.answer)
          : [],
      placed:
        question.type === 'order'
          ? question.items.map((_, i) =>
              count((a) => a.mode === 'order' && placed(question.items, a.order, dealt)[i]!),
            )
          : this.stepsOf(asked).map((step, i) =>
              count((a) => a.mode === 'chain' && judgeSteps([step], [a.texts[i] ?? ''])[0] !== 'wrong'),
            ),
      finished:
        question.type === 'sudoku'
          ? outcomes.filter(({ verdict }) => verdict === 'right').length
          : null,
      silent: asked.participants.length - spoken,
    }
  }

  /** The best estimates, the quickest first when equal. */
  private closest(asked: Asked, right: number): Spread['closest'] {
    return Object.entries(asked.outcomes)
      .flatMap(([id, { answer, seconds }]) => {
        const nick = this.byId(id)?.nick
        if (answer.mode !== 'number' || nick === undefined) return []
        return [{ nick, value: answer.value, gap: Math.abs(answer.value - right), seconds }]
      })
      .sort((a, b) => a.gap - b.gap || a.seconds - b.seconds)
      .slice(0, 5)
      .map(({ nick, value }) => ({ nick, value }))
  }

  /** Every view at once, sharing what they have in common. */
  views() {
    const common = this.common()
    const standings = this.standings()
    const offers = this.offers()
    return {
      player: (id: string) => this.playerView(id, common, standings, offers),
      host: () => this.hostView(common, standings),
    }
  }

  markReady(id: string, question: number) {
    this.log('ready', { ...this.who(id), question }, 'debug')
    this.ready.set(id, question)
    this.checkProgress()
  }
}

/** A typed answer, in one line; null for the others. */
function said(answer: Answer): string | null {
  if (answer.mode === 'typed') return answer.text
  if (answer.mode !== 'song') return null
  return `${answer.artist.trim() || '?'} – ${answer.title.trim() || '?'}`
}

/** Any answer, in one line, for the review file; null for who has said nothing. */
function inWords(answer: Answer, deal: Deal | null): string | null {
  const clear: unknown = said(answer) ?? inClear(answer, deal)
  if (answer.mode === 'pass' || answer.mode === 'stop' || clear === null) return null
  return Array.isArray(clear) ? clear.map((one) => String(one).trim() || '?').join(', ') : String(clear)
}

function cleanNick(raw: string): string | null {
  const nick = raw
    .replace(/[\p{C}\p{Z}]+/gu, ' ')
    .trim()
    .normalize('NFC')
  const length = [...nick].length
  return length >= 1 && length <= 16 && nickKey(nick) ? nick : null
}
