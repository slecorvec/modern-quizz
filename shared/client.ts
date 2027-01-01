import type { ClientMessage, ErrorCode, Options, QuestionView, ServerMessage, View } from './messages.ts'
import type { Answer } from './types.ts'

/** What the browser's WebSocket offers and this file uses. */
export interface Socket {
  send(data: string): void
  close(): void
  onopen: ((event: never) => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event: never) => void) | null
}

export interface ClientOptions {
  open: () => Socket
  /** Called at each connection: who we are. */
  hello: () => ClientMessage
  onChange: () => void
  onError?: (code: ErrorCode) => void
  /** Loads what a question shows, before this screen says that it is ready for it. */
  prepare?: (question: QuestionView) => Promise<void>
  /** The key that brings this phone back; null when it is worth nothing any more. */
  onKey?: (key: string | null) => void
}

interface Pending {
  question: number
  answer: Answer
  seconds: number
}

const pingEvery = 2000
const silenceLimit = 6500
const resendEvery = 1000
const backoff = [250, 500, 1000, 2000]

/**
 * The phone's side of a game: connection, clock, response time, resending. Used as is by the
 * web pages and by the simulated players of the tests.
 */
export class QuizClient {
  online = false
  view: View | null = null
  /** Set while the game waits for a nickname. */
  welcome: { code: string; started: boolean; options: Options } | null = null
  /** True while the running question can be answered on this screen. */
  open = false
  pending: Pending | null = null
  /** The pending answer was sent by the clock, not by the player. */
  private timedOut = false
  /** What is on the screen but not sent: it goes at the limit, instead of nothing. */
  private draft: { question: number; answer: Answer } | null = null

  private readonly options: ClientOptions
  private socket: Socket | null = null
  private samples: { trip: number; offset: number }[] = []
  private offset = 0
  private lastHeard = 0
  private attempts = 0
  private stopped = false
  /** How late the running question appeared here: not the player's fault. */
  private late: { question: number; by: number } | null = null
  private hidden = false
  private pinger: ReturnType<typeof setInterval> | undefined
  private retry: ReturnType<typeof setTimeout> | undefined
  private gate: ReturnType<typeof setTimeout> | undefined
  private resender: ReturnType<typeof setInterval> | undefined

  constructor(options: ClientOptions) {
    this.options = options
    this.connect()
  }

  // --- Connection ------------------------------------------------------------------------

  private connect() {
    clearTimeout(this.retry)
    this.drop()
    if (this.stopped) return
    const socket = this.options.open()
    this.socket = socket
    this.lastHeard = Date.now()
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.samples = []
      this.send(this.options.hello())
      if (this.hidden) this.send({ type: 'visible', visible: false })
      // Not at the next turn of the resender: a second can cost points.
      if (this.pending) this.send({ type: 'answer', ...this.pending })
      this.ping()
    }
    socket.onmessage = ({ data }) => {
      if (this.socket === socket) this.receive(JSON.parse(String(data)) as ServerMessage)
    }
    socket.onclose = () => {
      if (this.socket === socket) this.lost()
    }
    this.pinger = setInterval(() => {
      if (Date.now() - this.lastHeard > silenceLimit) this.lost()
      else this.ping()
    }, pingEvery)
  }

  private drop() {
    clearInterval(this.pinger)
    const { socket } = this
    this.socket = null
    socket?.close()
  }

  private lost() {
    this.drop()
    if (this.online) {
      this.online = false
      this.options.onChange()
    }
    if (this.stopped) return
    const delay = backoff[Math.min(this.attempts++, backoff.length - 1)]!
    this.retry = setTimeout(() => this.connect(), delay)
  }

  /** Locked phone, or another page in front: a question that opens now is not seen. */
  hide() {
    this.hidden = true
    this.send({ type: 'visible', visible: false })
  }

  /** The page is back on screen: its connection and its clock may both be stale. */
  wake() {
    this.hidden = false
    if (this.stopped) return
    this.turn()
    if (!this.online || Date.now() - this.lastHeard > pingEvery * 2) return this.connect()
    this.samples = []
    this.ping()
    this.send({ type: 'visible', visible: true })
  }

  stop() {
    this.stopped = true
    this.drop()
    for (const timer of [this.retry, this.gate]) clearTimeout(timer)
    clearInterval(this.resender)
  }

  send(message: ClientMessage) {
    try {
      this.socket?.send(JSON.stringify(message))
    } catch {
      // Not connected: whatever matters is sent again after the reconnection.
    }
  }

  private receive(message: ServerMessage) {
    this.lastHeard = Date.now()
    this.attempts = 0
    switch (message.type) {
      case 'pong':
        return this.measure(message.at, message.now)
      case 'prepare':
        return void this.prepare(message.question)
      case 'welcome':
        this.online = true
        this.view = null
        this.welcome = { code: message.code, started: message.started, options: message.options }
        return this.options.onChange()
      case 'joined':
        return this.options.onKey?.(message.key)
      case 'error':
        if (message.code === 'bad-key' || message.code === 'removed') this.options.onKey?.(null)
        if (message.code === 'removed') this.connect()
        if (message.code === 'no-game' || message.code === 'not-admin') this.stop()
        return this.options.onError?.(message.code)
      case 'view':
        this.online = true
        this.welcome = null
        this.view = message.view
        if (message.view.phase === 'closed') this.stop()
        this.settle()
        return this.options.onChange()
    }
  }

  private async prepare(question: QuestionView) {
    // At once when it is only text.
    if (question.flag || question.flags) await this.options.prepare?.(question)
    this.send({ type: 'ready', question: question.id })
  }

  // --- Clock -----------------------------------------------------------------------------

  private ping() {
    this.send({ type: 'ping', at: Date.now() })
  }

  private measure(sentAt: number, serverTime: number) {
    const now = Date.now()
    const trip = now - sentAt
    this.samples.push({ trip, offset: serverTime + trip / 2 - now })
    if (this.samples.length > 10) this.samples.shift()
    if (this.samples.length < 5) this.ping()
    // The quickest exchange is the most precise. The clock does not move under a running
    // question, or the response time would move with it.
    if (this.open && this.samples.length > 1) return
    this.offset = this.samples.reduce((a, b) => (b.trip < a.trip ? b : a)).offset
    const { open } = this
    this.settle()
    // Just as the question opens: nothing else tells the screen.
    if (this.open !== open) this.options.onChange()
  }

  now(): number {
    return Date.now() + this.offset
  }

  // --- Question --------------------------------------------------------------------------

  /** Opens and closes the answers of this screen at the right instants. */
  private settle() {
    clearTimeout(this.gate)
    const { view } = this
    if (this.pending && this.timedOut && (view?.question?.limit ?? 0) > this.pending.seconds) {
      // A lifeline has just given more time.
      this.pending = null
      clearInterval(this.resender)
    }
    const { pending } = this
    // Tapped just as the 50:50 removed it: the server has refused it.
    const two = view?.role === 'player' ? view.climb?.two : null
    const removed = pending?.answer.mode === 'four' && two && !two.includes(pending.answer.choice)
    const over = view?.phase === 'vote' || view?.phase === 'sequel'
    if (pending && (view?.question?.id !== pending.question || this.sent() || removed || over)) {
      this.pending = null
      clearInterval(this.resender)
    }
    this.open = false
    if (view?.role !== 'player' || !view.question || view.openAt === null || !view.playing) return
    if (!['reading', 'question', 'holding'].includes(view.phase)) return
    if (view.paused && view.paused.resumeAt === null) return

    const { id, limit } = view.question
    const now = this.now()
    const opensAt = Math.max(view.openAt, view.paused?.resumeAt ?? 0)
    const closesAt = view.openAt + limit * 1000
    if (now < opensAt) {
      this.gate = setTimeout(() => this.turn(), opensAt - now)
    } else if (now < closesAt) {
      this.open = true
      if (!this.hidden && this.late?.question !== id) {
        this.late = { question: id, by: Math.max(0, now - view.openAt) }
      }
      this.gate = setTimeout(() => this.turn(), closesAt - now)
    } else if (!this.answered) {
      // Nothing more to wait for from this phone.
      const answer: Answer = this.draft?.question === id ? this.draft.answer : { mode: 'pass' }
      this.push({ question: id, answer, seconds: limit }, true)
    }
  }

  private turn() {
    this.settle()
    this.options.onChange()
  }

  private sent(): boolean {
    return this.view?.role === 'player' && this.view.answer !== null
  }

  /** The answer given to the running question, acknowledged or not. */
  get answered(): Answer | null {
    if (this.view?.role !== 'player') return null
    return this.view.answer ?? this.pending?.answer ?? null
  }

  answer(answer: Answer) {
    const { view } = this
    if (!this.open || this.answered || !view?.question || view.openAt === null) return
    const by = this.late?.question === view.question.id ? this.late.by : 0
    const seconds = Math.max(0, (this.now() - view.openAt - by) / 1000)
    this.push({ question: view.question.id, answer, seconds })
    this.options.onChange()
  }

  /** Keeps an unfinished answer to the running question; null when there is nothing to send. */
  keep(answer: Answer | null) {
    const id = this.view?.question?.id
    this.draft = answer && id !== undefined ? { question: id, answer } : null
  }

  private push(pending: Pending, timedOut = false) {
    this.pending = pending
    this.timedOut = timedOut
    const send = () => this.send({ type: 'answer', ...pending })
    send()
    clearInterval(this.resender)
    this.resender = setInterval(send, resendEvery)
  }
}
