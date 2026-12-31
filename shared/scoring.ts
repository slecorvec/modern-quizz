import { judgeSteps } from './chain.ts'
import { pairAnswer } from './pair.ts'
import { countRight } from './minigames.ts'
import type { Rules } from './rules.ts'
import { labelOf } from './tracks.ts'
import type { Answer, AudioQuestion, Playable, Verdict } from './types.ts'
import { judgeTyped } from './typed.ts'

/** What the server remembers of the choices or of the items, shuffled once per question. */
export interface Deal {
  choices: string[]
  /** Empty without choices. */
  two: number[]
  /** Chain of memory: how many of its questions are asked. */
  count?: number
}

/** 1 during the first seconds, then down to 0 at the limit. */
export function speedFactor(rules: Rules, seconds: number, limit: number): number {
  const { fullSeconds } = rules.speedBonus
  if (seconds <= fullSeconds) return 1
  if (seconds >= limit) return 0
  return (limit - seconds) / (limit - fullSeconds)
}

/** How many of the hints are on the screens at a given time. */
export const hintsAt = (rules: Rules, seconds: number): number =>
  rules.kinds.hints.at.filter((at) => at <= seconds).length

/** Value of a right answer to "four hints" at a given time. */
export function hintValue(rules: Rules, seconds: number): number {
  const { points, margin } = rules.kinds.hints
  // A new hint lowers the value a little after it appears, so typing is not caught out.
  return points[Math.max(1, hintsAt(rules, seconds - margin)) - 1]!
}

/** Value of a right answer to a hidden picture at a given time. */
export function pictureValue(rules: Rules, seconds: number): number {
  const { points, at } = rules.kinds.picture
  return points[Math.max(1, at.filter((time) => time <= seconds).length) - 1]!
}

/** The rounds whose value falls with time: no speed bonus, no penalty. */
const valueAt: Partial<Record<Playable['type'], typeof hintValue>> = {
  hints: hintValue,
  picture: pictureValue,
}

/** For each item, in the right order: did the player put it at its place? */
export const placed = (items: { label: string }[], order: number[], dealt: string[]) =>
  items.map(({ label }, i) => dealt[order[i]!] === label)

/**
 * For the rounds where every answer scores a part: points before the speed bonus, and the most
 * there is to win. Null for the others, and for an intruder: it is a wrong answer like any other.
 */
function part(rules: Rules, question: Playable, answer: Answer, deal?: Deal) {
  if (question.type === 'estimate' || question.type === 'year') {
    const { points, steps, tolerance, limit } = rules.kinds[question.type]
    // A share of the answer, or years.
    const usual = question.type === 'year' ? tolerance : question.answer * tolerance
    const unit = question.tolerance ?? usual
    const gap = answer.mode === 'number' ? Math.abs(answer.value - question.answer) : Infinity
    // A gap equal to a step is within it, whatever the noise of the subtraction.
    const step = steps.findIndex((times) => gap <= times * unit + question.answer * 1e-9)
    return { won: points[step] ?? 0, most: points[0]!, limit }
  }
  if (question.type === 'order') {
    const { points, limit } = rules.kinds.timeline
    const { items } = question
    const right =
      answer.mode === 'order' && deal ? placed(items, answer.order, deal.choices) : []
    return { won: points * right.filter(Boolean).length, most: points * items.length, limit }
  }
  if (question.type === 'list') {
    const { points, limit } = rules.kinds.list
    const { fits, intruder } = question
    const picks = answer.mode === 'picks' ? answer.picks.map((i) => deal?.choices[i]) : []
    if (picks.includes(intruder)) return null
    return { won: points * picks.length, most: points * fits.length, limit }
  }
  if (question.type === 'chain') {
    const { points } = rules.kinds.chain
    const steps = question.steps.slice(0, deal?.count)
    const verdicts = answer.mode === 'chain' ? judgeSteps(steps, answer.texts) : []
    const right = verdicts.filter((verdict) => verdict !== 'wrong').length
    // Only memory counts: no time from which a bonus could start.
    return { won: points * right, most: points * steps.length, limit: 0 }
  }
  if (question.type === 'sudoku') {
    const { givens, solution, mini } = question
    const { points, limit } = mini
      ? { points: rules.minigames.points, limit: rules.minigames.limits.sudoku }
      : rules.kinds.sudoku
    const asked = [...givens.keys()].filter((i) => givens[i] === 0)
    const cells = answer.mode === 'grid' ? answer.cells : []
    const right = asked.filter((i) => cells[i] === solution[i]).length
    return { won: (points * right) / asked.length, most: points, limit }
  }
  if (question.type === 'mini') {
    const { points, limits } = rules.minigames
    const { right, total } = countRight(question, answer.mode === 'mini' ? answer.play : [])
    return { won: (points * right) / total, most: points, limit: limits[question.game] }
  }
  return null
}

/** Blind test: the artist, then the title. */
const songParts = (question: AudioQuestion, answer: { artist: string; title: string }) => [
  judgeTyped(answer.artist, [question.artist!, ...(question.acceptArtist ?? [])]),
  judgeTyped(answer.title, [question.answer, ...(question.accept ?? [])]),
]

/** The right answer as the screens name it, where there is a single one. */
export function rightLabel(
  question: Exclude<Playable, { type: 'order' | 'list' | 'chain' | 'sudoku' | 'letters' | 'mini' }>,
): string | boolean | number {
  if (question.type === 'audio' || question.type === 'game') return labelOf(question)
  return question.type === 'pair' ? pairAnswer(question) : question.answer
}

export function judge(rules: Rules, question: Playable, answer: Answer, deal?: Deal): Verdict {
  if (answer.mode === 'pass' || answer.mode === 'stop') return 'none'
  const scored = part(rules, question, answer, deal)
  if (scored) return scored.won === scored.most ? 'right' : scored.won > 0 ? 'partial' : 'wrong'
  switch (question.type) {
    case 'truefalse':
      return answer.mode === 'bool' && answer.value === question.answer ? 'right' : 'wrong'
    case 'pair':
      return answer.mode === 'four' && deal?.choices[answer.choice] === pairAnswer(question)
        ? 'right'
        : 'wrong'
    case 'flag':
      if (answer.mode !== 'four') return 'wrong'
      return deal?.choices[answer.choice] === question.answer ? 'right' : 'wrong'
    case 'choice':
      if (answer.mode === 'typed') {
        return judgeTyped(
          answer.text,
          [question.answer, ...(question.accept ?? [])],
          question.wrong,
        )
      }
      if (answer.mode !== 'two' && answer.mode !== 'four') return 'wrong'
      return deal?.choices[answer.choice] === question.answer ? 'right' : 'wrong'
    case 'hints':
    case 'picture':
      if (answer.mode !== 'typed') return 'wrong'
      return judgeTyped(answer.text, [question.answer, ...(question.accept ?? [])])
    case 'witness':
      if (answer.mode !== 'four') return 'wrong'
      return deal?.choices[answer.choice] === question.answer ? 'right' : 'wrong'
    case 'clip':
    case 'game':
    case 'audio': {
      if (answer.mode === 'four') {
        return deal?.choices[answer.choice] === labelOf(question) ? 'right' : 'wrong'
      }
      if (answer.mode === 'song' && question.artist) {
        const parts = songParts(question, answer)
        if (parts.every((part) => part === 'wrong')) return 'wrong'
        if (parts.includes('wrong')) return 'partial'
        return parts.includes('close') ? 'close' : 'right'
      }
      if (answer.mode !== 'typed') return 'wrong'
      return judgeTyped(answer.text, [question.answer, ...(question.accept ?? [])], question.wrong)
    }
    default:
      // The others have been judged above.
      return 'wrong'
  }
}

/** Before rounding: the result of a question is rounded once. */
function exactPoints(
  rules: Rules,
  question: Playable,
  answer: Answer,
  verdict: Verdict,
  seconds: number,
  deal?: Deal,
): number {
  if (verdict === 'none') return 0
  const scored = part(rules, question, answer, deal)
  if (scored) {
    if (question.type === 'chain') return scored.won
    // Half of a grid filled at once is not a feat.
    if (['sudoku', 'mini'].includes(question.type) && verdict !== 'right') return scored.won
    const bonus = rules.speedBonus.share * speedFactor(rules, seconds, scored.limit)
    return scored.won * (1 + bonus)
  }
  const falling = valueAt[question.type]
  if (verdict === 'wrong') return falling ? 0 : -rules.penalty
  let share = verdict === 'close' ? rules.closeShare : 1
  if (question.type === 'audio' && answer.mode === 'song') {
    // Each part is worth half.
    share = songParts(question, answer).reduce(
      (sum, part) => sum + (part === 'right' ? 0.5 : part === 'close' ? rules.closeShare / 2 : 0),
      0,
    )
  }
  if (falling) return falling(rules, seconds) * share

  let value: number
  let limit: number
  if (question.type === 'truefalse') {
    value = rules.kinds.truefalse.points
    limit = rules.kinds.truefalse.limit
  } else if (question.type === 'audio' || question.type === 'clip' || question.type === 'game') {
    const kind = ({ audio: 'music', clip: 'film', game: 'videogame' } as const)[question.type]
    const { points, limit: most } = rules.kinds[kind]
    value = answer.mode === 'four' ? points.four : points.typed
    limit = most
  } else if (question.type === 'witness') {
    value = rules.kinds.witness.points
    limit = rules.kinds.witness.limit
  } else if (question.type === 'pair') {
    value = rules.kinds.pair.points
    limit = rules.kinds.pair.limit
  } else if (question.type === 'flag') {
    value = rules.kinds.flags.points
    limit = rules.kinds.flags.limit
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
  /** The part of these points that speed brought. */
  bonus: number
  /** Time of the right answer that counted: it separates equal scores. Null for a part. */
  seconds: number | null
  /** Position of the answer that counted; null when none scored. */
  counted: number | null
}

/**
 * What the answers of one side, a team or a lone player, are worth together: the best right one,
 * lowered by each wrong one. Nobody right: the penalty, once. `factor`: 2 in a doubled round. `boost`: of
 * the gains only, with a bonus token.
 * In the rounds where every answer scores a part, no answer is wrong.
 */
export function pointsOf(
  rules: Rules,
  question: Playable,
  answers: Judged[],
  factor = 1,
  deal?: Deal,
  boost = 1,
): SideResult {
  let best: (Judged & { points: number; at: number }) | null = null
  let loss = 0
  let wrong = 0
  const penalised = !['estimate', 'year', 'order', 'chain', 'sudoku', 'mini'].includes(question.type)
  for (const [at, judged] of answers.entries()) {
    const { answer, verdict, seconds } = judged
    const points = exactPoints(rules, question, answer, verdict, seconds, deal)
    if (verdict === 'wrong') {
      if (penalised) wrong++
      loss = Math.min(loss, points)
    } else if (
      verdict !== 'none' &&
      (!best || points > best.points || (points === best.points && seconds < best.seconds))
    ) {
      best = { ...judged, points, at }
    }
  }
  if (!best) return { points: loss * factor, bonus: 0, seconds: null, counted: null }
  const { wrongCost, floor } = rules.teams
  const share = Math.max(floor, 1 - wrongCost * wrong)
  const points = Math.round(best.points * share * factor * boost)
  // The value of "four hints" and of a picture falls with time, but it has no speed bonus.
  const slowest = valueAt[question.type] ? best.seconds : Infinity
  const slow = exactPoints(rules, question, best.answer, best.verdict, slowest, deal)
  return {
    points,
    bonus: points - Math.round(slow * share * factor * boost),
    seconds: best.verdict === 'partial' ? null : best.seconds,
    counted: best.at,
  }
}
