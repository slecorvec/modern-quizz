import type { Rules } from '../shared/rules.ts'
import type { Difficulty, Verdict } from '../shared/types.ts'

/** Adaptive difficulty: a level, from 1 to 5 like that of the questions, which follows the players. */

export const firstLevel = ({ adaptive }: Rules, difficulty: Difficulty) => adaptive.start[difficulty]

/** The level after a question. `silent`: the connected players who have given no answer. */
export function nextLevel(
  { adaptive }: Rules,
  difficulty: Difficulty,
  level: number,
  limit: number,
  answers: { verdict: Verdict; seconds: number }[],
  silent: number,
): number {
  const total = answers.length + silent
  if (total === 0) return level
  const right = answers.filter(({ verdict }) => verdict === 'right' || verdict === 'close')
  const partial = answers.filter(({ verdict }) => verdict === 'partial').length
  const share = (right.length + adaptive.partial * partial) / total
  const average = right.reduce((sum, { seconds }) => sum + seconds, 0) / right.length
  const [least, most] = adaptive.bounds[difficulty] as [number, number]
  // Without any right answer, there is no average, and the comparison is false.
  if (share >= adaptive.raise && average <= adaptive.quick * limit) {
    return Math.min(most, level + adaptive.step)
  }
  return share <= adaptive.lower ? Math.max(least, level - adaptive.step) : level
}
