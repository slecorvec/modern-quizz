import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QuizClient, type Socket } from '../shared/client.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

// --- The phone, with a socket that only records -------------------------------------------
function phone() {
  const sockets: (Socket & { sent: any[] })[] = []
  /** Can the screen take an answer, as far as it has been told? */
  const screen = { open: false }
  const client: QuizClient = new QuizClient({
    open: () => {
      const s = {
        sent: [] as any[],
        send: (d: string) => void s.sent.push(JSON.parse(d)),
        close: () => {},
        onopen: null,
        onmessage: null,
        onclose: null,
      } as any
      sockets.push(s)
      return s
    },
    hello: () => ({ type: 'hello', role: 'player', code: 'ABCD' }),
    onChange: () => void (screen.open = client.open),
  })
  const hear = (message: object) => sockets.at(-1)!.onmessage!({ data: JSON.stringify(message) })
  const see = (id: number, over: object = {}) =>
    hear({
      type: 'view',
      view: {
        role: 'player',
        phase: 'question',
        playing: true,
        answer: null,
        paused: null,
        openAt: Date.now(),
        question: { id, limit: 25 },
        ...over,
      },
    })
  const answers = () => sockets.flatMap(({ sent }) => sent).filter(({ type }) => type === 'answer')
  const connect = () => sockets.at(-1)!.onopen!(null as never)
  connect()
  return { client, screen, sockets, hear, see, answers, connect }
}

it('[ADMIN-02] a long pause does not pass for the player', () => {
  const p = phone()
  p.see(1, { paused: { resumeAt: null, auto: false } })
  for (let i = 0; i < 30; i++) {
    vi.advanceTimersByTime(1000)
    p.hear({ type: 'pong', at: Date.now(), now: Date.now() })
  }
  expect(p.answers()).toEqual([])
})

it('[FLOW-04] at the limit, the phone says that nothing more will come', () => {
  const p = phone()
  p.see(1)
  for (let i = 0; i < 26; i++) {
    vi.advanceTimersByTime(1000)
    p.hear({ type: 'pong', at: Date.now(), now: Date.now() })
  }
  expect(p.answers()[0]).toMatchObject({ question: 1, answer: { mode: 'pass' } })
})

it('[TIME-07] an answer never acknowledged does not count for the next question', () => {
  const p = phone()
  p.see(1)
  p.client.answer({ mode: 'pass' })
  p.see(2)
  expect(p.client.answered).toBeNull()
})

it('[TIME-07] an answer not acknowledged is sent again as soon as the connection is back', () => {
  const p = phone()
  p.see(1)
  p.client.answer({ mode: 'pass' })
  p.sockets.at(-1)!.onclose!(null as never)
  vi.advanceTimersByTime(300)
  p.connect()
  expect(p.sockets[1]!.sent.map(({ type }) => type)).toEqual(['hello', 'answer', 'ping'])
})

it('[BACK-11] the server is told that the page is visible again', () => {
  const p = phone()
  p.see(1)
  p.client.wake()
  expect(p.sockets.at(-1)!.sent).toContainEqual({ type: 'visible', visible: true })
})

it('[BACK-04] the time of a woken phone starts before its connection is back', () => {
  const p = phone()
  p.client.hide()
  p.see(1)
  vi.advanceTimersByTime(10_000)
  p.client.wake()
  vi.advanceTimersByTime(3000)
  p.client.answer({ mode: 'pass' })
  p.connect()
  p.see(1)
  vi.advanceTimersByTime(1000)
  expect(p.answers()[0].seconds).toBe(3)
})

it('[BACK-11] a hidden page says so again when it reconnects', () => {
  const p = phone()
  p.see(1)
  p.client.hide()
  p.sockets.at(-1)!.onclose!(null as never)
  vi.advanceTimersByTime(300)
  p.connect()
  expect(p.sockets).toHaveLength(2)
  expect(p.sockets[1]!.sent.map(({ type }) => type)).toEqual(['hello', 'visible', 'ping'])
})

it('[BACK-09] a silent connection is replaced', () => {
  const p = phone()
  p.see(1)
  vi.advanceTimersByTime(9000)
  expect(p.sockets).toHaveLength(2)
})

it('[BACK-02] every cut is repaired as quickly', () => {
  const p = phone()
  for (let i = 0; i < 5; i++) {
    p.see(1)
    p.sockets.at(-1)!.onclose!(null as never)
    vi.advanceTimersByTime(300)
    expect(p.sockets).toHaveLength(i + 2)
    p.connect()
  }
})

it('[ADMIN-12] a closed game is not looked for again', () => {
  const p = phone()
  p.see(1, { phase: 'closed' })
  p.sockets[0]!.onclose!(null as never)
  vi.advanceTimersByTime(5000)
  expect(p.sockets).toHaveLength(1)
})

it('[TIME-02] the quickest exchange sets the clock', () => {
  const p = phone()
  const at = Date.now()
  p.hear({ type: 'pong', at, now: at })
  vi.advanceTimersByTime(1000)
  p.hear({ type: 'pong', at, now: at + 900 })
  expect(p.client.now()).toBe(Date.now())
})

it('[TIME-02] the clock does not move during a question', () => {
  const p = phone()
  p.hear({ type: 'pong', at: Date.now(), now: Date.now() })
  const sent = Date.now()
  vi.advanceTimersByTime(400)
  p.hear({ type: 'pong', at: sent, now: sent }) // quicker ones come later
  p.see(1)
  const before = p.client.now() - Date.now()
  for (let i = 0; i < 9; i++) p.hear({ type: 'pong', at: Date.now() - 800, now: Date.now() })
  expect(p.client.now() - Date.now()).toBe(before)
})

it('[TIME-02] the clock is set again after a sleep', () => {
  const p = phone()
  const at = Date.now()
  p.hear({ type: 'pong', at, now: at })
  p.see(1, { phase: 'reveal', openAt: null })
  p.client.wake()
  p.hear({ type: 'pong', at: at - 100, now: at + 60_000 })
  expect(p.client.now()).toBeGreaterThan(at + 50_000)
})

it('[TIME-02] the screen is told when a measure of the clock opens the question', () => {
  const p = phone()
  p.see(1, { phase: 'reading', openAt: Date.now() + 50 })
  expect(p.screen.open).toBe(false)
  // The phone is late by 60 ms: the question is already open.
  p.hear({ type: 'pong', at: Date.now(), now: Date.now() + 60 })
  expect(p.client.open).toBe(true)
  expect(p.screen.open).toBe(true)
})
