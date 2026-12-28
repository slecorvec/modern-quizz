import type { Rules } from './rules.ts'
import { engineOf, type Kind } from './types.ts'

/**
 * Order of the kinds of rounds. A kind never comes twice in a row unless it is alone. Each kind
 * comes once if there are enough rounds; then those that cover many themes come more often.
 */
export function planKinds(
  rounds: number,
  available: { kind: Kind; themes: number }[],
  random: () => number = Math.random,
): Kind[] {
  const pool = available
    .filter(({ themes }) => themes > 0)
    .map((entry) => ({ ...entry, used: 0, draw: random() }))
    .sort((a, b) => a.draw - b.draw)
  const plan: Kind[] = []
  while (plan.length < rounds && pool.length > 0) {
    const last = plan.at(-1)
    let allowed = pool.filter(({ kind }) => kind !== last)
    if (pool.length >= 4 && last) {
      const other = allowed.filter(({ kind }) => engineOf[kind] !== engineOf[last])
      if (other.length > 0) allowed = other
    }
    if (allowed.length === 0) allowed = pool
    const fresh = allowed.filter(({ used }) => used === 0)
    if (fresh.length > 0) allowed = fresh
    const next = allowed.reduce((best, entry) =>
      entry.themes / (entry.used + 1) > best.themes / (best.used + 1) ? entry : best,
    )
    next.used++
    plan.push(next.kind)
  }
  return plan
}

/** Expected length of a game: questions usually end before their limit. */
export function estimateSeconds(rules: Rules, plan: Kind[]): number {
  const { intro, reading, reveal, ranking } = rules.phases
  return plan.reduce((total, kind) => {
    const { questions, limit } = rules.kinds[kind]
    return total + intro + ranking + questions * (reading + rules.earlyEndShare * limit + reveal)
  }, 0)
}
