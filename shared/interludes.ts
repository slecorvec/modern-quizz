import { miniGames, type MiniGame } from './minigames.ts'
import type { Rules } from './rules.ts'
import type { Interlude, Settings } from './types.ts'

/** What comes before a round, one at most. A duel is not planned: it is asked for during the game. */
export interface Planned {
  kind: Exclude<Interlude, 'duel'>
  game: MiniGame
  keys: string[]
  /** The round that it comes before, from 0: never the first one. */
  round: number
}

/** The mini-games that a game can draw: each one comes once at most. */
export function gamesFor(rules: Rules, { games, kinds }: Pick<Settings, 'games' | 'kinds'>): MiniGame[] {
  if (!games) return []
  // In older settings, the sudoku is a kind of round.
  return miniGames.filter(
    (game) => rules.minigames.limits[game] > 0 && !(game === 'sudoku' && kinds.includes('sudoku')),
  )
}

/** How many mini-games come in a game of so many rounds: one between two of them, until no type is left. */
export const countGames = (rounds: number, games: number) => Math.max(0, Math.min(rounds - 1, games))
