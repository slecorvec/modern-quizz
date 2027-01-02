import { QuizClient, type Socket } from '../../../shared/client.ts'
import type {
  AdminAction,
  CommonView,
  ErrorCode,
  HostView,
  Notice,
  Options,
  PlayerView,
} from '../../../shared/messages.ts'
import type { Rules } from '../../../shared/rules.ts'
import type { Answer, Kind, Purchase, Use } from '../../../shared/types.ts'
import { device } from './device.ts'
import { i18n, recall, remember, t } from './i18n.svelte.ts'
import { loadFlags } from './pictures.svelte.ts'
import { vibration } from './vibration.svelte.ts'

interface Name {
  id: string
  fr: string
  en: string
}
export interface PublicInfo {
  publicUrl: string | null
  themes: (Name & { subthemes?: Name[] })[]
  rules: Rules
  /** Whether the server asks TMDB for the posters of films. */
  posters?: boolean
}

let info = $state.raw<PublicInfo | null>(null)
export async function loadInfo() {
  for (let wait = 500; !info; wait = Math.min(wait * 2, 4000)) {
    try {
      const reply = await fetch('/api/public')
      if (reply.ok) info = (await reply.json()) as PublicInfo
    } catch {
      // Tried again below.
    }
    if (!info) await new Promise((resolve) => setTimeout(resolve, wait))
  }
}
export const publicInfo = () => info
export const themeName = (id: string) =>
  info?.themes.find((theme) => theme.id === id)?.[i18n.lang] ?? id
/** What kind of question it is, when its round has welcomed it from another one. */
export const guestName = ({ round, question, interlude, duel }: CommonView) => {
  if (!round || !question || interlude || duel || question.kind === round.kind) return null
  return question.shows === 'picture' ? t('clearPicture') : i18n.names.kinds[question.kind as Kind].name
}
export const subthemeName = (theme: string, sub: string) =>
  info?.themes
    .find(({ id }) => id === theme)
    ?.subthemes?.find(({ id }) => id === sub)?.[i18n.lang] ?? t('rest')

/** The connection of this screen to a game, readable by the components. */
export class Session {
  player = $state.raw<PlayerView | null>(null)
  host = $state.raw<HostView | null>(null)
  online = $state(false)
  everOnline = $state(false)
  welcome = $state.raw<{ code: string; started: boolean; options: Options } | null>(null)
  open = $state(false)
  answered = $state.raw<Answer | null>(null)
  error = $state<ErrorCode | null>(null)
  /** Server time, refreshed ten times per second. */
  now = $state(0)
  readonly code: string
  /** Of the admin; empty on a phone. */
  readonly key: string
  private readonly client: QuizClient
  private readonly ticker: ReturnType<typeof setInterval>
  private lock: WakeLockSentinel | null = null
  /** The server knows which device this is. */
  private introduced = false

  constructor(code: string, admin?: string) {
    this.code = code
    this.key = admin ?? ''
    const name = `quiz.key.${code}`
    let key = recall(name)
    this.client = new QuizClient({
      open: () => {
        const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
        return new WebSocket(`${scheme}://${location.host}/ws`) as unknown as Socket
      },
      hello: () =>
        admin !== undefined
          ? { type: 'hello', role: 'host', code, key: admin }
          : { type: 'hello', role: 'player', code, ...(key && { key }) },
      onChange: () => this.refresh(),
      prepare: loadFlags,
      onError: (error) => {
        this.error = error
        this.refresh()
      },
      onKey: (value) => {
        key = value
        remember(name, value)
      },
    })
    this.ticker = setInterval(() => (this.now = this.client.now()), 100)
    document.addEventListener('visibilitychange', this.visibility)
    void this.stayAwake()
  }

  private refresh() {
    const { client } = this
    const { view } = client
    this.player = view?.role === 'player' ? view : null
    this.host = view?.role === 'host' ? view : null
    this.online = client.online
    this.everOnline ||= client.online
    this.welcome = client.welcome
    this.open = client.open
    this.answered = client.answered
    this.now = client.now()
    if (this.player && !this.introduced) {
      this.introduced = true
      client.send({ type: 'device', ...device(), vibrates: !vibration.able ? 'never' : vibration.on ? 'on' : 'off' })
    }
  }

  private readonly visibility = () => {
    if (document.visibilityState === 'visible') {
      this.client.wake()
      void this.stayAwake()
    } else {
      this.client.hide()
    }
  }

  /** Only offered by the browser over HTTPS. */
  private async stayAwake() {
    try {
      this.lock = (await navigator.wakeLock?.request('screen')) ?? null
    } catch {
      this.lock = null
    }
  }

  join(nick: string) {
    this.error = null
    this.client.send({ type: 'join', nick })
  }
  recover(recovery: string) {
    this.error = null
    this.client.send({ type: 'recover', recovery })
  }
  createTeam(name: string) {
    this.error = null
    this.client.send({ type: 'team', do: 'create', name })
  }
  joinTeam(team: string) {
    this.error = null
    this.client.send({ type: 'team', do: 'join', team })
  }
  leaveTeam() {
    this.error = null
    this.client.send({ type: 'team', do: 'leave' })
  }
  answer(answer: Answer) {
    this.client.answer(answer)
  }
  /** What to send at the limit if the player does not. */
  keep(answer: Answer | null) {
    this.client.keep(answer)
  }
  /** "Categories": whether the word of somebody else is valid. */
  vote(word: number, ok: boolean) {
    const question = this.player?.question?.id
    if (question !== undefined) this.client.send({ type: 'vote', question, word, ok })
  }
  endVote() {
    const question = this.player?.question?.id
    if (question !== undefined) this.client.send({ type: 'voted', question })
  }
  private told: { question: number; done: number } | null = null
  private telling: ReturnType<typeof setTimeout> | undefined
  /** Mini-game: how far the player is, for the main screen; twice per second at most. */
  progress(question: number, done: number) {
    if (this.told?.question === question && this.told.done === done) return
    const first = this.told?.question !== question
    this.told = { question, done }
    if (first) clearTimeout(this.telling)
    else if (this.telling !== undefined) return
    this.telling = setTimeout(() => {
      this.telling = undefined
      this.client.send({ type: 'progress', ...this.told! })
    }, 500)
  }
  chooseTheme(theme: string) {
    this.client.send({ type: 'theme', theme })
  }
  chooseRound(kind: Kind) {
    this.client.send({ type: 'round', kind })
  }
  challenge(target: string) {
    this.error = null
    this.client.send({ type: 'duel', do: 'ask', target })
  }
  chooseDuelTheme(theme: string) {
    this.client.send({ type: 'duel', do: 'theme', theme })
  }
  nameStar(text: string) {
    this.error = null
    this.client.send({ type: 'star', text })
  }
  placeToken(on: boolean) {
    this.error = null
    this.client.send({ type: 'token', on })
  }
  buy(purchase: Purchase) {
    this.error = null
    this.client.send({ type: 'action', ...purchase })
  }
  useLifeline(use: Use) {
    const question = this.player?.question?.id
    this.error = null
    if (question !== undefined) this.client.send({ type: 'lifeline', question, ...use })
  }
  sayReady(page: number, on: boolean) {
    this.client.send({ type: 'go', page, on })
  }
  flag() {
    this.client.send({ type: 'flag' })
  }
  /** Whether this screen can play the excerpt of a question, or show its picture. */
  track(question: number, ok: boolean, start?: number) {
    this.client.send({ type: 'track', question, ok, ...(start !== undefined && { start }) })
  }
  /** For the journal: what only this phone can see. */
  notice(of: Notice, ok: boolean) {
    this.client.send({ type: 'notice', of, ok })
  }
  admin(action: AdminAction) {
    this.error = null
    this.client.send({ type: 'admin', action })
  }
  /** Seconds left of a phase, never more than its length, `total`: this clock can be a little late. */
  until(at: number | null, total: number): number {
    return at === null ? 0 : Math.min(total, Math.max(0, (at - this.now) / 1000))
  }
  close() {
    clearInterval(this.ticker)
    document.removeEventListener('visibilitychange', this.visibility)
    void this.lock?.release().catch(() => {})
    this.client.stop()
  }
}
