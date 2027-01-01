import { chainLength, chainTimes } from './chain.ts'
import { countGames, gamesFor } from './interludes.ts'
import { breaksOf, readingOf, type Rules } from './rules.ts'
import { hasRankings } from './star.ts'
import {
  difficulties,
  engineOf,
  fixedSize,
  kinds,
  mostOf,
  questionless,
  type Kind,
  type Settings,
} from './types.ts'

/** Number of questions of a round. The rising ladder has its own, by nature; so has a chain of memory. */
export const sizeOf = (rules: Rules, { questions }: Pick<Settings, 'questions'>, kind: Kind) =>
  (fixedSize(kind) ? undefined : questions?.[kind]) ?? rules.kinds[kind].questions

/** The numbers of questions of a short, normal or long game. */
export function sizesFor(
  rules: Rules,
  length: keyof Rules['lengths'],
): Partial<Record<Kind, number>> {
  const size = (kind: Kind) => Math.round(rules.kinds[kind].questions * rules.lengths[length])
  return Object.fromEntries(
    kinds
      .filter((kind) => !fixedSize(kind))
      .map((kind) => [kind, Math.max(1, Math.min(mostOf(kind), size(kind)))]),
  )
}

/** The levels of the questions that a game may draw, the rising ladder aside. */
export function levelsOf(
  rules: Rules,
  { difficulty, adaptive }: Pick<Settings, 'difficulty' | 'adaptive'>,
): readonly number[] {
  if (!adaptive) return difficulties[difficulty]
  const [least, most] = rules.adaptive.bounds[difficulty] as [number, number]
  return [1, 2, 3, 4, 5].filter((level) => level >= least && level <= most)
}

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
 * comes once if there are enough rounds, else they are drawn; then those that cover many themes come
 * more often.
 * Those that need no question do not make up for a game without any: no plan then.
 */
function planOthers(
  rounds: number,
  available: { kind: Kind; themes: number }[],
  random: () => number,
): Kind[] {
  const possible = available.filter(({ themes }) => themes > 0)
  // Else the kinds with few themes, such as the blind test, would never come.
  const crowded = possible.length > rounds
  const pool = possible
    .map(({ kind, themes }) => ({
      ...{ kind, themes: crowded ? 1 : themes, used: 0 },
      // The first ones are taken: those that need no question are a little less often among them.
      draw: crowded && questionless(kind) ? random() ** 0.75 : random(),
    }))
    .sort((a, b) => a.draw - b.draw)
  const plan: Kind[] = []
  const asks = ({ kind }: { kind: Kind }) => !questionless(kind)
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
    // More than half of the kinds left after this one would have the same engine, and two of them would
    // have to follow each other: one comes now.
    const unused = pool.filter(({ used }) => used === 0)
    const pressing = fresh.filter(({ kind }) => {
      const alike = unused.filter((entry) => engineOf[entry.kind] === engineOf[kind])
      return alike.length > Math.ceil((unused.length - 1) / 2)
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
export function estimateSeconds(
  rules: Rules,
  plan: Kind[],
  settings: Pick<Settings, 'questions' | 'games' | 'star' | 'breaks'> &
    Partial<Pick<Settings, 'kinds' | 'difficulty'>> = {},
): number {
  const { intro, vote } = rules.phases
  const { reveal, ranking } = breaksOf(rules, settings)
  const { difficulty = 'normal' } = settings
  const games = gamesFor(rules, { kinds: plan, ...settings })
  // Which ones come is only drawn at the start.
  const usual = games.reduce((sum, game) => sum + rules.minigames.limits[game], 0) / games.length
  const once = intro + rules.phases.reading + rules.earlyEndShare * usual + ranking
  const minis = games.length > 0 ? countGames(plan.length, games.length) * once : 0
  const star = settings.star && hasRankings(rules, plan.length) ? (plan.length - 1) * rules.star.time + rules.star.shown : 0
  return plan.reduce((total, kind) => {
    const { reading, limit } =
      kind === 'chain'
        ? chainTimes(rules, chainLength(rules, difficulty))
        : { reading: readingOf(rules, kind), limit: rules.kinds[kind].limit }
    const questions = sizeOf(rules, settings, kind)
    const open = rules.earlyEndShare * (limit + (kind === 'letters' ? vote : 0))
    const sequel = kind === 'witness' ? rules.kinds.witness.sequel : 0
    return total + intro + ranking + questions * (reading + open + sequel + reveal)
  }, minis + star)
}
