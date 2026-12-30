import type { Rules } from './rules.ts'
import type { Difficulty, Step } from './types.ts'
import { judgeTyped } from './typed.ts'

/**
 * Chain of memory: docs/round-types.md. The questions come one after the other, then the answers are
 * typed in the same order.
 */

/** How many questions: those of the difficulty or, when it follows the players, of the level. */
export function chainLength(rules: Rules, difficulty: Difficulty, level?: number): number {
  const { steps } = rules.kinds.chain
  if (level === undefined) return steps[difficulty]
  const { start } = rules.adaptive
  const reached = (['hard', 'normal'] as const).find((one) => level >= start[one])
  return steps[reached ?? 'easy']
}

/** Seconds during which nobody can answer, then seconds to answer. */
export const chainTimes = ({ kinds: { chain } }: Rules, count: number) => ({
  reading: chain.each * count,
  limit: chain.limit * count,
})

/** Which question of the chain is on the screens. `left`: seconds before the answers open. */
export const stepAt = (count: number, each: number, left: number): number =>
  Math.min(count - 1, Math.max(0, count - Math.ceil(left / each)))

export const judgeSteps = (steps: Step[], texts: string[]) =>
  steps.map(({ answer, accept = [] }, i) => judgeTyped(texts[i] ?? '', [answer, ...accept]))

/** What was typed and refused, with its place: null when nothing was. */
export function refusedSteps(steps: Step[], texts: string[]): string | null {
  const verdicts = judgeSteps(steps, texts)
  const refused = texts.flatMap((text, i) =>
    text.trim() && verdicts[i] === 'wrong' ? [`${i + 1}. ${text.trim()}`] : [],
  )
  return refused.length > 0 ? refused.join(', ') : null
}
