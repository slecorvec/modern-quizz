import defaults from './rules.json' with { type: 'json' }
import { isSound, type Clue, type Difficulty, type Interlude, type Kind, type Settings } from './types.ts'

/** What a pack gives for each chain of memory. */
export const longestChain = 7

export type Rules = typeof defaults
export const defaultRules: Rules = defaults

/**
 * Seconds between the start of a question and that of the answers. What happens next: the usual length of
 * an excerpt, for the estimate only, since each question has its own.
 */
export const readingOf = (rules: Rules, kind: Kind | Interlude): number =>
  kind === 'witness' ? rules.kinds.witness.excerpt : rules.phases.reading

/** What happens next: the continuation starts again that many seconds before the cut. */
export const rewind = 2

/** What the setup offers for the two breaks, in seconds. */
export const breakSteps = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300]

/** Seconds to look at an answer before the next question, and at a ranking before the next game. */
export const breaksOf = (rules: Rules, { breaks }: Pick<Settings, 'breaks'>) => ({
  reveal: breaks?.reveal ?? rules.phases.reveal,
  ranking: breaks?.ranking ?? rules.phases.ranking,
})

/**
 * Seconds for the programme of the game, before its first round: a break between two games, or less when the
 * rules file says so; zero: no such page.
 */
export const planTime = (rules: Rules, settings: Pick<Settings, 'breaks'>) =>
  Math.min(rules.phases.plan, breaksOf(rules, settings).ranking)

/** Merges the host's partial rules file over the defaults, and refuses anything unexpected. */
export function mergeRules(custom: unknown, base: Rules = defaultRules): Rules {
  const rules = merge(base, withoutRetired(custom), 'rules') as Rules
  for (const kind of ['hints', 'picture'] as const) {
    const own = (custom as { kinds?: Record<string, { at?: unknown }> }).kinds?.[kind]
    if (!own || own.at !== undefined) continue
    // Another limit alone, as in the files older than `at`: the hints keep their rhythm.
    const falling = rules.kinds[kind]
    const stretch = falling.limit / base.kinds[kind].limit
    Object.assign(rules.kinds, {
      [kind]: { ...falling, at: falling.at.map((at) => at * stretch) },
    })
  }
  for (const [kind, { questions, limit }] of Object.entries(rules.kinds)) {
    if (!Number.isInteger(questions) || questions < 1) {
      throw new Error(`rules.kinds.${kind}.questions: a whole number, one or more, is expected`)
    }
    if (limit < 1) throw new Error(`rules.kinds.${kind}.limit: one second or more is expected`)
  }
  for (const [game, limit] of Object.entries(rules.minigames.limits)) {
    if (limit > 0 && limit < 1) {
      throw new Error(`rules.minigames.limits.${game}: zero, or one second or more, is expected`)
    }
  }
  for (const kind of ['hints', 'picture'] as const) {
    const { at, limit } = rules.kinds[kind]
    if (at[0] !== 0 || at.some((time, i) => time >= (at[i + 1] ?? limit))) {
      throw new Error(`rules.kinds.${kind}.at: from 0, each one later, the last one before the limit`)
    }
  }
  for (const kind of ['film', 'year'] as const) {
    if (rules.kinds[kind].start > 1) {
      throw new Error(`rules.kinds.${kind}.start: a share of the video, one at most, is expected`)
    }
  }
  const { questions, points } = rules.kinds.ladder
  if (questions > points.length) {
    throw new Error(`rules.kinds.ladder.questions: ${points.length} at most, one per value`)
  }
  for (const [difficulty, steps] of Object.entries(rules.kinds.chain.steps)) {
    if (!Number.isInteger(steps) || steps < 1 || steps > longestChain) {
      throw new Error(`rules.kinds.chain.steps.${difficulty}: from 1 to ${longestChain} is expected`)
    }
  }
  if (!Number.isInteger(rules.teams.size) || rules.teams.size < 2) {
    throw new Error('rules.teams.size: a whole number, two or more, is expected')
  }
  if (!Number.isInteger(rules.tokens.count)) throw new Error('rules.tokens.count: a whole number is expected')
  if (rules.tokens.gain < 1) throw new Error('rules.tokens.gain: one or more is expected')
  const { tiles, columns, share } = rules.star
  if (!Number.isInteger(tiles) || tiles < 1) throw new Error('rules.star.tiles: a whole number, one or more, is expected')
  if (!Number.isInteger(tiles / columns)) throw new Error('rules.star.columns: whole rows of tiles are expected')
  if (share > 1) throw new Error('rules.star.share: one at most is expected')
  if (rules.guests.share > 0.5) throw new Error('rules.guests.share: a half at most is expected')
  for (const [difficulty, start] of Object.entries(rules.adaptive.start)) {
    const [least, most] = rules.adaptive.bounds[difficulty as Difficulty] as [number, number]
    if (start < least || start > most) {
      throw new Error(`rules.adaptive.start.${difficulty}: from ${least} to ${most} is expected`)
    }
  }
  if (rules.actions.stolen > 1) throw new Error('rules.actions.stolen: one at most is expected')
  return rules
}

/** What is gone from the rules: a file that still has it must not stop the server. */
const retired: [group: string, key: string][] = [
  ['actions', 'price'],
  ['actions', 'last'],
  ['actions', 'step'],
  ['actions', 'growth'],
  ['phases', 'themeChoice'],
]
function withoutRetired(custom: unknown): unknown {
  return retired.reduce((rules, [group, key]) => {
    const values = ((rules ?? {}) as Record<string, unknown>)[group]
    if (typeof values !== 'object' || values === null || !(key in values)) return rules
    const { [key]: _, ...others } = values as Record<string, unknown>
    return { ...(rules as object), [group]: others }
  }, custom)
}

function merge(base: unknown, custom: unknown, path: string): unknown {
  if (custom === undefined) return base
  if (typeof base === 'number') {
    if (typeof custom !== 'number' || !Number.isFinite(custom) || custom < 0) {
      throw new Error(`${path}: a number, zero or more, is expected`)
    }
    return custom
  }
  if (Array.isArray(base)) {
    if (!Array.isArray(custom) || custom.length !== base.length) {
      throw new Error(`${path}: a list of ${base.length} numbers is expected`)
    }
    return base.map((value, i) => merge(value, custom[i], `${path}[${i}]`))
  }
  if (typeof custom !== 'object' || custom === null || Array.isArray(custom)) {
    throw new Error(`${path}: an object is expected`)
  }
  const known = base as Record<string, unknown>
  const given = custom as Record<string, unknown>
  for (const key of Object.keys(given)) {
    if (!Object.hasOwn(known, key)) throw new Error(`${path}.${key}: unknown setting`)
  }
  return Object.fromEntries(
    Object.keys(known).map((key) => [key, merge(known[key], given[key], `${path}.${key}`)]),
  )
}

/**
 * Seconds during which there is something to watch on the main screen, the answers being already open: an
 * excerpt, a picture, or one that is hidden until it is nearly clear.
 */
export function watchTime(rules: Rules, { kind, shows, limit }: { kind: Kind | Interlude; shows?: Clue; limit: number }) {
  if (kind === 'film' || kind === 'year') return rules.kinds[kind].excerpt
  if (kind === 'picture' || shows === 'logo') return (limit * 2) / 3
  return shows && !isSound(shows) ? Math.min(rules.kinds.videogame.look, limit) : 0
}
