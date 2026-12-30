import type { Rules } from './rules.ts'

/** Mystery star: how many tiles are gone once that ranking has begun, out of all those of the game. */
export function tilesGone({ star }: Rules, ranking: number, rankings: number): number {
  const last = Math.round(star.tiles * star.share)
  return ranking > 0 ? Math.min(last, Math.ceil((last * ranking) / rankings)) : 0
}

/** There is no ranking after the last round. */
export const hasRankings = ({ star }: Rules, rounds: number) => rounds >= Math.max(2, star.rounds)
