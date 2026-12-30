import { miniGames, type MiniGame } from './minigames.ts'
import type { Rules } from './rules.ts'
import type { Interlude, Kind, Settings } from './types.ts'

/** What interrupts the rounds, and where. A duel is not planned: it is asked for during the game. */
export interface Planned {
  kind: Exclude<Interlude, 'duel'>
  game: MiniGame
  keys: string[]
  /** The round that it is in, or that it comes before, from 0. */
  round: number
  /** After how many questions of that round; 0: before the round. */
  after: number
}
export type Place = Pick<Planned, 'round' | 'after'>

/** The mini-games that a game can draw: each one comes once at most. */
export function gamesFor(rules: Rules, { games, kinds }: Pick<Settings, 'games' | 'kinds'>): MiniGame[] {
  if (!games) return []
  // In older settings, the sudoku is a kind of round.
  return miniGames.filter(
    (game) => rules.minigames.limits[game] > 0 && !(game === 'sudoku' && kinds.includes('sudoku')),
  )
}

/** Where a mini-game can be, for each round that can have one. */
function possible(plan: { kind: Kind; size: number }[]) {
  return plan.flatMap(({ kind, size }, round) => {
    // Never before the first question of the game, nor among those of a rising ladder.
    const before = round > 0
    const inside = kind !== 'ladder' && size > 1
    return before || inside ? [{ round, size, before, inside }] : []
  })
}

/** How many mini-games such a game has. */
export const countPlaces = (plan: { kind: Kind; size: number }[], games: number) =>
  Math.min(possible(plan).length, games)

/** At most one per round, half of them before a round and half inside one, as far as possible. */
export function drawPlaces(
  plan: { kind: Kind; size: number }[],
  games: number,
  random: () => number = Math.random,
): Place[] {
  const rounds = possible(plan).slice(0, games)
  let balance = 0
  const decide = (before: boolean) => {
    balance += before ? 1 : -1
    return before
  }
  // Those that have no choice first, so that the others make up for them.
  const forced = rounds.filter(({ before, inside }) => !(before && inside))
  const chosen = new Map(forced.map(({ round, before }) => [round, decide(before)]))
  const free = rounds.filter(({ round }) => !chosen.has(round))
  for (const { round } of free
    .map((entry) => ({ ...entry, draw: random() }))
    .sort((a, b) => a.draw - b.draw)) {
    chosen.set(round, decide(balance === 0 ? random() < 0.5 : balance < 0))
  }
  return rounds.map(({ round, size }) => {
    if (chosen.get(round)) return { round, after: 0 }
    // In the second third of the round.
    const least = Math.ceil(size / 3)
    const most = Math.max(least, Math.floor((size * 2) / 3))
    return { round, after: least + Math.floor(random() * (most - least + 1)) }
  })
}
