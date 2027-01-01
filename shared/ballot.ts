import { tierNames, type TierListMode } from './tier-list.ts'

/**
 * Votes of the phones on a tier list. The main screen proposes what is voted on and applies the result; the
 * server only counts.
 */

/** Five letters: that of a game has four, so none is taken for the other. Neither I, L nor O, as there. */
export const roomLetters = 'ABCDEFGHJKMNPQRSTUVWXYZ'
export const roomCode = `^[${roomLetters}]{5}$`

/** What the phones show of a character: never its picture, which is at another site. */
export interface Ballotee {
  name: string
  work: string
  en?: { name?: string; work?: string }
}

export interface Poll {
  /** Given by the main screen: a new one for each new vote. */
  id: number
  mode: TierListMode
  question: string
  /** Of the countdown, which decides nothing; zero: none. */
  seconds: number
  /** One card, or the two that fight. */
  cards: Ballotee[]
  /** Blind: the places left, from 0. */
  free?: number[]
}

/** Whether a vote can be for that: a tier, a place from 0, or one of the two. */
export const canChoose = ({ mode, free }: Poll, choice: number) =>
  mode === 'blind' ? Boolean(free?.includes(choice)) : choice >= 0 && choice < choicesOf(mode)
export const choicesOf = (mode: TierListMode) => ({ tiers: tierNames.length, blind: 10, duel: 2 })[mode]

interface Common {
  /** Who is connected or has voted, and how many have. */
  people: number
  voted: number
  /** Milliseconds before the end of the countdown; null without one. */
  left: number | null
  /** Everybody has voted: a few seconds to change one's mind. */
  closing: boolean
}
export interface MainBallot extends Common {
  role: 'main'
  poll: number | null
  /** What is decided; null while it is not. */
  choice: number | null
  /** As many votes for two choices: nothing is decided. */
  tie: boolean
  /** Of each choice, once decided or at a tie. */
  votes: number[] | null
}
export interface VoterBallot extends Common {
  role: 'voter'
  poll: Poll | null
  /** The choice of this phone. */
  mine: number | null
}
export type Ballot = MainBallot | VoterBallot

/** Whether two proposals are about the same thing: the votes then stay. */
export const sameVote = (a: Poll, b: Poll) => {
  const subject = ({ id, mode, cards, free }: Poll) => JSON.stringify([id, mode, cards.map(({ name }) => name), free])
  return subject(a) === subject(b)
}
