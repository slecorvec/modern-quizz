import type { Rules } from './rules.ts'
import type { Answer, Question, Verdict } from './types.ts'
import { judgeTyped } from './typed.ts'

/** What the server remembers of the choices, shuffled once per question. */
export interface Deal {
  choices: string[]
  two: number[]
}

/** 1 during the first seconds, then down to 0 at the limit. */
export function speedFactor(rules: Rules, seconds: number, limit: number): number {
  const { fullSeconds } = rules.speedBonus
  if (seconds <= fullSeconds) return 1
  if (seconds >= limit) return 0
  return (limit - seconds) / (limit - fullSeconds)
}

/** Value of a right answer to "four hints" at a given time. */
export function hintValue(rules: Rules, seconds: number): number {
  const { limit, points, margin } = rules.kinds.hints
  const step = limit / points.length
  // A new hint lowers the value a little after it appears, so typing is not caught out.
  const index = Math.floor(Math.max(0, seconds - margin) / step)
  return points[Math.min(index, points.length - 1)]!
}

export function judge(question: Question, answer: Answer, deal?: Deal): Verdict {
  if (answer.mode === 'pass') return 'none'
  switch (question.type) {
    case 'truefalse':
      return answer.mode === 'bool' && answer.value === question.answer ? 'right' : 'wrong'
    case 'choice':
      if (answer.mode === 'typed') {
        return judgeTyped(
          answer.text,
          [question.answer, ...(question.accept ?? [])],
          question.wrong,
        )
      }
      if (answer.mode === 'bool') return 'wrong'
      return deal?.choices[answer.choice] === question.answer ? 'right' : 'wrong'
    case 'hints':
      if (answer.mode !== 'typed') return 'wrong'
      return judgeTyped(answer.text, [question.answer, ...(question.accept ?? [])])
  }
}

/** Before rounding: the result of a question is rounded once. */
function exactPoints(
  rules: Rules,
  question: Question,
  answer: Answer,
  verdict: Verdict,
  seconds: number,
): number {
  if (verdict === 'none') return 0
  if (verdict === 'wrong') return question.type === 'hints' ? 0 : -rules.penalty
  const share = verdict === 'close' ? rules.closeShare : 1
  if (question.type === 'hints') return hintValue(rules, seconds) * share

  let value: number
  let limit: number
  if (question.type === 'truefalse') {
    value = rules.kinds.truefalse.points
    limit = rules.kinds.truefalse.limit
  } else {
    const mode = answer.mode === 'two' || answer.mode === 'four' ? answer.mode : 'typed'
    value = rules.kinds.risk.points[mode]
    limit = rules.kinds.risk.limit
  }
  const bonus = rules.speedBonus.share * speedFactor(rules, seconds, limit)
  return value * share * (1 + bonus)
}

export interface Judged {
  answer: Answer
  verdict: Verdict
  seconds: number
}
export interface SideResult {
  points: number
  /** Time of the right answer that counted: it separates equal scores. */
  seconds: number | null
}

/**
 * What the answers of one side, a team or a lone player, are worth together: the best right one,
 * lowered by each wrong one. Nobody right: the penalty, once. `factor`: 2 in a doubled round.
 */
export function pointsOf(
  rules: Rules,
  question: Question,
  answers: Judged[],
  factor = 1,
): SideResult {
  let best: SideResult | null = null
  let loss = 0
  let wrong = 0
  for (const { answer, verdict, seconds } of answers) {
    const points = exactPoints(rules, question, answer, verdict, seconds)
    if (verdict === 'wrong') {
      wrong++
      loss = Math.min(loss, points)
    } else if (
      verdict !== 'none' &&
      (!best || points > best.points || (points === best.points && seconds < best.seconds!))
    ) {
      best = { points, seconds }
    }
  }
  if (!best) return { points: loss * factor, seconds: null }
  const { wrongCost, floor } = rules.teams
  const share = Math.max(floor, 1 - wrongCost * wrong)
  return { points: Math.round(best.points * share * factor), seconds: best.seconds }
}
