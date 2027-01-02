import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createApp } from '../server/app.ts'
import { Ballots, type Seat } from '../server/ballots.ts'
import type { Config } from '../server/config.ts'
import { Store } from '../server/store.ts'
import type { Ballot, MainBallot, Poll, VoterBallot } from '../shared/ballot.ts'
import type { ClientMessage, ServerMessage } from '../shared/messages.ts'
import { mergeRules } from '../shared/rules.ts'
import { testLibrary } from './helpers.ts'

const key = (name: string) => name.padEnd(32, '0')
const yoda = { name: 'Yoda', work: 'Star Wars' }
const poll = (over: Partial<Poll> = {}): Poll => ({
  ...{ id: 1, mode: 'tiers', question: 'Who?', seconds: 60, cards: [yoda] },
  ...over,
})

describe('the votes, with a fake clock', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  interface Screen {
    address: string
    seat: Seat | null
    last: Ballot | null
    closed: boolean
  }
  const screen = (address = 'a'): Screen => ({ address, seat: null, last: null, closed: false })
  const open = (limits = {}) =>
    new Ballots<Screen>(
      mergeRules({ limits }),
      (to, ballot) => (to.last = ballot),
      (one) => (one.closed = true),
    )
  /** Long enough for the screens to be told, not for the votes to be counted. */
  const tell = () => vi.advanceTimersByTime(150)
  const main = (ballots: Ballots<Screen>, code = 'ABCDE', address = 'a') => {
    const one = screen(address)
    return { one, refused: ballots.enter(one, { role: 'main', code, key: key(`main${code}`) }) }
  }
  const phone = (ballots: Ballots<Screen>, name: string, code = 'ABCDE') => {
    const one = screen(name)
    expect(ballots.enter(one, { role: 'voter', code, key: key(name) })).toBeNull()
    return one
  }
  const seen = (one: Screen) => one.last as MainBallot

  it('[TIER-13] the host closes the vote, or somebody leaves', () => {
    const ballots = open()
    const { one: host } = main(ballots)
    ballots.propose(host, poll())
    const [ana, bob, cleo] = ['ana', 'bob', 'cleo'].map((name) => phone(ballots, name))
    // Without any vote, there is nothing to close.
    ballots.decide(host, 1)
    tell()
    expect(seen(host)).toMatchObject({ people: 3, voted: 0, choice: null, tie: false, votes: null })
    ballots.choose(ana!, 1, 2)
    ballots.choose(bob!, 1, 2)
    vi.advanceTimersByTime(10_000)
    expect(seen(host)).toMatchObject({ voted: 2, choice: null, votes: null, closing: false })
    ballots.decide(host, 1)
    tell()
    expect(seen(host)).toMatchObject({ choice: 2, votes: [0, 0, 2, 0, 0] })
    // Too late, and nothing more to close.
    ballots.choose(cleo!, 1, 0)
    ballots.decide(host, 1)
    tell()
    expect(seen(host)).toMatchObject({ voted: 2, choice: 2 })

    // The host picks: the votes are told all the same, and a phone cannot do it.
    ballots.propose(host, poll({ id: 9, mode: 'duel', cards: [yoda, { ...yoda, name: 'Grogu' }] }))
    ballots.choose(ana!, 9, 0)
    ballots.decide(ana!, 9, 1)
    ballots.decide(host, 9, 2)
    ballots.decide(host, 1, 1)
    tell()
    expect(seen(host)).toMatchObject({ voted: 1, choice: null, votes: null })
    ballots.decide(host, 9, 1)
    ballots.choose(bob!, 9, 0)
    tell()
    expect(seen(host)).toMatchObject({ voted: 1, choice: 1, tie: false, closing: false, votes: [1, 0] })

    ballots.propose(host, poll({ id: 2 }))
    ballots.leave(cleo!)
    ballots.choose(ana!, 2, 4)
    vi.advanceTimersByTime(10_000)
    expect(seen(host)).toMatchObject({ people: 2, voted: 1, choice: null })
    // Who leaves is not waited for; a vote already given still counts.
    ballots.leave(bob!)
    tell()
    expect(seen(host)).toMatchObject({ people: 1, closing: true, choice: null })
    vi.advanceTimersByTime(3000)
    expect(seen(host)).toMatchObject({ choice: 4, votes: [0, 0, 0, 0, 1] })
    ballots.propose(host, poll({ id: 3 }))
    const dan = phone(ballots, 'dan')
    ballots.choose(ana!, 3, 1)
    ballots.leave(ana!)
    ballots.choose(dan, 3, 1)
    vi.advanceTimersByTime(3200)
    expect(seen(host)).toMatchObject({ people: 2, choice: 1, votes: [0, 2, 0, 0, 0] })
  })

  it('[TIER-11] a tie waits for the host or for a changed vote', () => {
    const ballots = open()
    const { one: host } = main(ballots)
    ballots.propose(host, poll())
    const [ana, bob] = ['ana', 'bob'].map((name) => phone(ballots, name))
    ballots.choose(ana!, 1, 0)
    ballots.choose(bob!, 1, 4)
    vi.advanceTimersByTime(3200)
    const tie = { tie: true, choice: null, closing: false, votes: [1, 0, 0, 0, 1] }
    expect(seen(host)).toMatchObject(tie)
    // Nothing runs, even once somebody else is there.
    phone(ballots, 'cleo')
    ballots.leave(phone(ballots, 'dan'))
    vi.advanceTimersByTime(10_000)
    expect(seen(host)).toMatchObject(tie)
    ballots.leave([...host.seat!.room.people].at(-1) as Screen)
    tell()
    expect(seen(host)).toMatchObject(tie)
    vi.advanceTimersByTime(10_000)
    expect(seen(host)).toMatchObject(tie)
    ballots.choose(bob!, 1, 0)
    tell()
    expect(seen(host)).toMatchObject({ tie: false, closing: true, choice: null, votes: null })
    vi.advanceTimersByTime(3000)
    expect(seen(host)).toMatchObject({ tie: false, choice: 0, votes: [2, 0, 0, 0, 0] })
  })

  it('[TIER-14] three seconds to change, for who arrives too, and one vote per browser', () => {
    const ballots = open()
    const { one: host } = main(ballots)
    ballots.propose(host, poll())
    const [ana, bob] = ['ana', 'bob'].map((name) => phone(ballots, name))
    ballots.choose(ana!, 1, 0)
    ballots.choose(bob!, 1, 0)
    vi.advanceTimersByTime(2000)
    expect(seen(host)).toMatchObject({ closing: true, choice: null, votes: null })
    expect((ana!.last as VoterBallot).closing).toBe(true)
    ballots.choose(bob!, 1, 3)
    // The same vote again is no change.
    vi.advanceTimersByTime(1500)
    ballots.choose(bob!, 1, 3)
    vi.advanceTimersByTime(1400)
    expect(seen(host)).toMatchObject({ closing: true, choice: null })
    vi.advanceTimersByTime(300)
    expect(seen(host)).toMatchObject({ tie: true, choice: null, votes: [1, 0, 0, 1, 0] })

    ballots.propose(host, poll({ id: 2 }))
    ballots.choose(ana!, 2, 0)
    ballots.choose(bob!, 2, 3)
    vi.advanceTimersByTime(2000)
    const cleo = phone(ballots, 'cleo')
    vi.advanceTimersByTime(10_000)
    expect(seen(host)).toMatchObject({ people: 3, voted: 2, closing: false, choice: null })

    ballots.leave(bob!)
    const back = phone(ballots, 'bob')
    expect(back.last).toMatchObject({ mine: 3 })
    const second = phone(ballots, 'bob')
    ballots.choose(second, 2, 1)
    ballots.choose(cleo, 2, 1)
    vi.advanceTimersByTime(3200)
    expect(seen(host)).toMatchObject({ people: 3, voted: 3, choice: 1, votes: [1, 2, 0, 0, 0] })
  })

  it('[TIER-16] the same proposal keeps its votes, another one does not', () => {
    const ballots = open()
    const { one: host } = main(ballots)
    ballots.propose(host, poll())
    const ana = phone(ballots, 'ana')
    phone(ballots, 'bob')
    ballots.choose(ana, 1, 0)
    vi.advanceTimersByTime(20_000)
    ballots.propose(host, poll({ question: 'Who else?', seconds: 120 }))
    tell()
    expect(ana.last).toMatchObject({ mine: 0, poll: { question: 'Who else?' } })
    // Counted from the same start.
    expect(seen(host).left).toBeCloseTo(99_850, -3)
    for (const other of [poll({ cards: [{ ...yoda, name: 'Grogu' }] }), poll({ id: 2 }), null]) {
      ballots.propose(host, other)
      tell()
      expect(ana.last).toMatchObject({ mine: null, voted: 0 })
      if (other) ballots.choose(ana, other.id, 0)
    }
    expect((ana.last as VoterBallot).poll).toBeNull()
  })

  it('[TIER-16] a vote that does not exist, or for the character before, is no vote', () => {
    const ballots = open()
    const { one: host } = main(ballots)
    const ana = phone(ballots, 'ana')
    ballots.choose(ana, 1, 0)
    ballots.propose(host, poll({ id: 2, mode: 'blind', free: [1, 2] }))
    for (const [id, choice] of [[1, 1], [2, 0], [2, 10], [2, -1]] as const) ballots.choose(ana, id, choice)
    ballots.propose(host, poll({ id: 3 }))
    for (const [id, choice] of [[2, 1], [3, 5]] as const) ballots.choose(ana, id, choice)
    ballots.choose(host, 3, 1)
    vi.advanceTimersByTime(10_000)
    expect(seen(host)).toMatchObject({ voted: 0, choice: null })
    expect(ana.last).toMatchObject({ mine: null })
  })

  it('[TIER-17] places: per address, per server, per vote', () => {
    const ballots = open({ ballots: 3, ballotsPerAddress: 2, voters: 2 })
    const { one: first } = main(ballots, 'AAAAA')
    expect(main(ballots, 'BBBBB').refused).toBeNull()
    expect(main(ballots, 'CCCCC').refused).toBe('full')
    expect(main(ballots, 'CCCCC', 'b').refused).toBeNull()
    expect(main(ballots, 'DDDDD', 'c').refused).toBe('full')

    const ana = phone(ballots, 'ana', 'AAAAA')
    phone(ballots, 'bob', 'AAAAA')
    expect(ballots.enter(screen(), { role: 'voter', code: 'AAAAA', key: key('cleo') })).toBe('full')
    // A second page of the same browser is no second voter.
    const bob = phone(ballots, 'bob', 'AAAAA')
    // Who has voted keeps its place, even gone.
    ballots.propose(first, poll())
    ballots.choose(bob, 1, 0)
    for (const one of [...bob.seat!.room.people] as Screen[]) if (one.seat!.voter === key('bob')) ballots.leave(one)
    expect(ballots.enter(screen(), { role: 'voter', code: 'AAAAA', key: key('cleo') })).toBe('full')
    phone(ballots, 'bob', 'AAAAA')
    // Without its main screen, it gives up its place, and its phones are told.
    ballots.leave(first)
    expect(main(ballots, 'DDDDD', 'c').refused).toBeNull()
    expect([ana.closed, ana.seat]).toEqual([true, null])
    expect(ballots.enter(screen(), { role: 'voter', code: 'AAAAA', key: key('ana') })).toBe('no-game')

    expect(ballots.size).toBe(3)
    const alone = open()
    alone.leave(main(alone).one)
    expect(alone.size).toBe(0)
  })
})

describe('over real sockets', () => {
  const cleanups: (() => unknown)[] = []
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
  })
  async function serve(port = 0) {
    const folder = mkdtempSync(join(tmpdir(), 'quiz-ballots-'))
    const config = {
      ...{ publicUrl: null, port: 0, host: '127.0.0.1', dataFolder: folder, packFolders: [], musicFolder: folder },
      ...{ videosFolder: '', picturesFolder: '', folders: {}, problems: [] },
      ...{ webFolder: join(folder, 'none'), rules: mergeRules({ tierList: { grace: 0.3 } }), keepDays: 30 },
      ...{ logLevel: 'off', proxies: 0 },
    } satisfies Config
    const app = await createApp(config, testLibrary(), new Store(join(folder, 'quiz.sqlite')))
    await app.http.listen({ port, host: '127.0.0.1' })
    let closed = false
    const close = async () => {
      if (!closed) await app.close()
      closed = true
    }
    cleanups.push(close)
    return { port: (app.http.server.address() as AddressInfo).port, close }
  }
  async function connect(port: number, ...messages: (ClientMessage | object)[]) {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`)
    cleanups.push(() => socket.terminate())
    const got: ServerMessage[] = []
    const state = { open: true }
    socket.on('message', (data) => got.push(JSON.parse(String(data)) as ServerMessage))
    socket.on('close', () => (state.open = false))
    socket.on('error', () => {})
    await new Promise((resolve) => socket.once('open', resolve))
    const send = (message: ClientMessage | object) => socket.send(JSON.stringify(message))
    messages.forEach(send)
    const ballot = () => got.flatMap((one) => (one.type === 'ballot' ? [one.ballot] : [])).at(-1)
    return { got, state, send, ballot }
  }
  const main = (code = 'ABCDE', own = key('host')) => ({ type: 'hello', role: 'main', code, key: own })
  const voter = (name: string) => ({ type: 'hello', role: 'voter', code: 'ABCDE', key: key(name) })
  const until = (check: () => void) => vi.waitFor(check, { timeout: 8000, interval: 20 })

  it('[TIER-15] the main screen opens its vote again after a restart, nobody else does', async () => {
    const { port, close } = await serve()
    const host = await connect(port, main(), { type: 'poll', poll: poll() })
    const ana = await connect(port, voter('ana'))
    await until(() => expect(ana.ballot()).toMatchObject({ role: 'voter', poll: { cards: [yoda] } }))
    const thief = await connect(port, main('ABCDE', key('thief')), { type: 'poll', poll: null })
    await until(() => expect(thief.got).toContainEqual({ type: 'error', code: 'not-admin' }))
    expect(ana.ballot()).toMatchObject({ poll: { id: 1 } })

    await close()
    await until(() => expect(host.state.open).toBe(false))
    await serve(port)
    const early = await connect(port, voter('ana'))
    await until(() => expect(early.got).toContainEqual({ type: 'error', code: 'no-game' }))
    const again = await connect(port, main(), { type: 'poll', poll: poll() })
    await until(() => expect(again.ballot()).toMatchObject({ poll: 1 }))
    const back = await connect(port, voter('ana'), { type: 'choose', poll: 1, choice: 3 })
    await until(() => expect(again.ballot()).toMatchObject({ choice: 3, votes: [0, 0, 0, 1, 0] }))
    expect(back.ballot()).toMatchObject({ mine: 3 })
  })

  it('[TIER-16] a phone only votes, and what the main screen sends is checked', async () => {
    const { port } = await serve()
    const blind = poll({ mode: 'blind', free: [0, 1, 9] })
    const host = await connect(port, main(), { type: 'poll', poll: blind })
    await until(() => expect(host.ballot()).toMatchObject({ poll: 1 }))
    const ana = await connect(port, voter('ana'))
    const bob = await connect(port, voter('bob'))
    for (const message of [
      { type: 'choose', poll: 1, choice: 0 },
      // None of these counts: another proposal, the end of the vote, a taken place, the character before.
      { type: 'poll', poll: poll({ id: 7 }) },
      { type: 'poll', poll: null },
      { type: 'decide', poll: 1 },
      { type: 'choose', poll: 1, choice: 5 },
      { type: 'choose', poll: 0, choice: 1 },
      main(),
      { type: 'choose', poll: 1, choice: 9 },
    ]) ana.send(message)
    await until(() => expect(ana.ballot()).toMatchObject({ mine: 9, voted: 1, people: 2, poll: { id: 1 } }))
    expect(host.ballot()).toMatchObject({ voted: 1, choice: null, votes: null })
    // The main screen does not vote.
    host.send({ type: 'choose', poll: 1, choice: 1 })
    bob.send({ type: 'choose', poll: 1, choice: 9 })
    await until(() => expect(host.ballot()).toMatchObject({ choice: 9, votes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 2] }))
    for (const { ballot } of [...ana.got, ...bob.got].flatMap((one) => (one.type === 'ballot' ? [one] : []))) {
      expect(Object.keys(ballot).sort()).toEqual(['closing', 'left', 'mine', 'people', 'poll', 'role', 'voted'])
    }

    const pictured = { ...yoda, image: 'en/9/9b/Yoda.png' }
    for (const wrong of [
      { type: 'poll', poll: poll({ cards: [pictured] }) },
      { type: 'poll', poll: poll({ question: 'x'.repeat(91) }) },
      { type: 'poll', poll: poll({ cards: [] }) },
      { type: 'poll', poll: poll({ question: 'x'.repeat(5000) }) },
      main('ABCD'),
      { ...main('BCDEF'), key: 'short' },
    ]) {
      const one = await connect(port, main('ZZZZZ'), wrong)
      await until(() => expect(one.state.open, JSON.stringify(wrong).slice(0, 80)).toBe(false))
    }
  })
})
