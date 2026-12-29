import type { Rules } from './rules.ts'
import { engineOf, type Kind } from './types.ts'

/**
 * The rising ladder comes once, anywhere, when it is possible; the others share the other rounds.
 */
export function planKinds(
  rounds: number,
  available: { kind: Kind; themes: number }[],
  random: () => number = Math.random,
): Kind[] {
  const ladder = available.some(({ kind, themes }) => kind === 'ladder' && themes > 0)
  const others = available.filter(({ kind }) => kind !== 'ladder')
  const plan = planOthers(ladder ? rounds - 1 : rounds, others, random)
  if (ladder) plan.splice(Math.floor(random() * (plan.length + 1)), 0, 'ladder')
  return plan
}

/**
 * Order of the kinds of rounds. A kind never comes twice in a row unless it is alone. Each kind
 * comes once if there are enough rounds; then those that cover many themes come more often.
 * Sudoku, which needs no question, does not make up for a game without any: no plan then.
 */
function planOthers(
  rounds: number,
  available: { kind: Kind; themes: number }[],
  random: () => number,
): Kind[] {
  const pool = available
    .filter(({ themes }) => themes > 0)
    .map((entry) => ({ ...entry, used: 0, draw: random() }))
    .sort((a, b) => a.draw - b.draw)
  const plan: Kind[] = []
  const asks = ({ kind }: { kind: Kind }) => kind !== 'sudoku'
  if (available.some(asks) && !pool.some(asks)) return plan
  while (plan.length < rounds && pool.length > 0) {
    const last = plan.at(-1)
    let allowed = pool.filter(({ kind }) => kind !== last)
    if (pool.length >= 4 && last) {
      const other = allowed.filter(({ kind }) => engineOf[kind] !== engineOf[last])
      if (other.length > 0) allowed = other
    }
    if (allowed.length === 0) allowed = pool
    const fresh = allowed.filter(({ used }) => used === 0)
    // Two kinds left with the same engine would have to follow each other: one of them comes now.
    const pressing = fresh.filter(({ kind }) => {
      const others = pool.filter((entry) => entry.used === 0 && entry.kind !== kind)
      return others.length <= 2 && others.some((entry) => engineOf[entry.kind] === engineOf[kind])
    })
    if (pool.length >= 4 && pressing.length > 0) allowed = pressing
    else if (fresh.length > 0) allowed = fresh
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
