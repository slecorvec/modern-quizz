import type { Left } from '../shared/messages.ts'
import type { Rules } from '../shared/rules.ts'
import type { Answer, Lifeline, Question, Use } from '../shared/types.ts'

/** The climb of a side, on the rising ladder. */
export interface Climb {
  /** Right answers so far. */
  level: number
  /** Null while it climbs. */
  left: Left | null
  used: Lifeline[]
  /** The member who decides, or decided last. */
  candidate: string | null
  /** The place of the candidate in the team. */
  turn: number
}

/** A lifeline used at the running question. */
export type Used = Use & { side: string }

export const newClimb = (): Climb => ({ level: 0, left: null, used: [], candidate: null, turn: 0 })

/** Points held after that many right answers. */
export const held = ({ kinds: { ladder } }: Rules, level: number) => ladder.points[level - 1] ?? 0

/** What a mistake leaves: the points of the last safe level reached. */
export const safe = (rules: Rules, level: number) =>
  held(rules, Math.max(0, ...rules.kinds.ladder.safe.filter((step) => step <= level)))

/** The question nearest to a level, of a theme seen as little as possible; the pool is shuffled. */
function nearest(pool: Question[], level: number, seen: Map<string, number>): Question | undefined {
  const rank = ({ difficulty, theme }: Question) =>
    Math.abs(difficulty - level) * 1000 + (seen.get(theme) ?? 0)
  return pool.reduce<Question | undefined>(
    (best, question) => (best && rank(best) <= rank(question) ? best : question),
    undefined,
  )
}

/** Harder and harder: the levels that the pool has share the questions evenly. */
export function drawLadder(pool: Question[], count: number): Question[] {
  const levels = [...new Set(pool.map(({ difficulty }) => difficulty))].sort((a, b) => a - b)
  const seen = new Map<string, number>()
  const drawn: Question[] = []
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    const level = levels[Math.floor((i * levels.length) / count)]!
    const question = nearest(pool.filter((entry) => !drawn.includes(entry)), level, seen)!
    seen.set(question.theme, (seen.get(question.theme) ?? 0) + 1)
    drawn.push(question)
  }
  return drawn.sort((a, b) => a.difficulty - b.difficulty)
}

/** Another question in the place of a cancelled one. */
export const replacement = (pool: Question[], level: number) => nearest(pool, level, new Map())

/** The choice of most of the advisers, the first given when equal. */
export function majority(advice: { answer: Answer; seconds: number }[], allowed?: number[]) {
  const votes = new Map<number, { count: number; first: number }>()
  for (const { answer, seconds } of advice) {
    if (answer.mode !== 'four' || (allowed && !allowed.includes(answer.choice))) continue
    const vote = votes.get(answer.choice) ?? { count: 0, first: seconds }
    votes.set(answer.choice, { count: vote.count + 1, first: Math.min(vote.first, seconds) })
  }
  const [best] = [...votes].sort(([, a], [, b]) => b.count - a.count || a.first - b.first)
  return best?.[0] ?? null
}
