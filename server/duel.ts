import type { PlayerRecap } from '../shared/messages.ts'
import type { Verdict } from '../shared/types.ts'

/** Two sides, by their identifiers. */
export interface Duel {
  /** The last one of the ranking, which has asked for it. */
  challenger: string
  opponent: string
}

/** What a duel adds to the interlude that it is, while it is played. */
export interface DuelPlayed extends Duel {
  kind: 'duel'
  /** Always just after a ranking: before that round. */
  round: number
  after: 0
  /** The themes among which the opponent chooses. */
  options: string[]
  theme: string | null
}

/** Once revealed. `winner`: null when neither was right. */
export interface DuelResult extends Duel {
  winner: string | null
}

/** The most sides that a phone is offered to challenge. */
export const maxRivals = 12

export interface First {
  player: string
  seconds: number
}

/** The first right answer of a side, by the time measured: its wrong ones cost nothing. */
export function firstRight(
  outcomes: Record<string, { side: string; verdict: Verdict; seconds: number }>,
  side: string,
): First | null {
  let first: First | null = null
  for (const [player, { side: own, verdict, seconds }] of Object.entries(outcomes)) {
    if (own !== side || verdict !== 'right') continue
    if (!first || seconds < first.seconds) first = { player, seconds }
  }
  return first
}

/** When equal, the one who has asked for the duel. */
export function winnerOf({ challenger, opponent }: Duel, first: (side: string) => First | null) {
  const [mine, theirs] = [first(challenger), first(opponent)]
  if (mine && (!theirs || mine.seconds <= theirs.seconds)) return challenger
  return theirs ? opponent : null
}

/** The duels of a side in the whole game. */
export function duelsOf(all: DuelResult[], side: string): PlayerRecap['duels'] {
  const own = all.filter((duel) => duel.challenger === side || duel.opponent === side)
  if (own.length === 0) return null
  const won = own.filter(({ winner }) => winner === side).length
  const nobody = own.filter(({ winner }) => winner === null).length
  return { won, nobody, lost: own.length - won - nobody }
}
