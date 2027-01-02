import type { PlayerRecap } from '../shared/messages.ts'

/** Two sides, by their identifiers. */
export interface Duel {
  /** The last one of the ranking, which has asked for it. */
  challenger: string
  opponent: string
}

/** What a duel adds to the interlude that it is, while it is played. */
export interface DuelPlayed extends Duel {
  kind: 'duel'
  /** Just after a ranking: before that round. */
  round: number
  /** The themes among which the challenger chooses. */
  options: string[]
  theme: string | null
}

/** Once revealed. `winner`: null when neither was right. */
export interface DuelResult extends Duel {
  winner: string | null
  /** The other sides that were right: their next gain is doubled. Absent from the older saved games. */
  doubled?: string[]
}

/** The next gain of a side is doubled. `back`: the *double* that it had used for it has been given back. */
export interface Doubled {
  side: string
  back?: true
}

/** The most sides that a phone is offered to challenge. */
export const maxRivals = 12

/** `time`: that of the right answer of a side, or null. When equal, the one who has asked for the duel. */
export function winnerOf({ challenger, opponent }: Duel, time: (side: string) => number | null) {
  const [mine, theirs] = [time(challenger), time(opponent)]
  if (mine !== null && (theirs === null || mine <= theirs)) return challenger
  return theirs === null ? null : opponent
}

/** The duels of a side in the whole game. */
export function duelsOf(all: DuelResult[], side: string): PlayerRecap['duels'] {
  const own = all.filter((duel) => duel.challenger === side || duel.opponent === side)
  if (own.length === 0) return null
  const won = own.filter(({ winner }) => winner === side).length
  const nobody = own.filter(({ winner }) => winner === null).length
  return { won, nobody, lost: own.length - won - nobody }
}
