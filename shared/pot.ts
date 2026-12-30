import type { Rules } from './rules.ts'
import type { Kind, Settings } from './types.ts'

/** The rounds that can share their points: in the others, answers score a part, or have a scale of their own. */
export const potKinds: Kind[] = ['risk', 'truefalse', 'hints']
/** Between two sides, a pot would only double the points. */
export const leastSides = 3

/** What each side that is right wins, out of so many. `boost`: with a bonus token. */
export const potShare = ({ pot }: Rules, right: number, boost = 1): number =>
  Math.round(Math.min(pot.most, pot.points / right) * boost)

/** The round of the game that is a pot, from that one on; undefined when none can be. */
export function drawPot(
  { pot, lastDouble }: Pick<Settings, 'pot' | 'lastDouble'>,
  plan: Kind[],
  from = 0,
  random: () => number = Math.random,
): number | undefined {
  if (!pot) return undefined
  const end = lastDouble && plan.length > 1 ? plan.length - 1 : plan.length
  const rounds = [...plan.keys()].filter((i) => i >= from && i < end && potKinds.includes(plan[i]!))
  return rounds[Math.floor(random() * rounds.length)]
}
