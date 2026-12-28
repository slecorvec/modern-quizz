import type { Rules } from './rules.ts'
import type { Answer, Question, Verdict } from './types.ts'
import { judgeTyped } from './typed.ts'

/** What the server remembers of the choices, shuffled once per question. */
export interface Deal {
  choices: string[]
  two: number[]
}

export interface Result {
  verdict: Verdict
  /** Points won or lost, before the last round's doubling. */
  points: number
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

export function pointsFor(
  rules: Rules,
  question: Question,
  answer: Answer,
  verdict: Verdict,
  seconds: number,
): number {
  if (verdict === 'none') return 0
  if (verdict === 'wrong') return question.type === 'hints' ? 0 : -rules.penalty
  const share = verdict === 'close' ? rules.closeShare : 1
  if (question.type === 'hints') return Math.round(hintValue(rules, seconds) * share)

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
  return Math.round(value * share * (1 + bonus))
}
