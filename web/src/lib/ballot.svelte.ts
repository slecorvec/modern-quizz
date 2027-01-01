import { roomLetters, type Ballot, type MainBallot, type Poll, type VoterBallot } from '../../../shared/ballot.ts'
import type { ClientMessage, ErrorCode, ServerMessage } from '../../../shared/messages.ts'
import { recall, remember } from './i18n.svelte.ts'

const pingEvery = 4000
const silenceLimit = 10_000
const retryEvery = 2000

const secret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
/** Kept by the browser, or for as long as the page when it keeps nothing. */
function kept(name: string, valid: RegExp, make: () => string) {
  const known = recall(name)
  if (known && valid.test(known)) return known
  const made = make()
  remember(name, made)
  return made
}

/** The connection of a screen to the votes of a tier list. It comes back alone. */
class Line<View extends Ballot> {
  view = $state.raw<View | null>(null)
  online = $state(false)
  error = $state<ErrorCode | null>(null)
  private now = $state(Date.now())
  private heard = 0
  /** When the view came. */
  private told = 0
  private socket: WebSocket | null = null
  private over = false
  private retry: ReturnType<typeof setTimeout> | undefined
  private lock: WakeLockSentinel | null = null
  private readonly hello: () => ClientMessage[]
  private readonly refused: ((error: ErrorCode) => void) | undefined

  constructor(hello: () => ClientMessage[], refused?: (error: ErrorCode) => void) {
    this.hello = hello
    this.refused = refused
    this.connect()
    const clock = setInterval(() => (this.now = Date.now()), 250)
    const pinger = setInterval(() => {
      if (Date.now() - this.heard > silenceLimit && this.socket?.readyState === WebSocket.OPEN) this.connect()
      else this.send({ type: 'ping', at: Date.now() })
    }, pingEvery)
    const back = () => {
      if (document.visibilityState !== 'visible') return
      void this.stayAwake()
      if (!this.online || Date.now() - this.heard > pingEvery * 1.5) this.connect()
    }
    document.addEventListener('visibilitychange', back)
    void this.stayAwake()
    $effect(() => () => {
      clearInterval(clock)
      clearInterval(pinger)
      document.removeEventListener('visibilitychange', back)
      void this.lock?.release().catch(() => {})
      this.stop()
    })
  }

  private connect() {
    if (this.over) return
    clearTimeout(this.retry)
    const former = this.socket
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = new WebSocket(`${scheme}://${location.host}/ws`)
    this.socket = socket
    former?.close()
    this.heard = Date.now()
    socket.onopen = () => this.hello().forEach((message) => this.send(message))
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket) return
      this.heard = Date.now()
      const message = JSON.parse(String(data)) as ServerMessage
      if (message.type === 'ballot') {
        this.view = message.ballot as View
        this.now = this.told = this.heard
        this.online = true
        this.error = null
      } else if (message.type === 'error') {
        this.error = message.code
        this.refused?.(message.code)
        // Tried again: the main screen opens the vote again after a restart of the server.
        socket.close()
      }
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.online = false
      this.retry = setTimeout(() => this.connect(), retryEvery)
    }
  }

  send(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  /** For good: the page no longer needs it. */
  stop() {
    clearTimeout(this.retry)
    const { socket } = this
    this.socket = null
    this.online = false
    socket?.close()
    this.over = true
  }

  /** Of the countdown, by the clock of this screen from what the server said was left. */
  get seconds(): number | null {
    const left = this.view?.left
    return left == null ? null : Math.max(0, Math.ceil((left - (this.now - this.told)) / 1000))
  }

  /** Only offered by the browser over HTTPS. */
  private async stayAwake() {
    try {
      this.lock = (await navigator.wakeLock?.request('screen')) ?? null
    } catch {
      this.lock = null
    }
  }
}

const room = /^[A-Z]{5} \w{32}$/
const draw = () => {
  let code = ''
  // Five bits at a time, those beyond the last letter dropped: each letter is as likely.
  while (code.length < 5) code += roomLetters[crypto.getRandomValues(new Uint8Array(1))[0]! & 31] ?? ''
  return `${code} ${secret()}`
}

/** The main screen: it proposes what is voted on. */
export class MainLine extends Line<MainBallot> {
  code = $state('')
  /** Undefined before the page has said: the server may hold the votes of the page before a reload. */
  private poll: Poll | null | undefined

  constructor() {
    const name = 'quiz.tierList.room'
    let own = kept(name, room, draw)
    super(
      () => {
        const [code, key] = own.split(' ') as [string, string]
        const hello = { type: 'hello', role: 'main', code, key } as const
        return this.poll === undefined ? [hello] : [hello, { type: 'poll', poll: this.poll }]
      },
      (error) => {
        // Somebody else has this code.
        if (error !== 'not-admin') return
        own = draw()
        remember(name, own)
        this.code = own.slice(0, 5)
      },
    )
    this.code = own.slice(0, 5)
  }
  propose(poll: Poll | null) {
    this.poll = poll
    this.send({ type: 'poll', poll })
  }
  /** The votes decide, or the host with a `choice`. */
  decide(choice?: number) {
    if (this.view?.poll != null) this.send({ type: 'decide', poll: this.view.poll, ...(choice !== undefined && { choice }) })
  }
}

/** A phone: one voter per browser. */
export class VoterLine extends Line<VoterBallot> {
  constructor(code: string) {
    const key = kept('quiz.voter', /^\w{32}$/, secret)
    super(() => [{ type: 'hello', role: 'voter', code, key }])
  }
  choose(choice: number) {
    const { view } = this
    if (!view?.poll) return
    // At once on this screen: the server follows, or says otherwise.
    this.view = { ...view, mine: choice }
    this.send({ type: 'choose', poll: view.poll.id, choice })
  }
}
