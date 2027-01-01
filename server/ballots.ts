import { createHash, timingSafeEqual } from 'node:crypto'
import { canChoose, choicesOf, sameVote, type Ballot, type Poll } from '../shared/ballot.ts'
import type { ErrorCode } from '../shared/messages.ts'
import type { Rules } from '../shared/rules.ts'

/** Where a connection sits: at the main screen, or at the place of a voter, whose vote goes by their key. */
export interface Seat {
  room: Room
  voter: string | null
}
interface Sitting {
  address: string
  seat: Seat | null
}

interface Room {
  code: string
  key: string
  /** That of the main screen which opened it, in memory only. */
  address: string
  people: Set<Sitting>
  poll: Poll | null
  since: number
  votes: Map<string, number>
  /** Everybody has voted: runs until the votes decide. */
  closing: ReturnType<typeof setTimeout> | null
  tie: boolean
  choice: number | null
  telling: ReturnType<typeof setTimeout> | null
}

const same = (a: string, b: string) => {
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(digest(a), digest(b))
}
/** Votes given together are told together: with many phones, each one is told of all the others. */
const tellEvery = 100

/**
 * The votes of the phones on tier lists, in memory only: the main screen holds the ranking, and opens the
 * same vote again after a restart of the server.
 */
export class Ballots<Client extends Sitting> {
  private readonly rooms = new Map<string, Room>()
  private readonly rules: Rules
  private readonly send: (to: Client, ballot: Ballot) => void

  private readonly evict: (client: Client) => void

  /** `evict`: of a vote that gives up its place. */
  constructor(rules: Rules, send: (to: Client, ballot: Ballot) => void, evict: (client: Client) => void) {
    this.rules = rules
    this.send = send
    this.evict = evict
  }

  get size() {
    return this.rooms.size
  }

  enter(client: Client, { role, code, key }: { role: 'main' | 'voter'; code: string; key: string }): ErrorCode | null {
    const known = this.rooms.get(code)
    if (role === 'voter') {
      if (!known) return 'no-game'
      // With those who voted and left: coming back under other names fills nothing more.
      const voters = new Set([...this.voters(known), ...known.votes.keys()])
      if (!voters.has(key) && voters.size >= this.rules.limits.voters) return 'full'
      this.sit(client, known, key)
      return null
    }
    if (known && !same(key, known.key)) return 'not-admin'
    if (!known && !this.makeRoom(client.address)) return 'full'
    const room = known ?? {
      ...{ code, key, address: client.address, people: new Set<Sitting>(), poll: null, since: 0 },
      ...{ votes: new Map<string, number>(), closing: null, tie: false, choice: null, telling: null },
    }
    this.rooms.set(code, room)
    this.sit(client, room, null)
    return null
  }

  private sit(client: Client, room: Room, voter: string | null) {
    client.seat = { room, voter }
    room.people.add(client)
    this.send(client, this.view(room, voter))
    this.settle(room)
  }

  leave(client: Client) {
    const { seat } = client
    if (!seat) return
    client.seat = null
    seat.room.people.delete(client)
    if (seat.room.people.size === 0) this.close(seat.room)
    else this.settle(seat.room)
  }

  /** Those whose main screen has left give up their place. */
  private makeRoom(address: string): boolean {
    const { ballots, ballotsPerAddress } = this.rules.limits
    const all = [...this.rooms.values()]
    const free = (among: Room[], places: number) => {
      if (among.length < places) return true
      const left = among.find(({ people }) => ![...people].some(({ seat }) => seat?.voter === null))
      if (!left) return false
      const people = [...left.people] as Client[]
      this.close(left)
      people.forEach(this.evict)
      return true
    }
    return free(all.filter((room) => room.address === address), ballotsPerAddress) &&
      free([...this.rooms.values()], ballots)
  }

  private close(room: Room) {
    clearTimeout(room.closing ?? undefined)
    clearTimeout(room.telling ?? undefined)
    for (const client of room.people) client.seat = null
    this.rooms.delete(room.code)
  }

  dispose() {
    for (const room of this.rooms.values()) this.close(room)
  }

  // --- The vote --------------------------------------------------------------------------

  /** From the main screen only: a phone that says so is not listened to. */
  propose({ seat }: Client, poll: Poll | null) {
    if (!seat || seat.voter !== null) return
    const { room } = seat
    // The same one again: the question or the countdown has changed, or its main screen is back.
    if (!poll || !room.poll || !sameVote(poll, room.poll)) {
      clearTimeout(room.closing ?? undefined)
      Object.assign(room, { votes: new Map(), closing: null, tie: false, choice: null, since: Date.now() })
    }
    room.poll = poll
    this.settle(room)
  }

  choose({ seat }: Client, poll: number, choice: number) {
    if (!seat || seat.voter === null) return
    const { room, voter } = seat
    if (room.poll?.id !== poll || room.choice !== null || !canChoose(room.poll, choice)) return
    if (room.votes.get(voter) === choice) return
    room.votes.set(voter, choice)
    // Time for the others to answer that change.
    clearTimeout(room.closing ?? undefined)
    room.closing = null
    room.tie = false
    this.settle(room)
  }

  /** The main screen does not wait for the others; with a `choice` of the host, the votes are only told. */
  decide({ seat }: Client, poll: number, choice?: number) {
    if (!seat || seat.voter !== null) return
    const { room } = seat
    if (room.poll?.id !== poll || room.choice !== null) return
    if (choice === undefined) return this.count(room)
    if (!canChoose(room.poll, choice)) return
    Object.assign(room, { choice, tie: false })
    this.settle(room)
  }

  private count(room: Room) {
    clearTimeout(room.closing ?? undefined)
    room.closing = null
    const votes = this.votes(room)
    const most = Math.max(...votes)
    if (most === 0) return
    room.tie = votes.indexOf(most) !== votes.lastIndexOf(most)
    room.choice = room.tie ? null : votes.indexOf(most)
    this.tell(room)
  }

  private votes({ poll, votes }: Room): number[] {
    const counts = Array<number>(poll ? choicesOf(poll.mode) : 1).fill(0)
    for (const choice of votes.values()) counts[choice]!++
    return counts
  }

  private voters = ({ people }: Room) =>
    new Set([...people].flatMap(({ seat }) => seat?.voter ?? []))

  /** Starts the last seconds once every connected voter has voted, and stops them for who arrives. */
  private settle(room: Room) {
    const voters = this.voters(room)
    const all = voters.size > 0 && [...voters].every((voter) => room.votes.has(voter))
    if (!all || room.choice !== null) {
      clearTimeout(room.closing ?? undefined)
      room.closing = null
    } else if (!room.closing && !room.tie) {
      room.closing = setTimeout(() => this.count(room), this.rules.tierList.grace * 1000)
    }
    this.tell(room)
  }

  // --- What each screen knows --------------------------------------------------------------

  private tell(room: Room) {
    room.telling ??= setTimeout(() => {
      room.telling = null
      for (const client of room.people) this.send(client as Client, this.view(room, client.seat?.voter ?? null))
    }, tellEvery)
  }

  private view(room: Room, voter: string | null): Ballot {
    const { poll, votes, closing, tie, choice } = room
    const common = {
      people: new Set([...this.voters(room), ...votes.keys()]).size,
      voted: votes.size,
      left: poll?.seconds ? Math.max(0, room.since + poll.seconds * 1000 - Date.now()) : null,
      closing: closing !== null,
    }
    if (voter !== null) return { role: 'voter', ...common, poll, mine: votes.get(voter) ?? null }
    const known = tie || choice !== null
    return { role: 'main', ...common, poll: poll?.id ?? null, choice, tie, votes: known ? this.votes(room) : null }
  }
}
