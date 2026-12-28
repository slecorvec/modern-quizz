import { describe, expect, it } from 'vitest'
import { estimateSeconds, planKinds } from '../shared/plan.ts'
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import { hintValue, judge, pointsOf, speedFactor } from '../shared/scoring.ts'
import { judgeTyped, normalise } from '../shared/typed.ts'
import type { Question } from '../shared/types.ts'

describe('typed answers', () => {
  it.each([
    ['  L’AVARE ', 'avare'],
    ['Les Misérables', 'miserables'],
    ['Cœur', 'coeur'],
    ['La La Land', 'laland'],
    ['Command & Conquer', 'commandconquer'],
    ['command and conquer', 'commandconquer'],
    ['The', 'the'],
  ])('normalises %s', (text, expected) => expect(normalise(text)).toBe(expected))

  it.each([
    ['Danube', 'right'],
    ['le danube', 'right'],
    ['Danub', 'close'],
    ['Dnaube', 'close'],
    ['Dnub', 'wrong'],
    ['', 'wrong'],
    ['!!', 'wrong'],
  ])('judges %s against Danube', (text, verdict) =>
    expect(judgeTyped(text, ['Danube'], ['Rhin', 'Elbe', 'Oder'])).toBe(verdict),
  )

  it('allows no error up to 3 letters, one up to 6, two from 7', () => {
    expect(judgeTyped('Zuo', ['Zoe'])).toBe('wrong')
    expect(judgeTyped('Berln', ['Berlin'])).toBe('close')
    expect(judgeTyped('Brln', ['Berlin'])).toBe('wrong')
    expect(judgeTyped('Napoleo', ['Napoléon'])).toBe('close')
    expect(judgeTyped('Napole', ['Napoléon'])).toBe('close')
    expect(judgeTyped('Napol', ['Napoléon'])).toBe('wrong')
  })

  it('wants exact digits, with or without the unit', () => {
    expect(judgeTyped('Rocky 2', ['Rocky 3'])).toBe('wrong')
    expect(judgeTyped('24', ['24 ans'])).toBe('right')
    expect(judgeTyped('25', ['24 ans'])).toBe('wrong')
    expect(judgeTyped('2', ['Rocky 2'])).toBe('wrong')
  })

  it('refuses what is nearer to a wrong choice', () => {
    expect(judgeTyped('Irak', ['Iran'], ['Irak', 'Syrie', 'Oman'])).toBe('wrong')
    expect(judgeTyped('Ira', ['Iran'], ['Irak', 'Syrie', 'Oman'])).toBe('wrong')
    expect(judgeTyped('Irn', ['Iran'], ['Irak', 'Syrie', 'Oman'])).toBe('close')
  })

  it('accepts a variant, small errors included', () => {
    expect(judgeTyped('Hugo', ['Victor Hugo', 'Hugo'])).toBe('right')
    expect(judgeTyped('Huggo', ['Victor Hugo', 'Hugo'])).toBe('close')
  })
})

describe('points', () => {
  const choice: Question = {
    key: 'p/1',
    type: 'choice',
    theme: 'x',
    difficulty: 1,
    text: '?',
    answer: 'A',
    wrong: ['B', 'C', 'D'],
  }
  const deal = { choices: ['B', 'A', 'C', 'D'], two: [0, 1] }

  it('gives the full bonus at first, then less until the limit', () => {
    expect(speedFactor(rules, 0, 25)).toBe(1)
    expect(speedFactor(rules, 2, 25)).toBe(1)
    expect(speedFactor(rules, 13.5, 25)).toBeCloseTo(0.5)
    expect(speedFactor(rules, 25, 25)).toBe(0)
  })

  it.each([
    [{ mode: 'two', choice: 1 }, 1, 75],
    [{ mode: 'four', choice: 1 }, 1, 150],
    [{ mode: 'four', choice: 1 }, 25, 100],
    [{ mode: 'typed', text: 'a' }, 25, 150],
    [{ mode: 'typed', text: 'z' }, 0, -25],
    [{ mode: 'four', choice: 0 }, 0, -25],
    [{ mode: 'pass' }, 0, 0],
  ] as const)('%o after %i s is worth %i', (answer, seconds, points) => {
    const verdict = judge(choice, answer, deal)
    expect(pointsOf(rules, choice, [{ answer, verdict, seconds }]).points).toBe(points)
  })

  it('lowers four hints a little after each new hint', () => {
    expect([0, 12.9, 13, 22.9, 23, 33, 40].map((t) => hintValue(rules, t))).toEqual([
      100, 100, 75, 75, 50, 25, 25,
    ])
  })

  it('never punishes a wrong answer to four hints', () => {
    const hints: Question = { ...choice, type: 'hints', hints: ['1', '2', '3', '4'] }
    const answer = { mode: 'typed', text: 'nope' } as const
    const verdict = judge(hints, answer)
    expect(pointsOf(rules, hints, [{ answer, verdict, seconds: 5 }]).points).toBe(0)
  })
})

describe('plan', () => {
  const stage1 = [
    { kind: 'risk', themes: 13 },
    { kind: 'truefalse', themes: 2 },
    { kind: 'hints', themes: 2 },
  ] as const

  it('makes every other round "choose your risk" with the first packs', () => {
    for (let i = 0; i < 50; i++) {
      const plan = planKinds(8, [...stage1])
      expect(plan).toHaveLength(8)
      expect(plan.filter((kind) => kind === 'risk')).toHaveLength(4)
      expect(plan.filter((kind) => kind === 'hints')).toHaveLength(2)
      plan.forEach((kind, n) => expect(kind).not.toBe(plan[n - 1]))
    }
  })

  it('repeats a kind only when it is alone, and ignores empty ones', () => {
    expect(planKinds(3, [{ kind: 'hints', themes: 1 }, { kind: 'risk', themes: 0 }])).toEqual([
      'hints',
      'hints',
      'hints',
    ])
    expect(planKinds(3, [])).toEqual([])
    for (let i = 0; i < 50; i++) expect(new Set(planKinds(3, [...stage1])).size).toBe(3)
  })

  it('estimates about half an hour for the default game', () => {
    const minutes = estimateSeconds(rules, planKinds(8, [...stage1])) / 60
    expect(minutes).toBeGreaterThan(25)
    expect(minutes).toBeLessThan(36)
  })
})

describe('rules file', () => {
  it('changes only what it names', () => {
    const custom = mergeRules({ penalty: 10, kinds: { risk: { limit: 30 } } })
    expect(custom.penalty).toBe(10)
    expect(custom.kinds.risk).toEqual({ ...rules.kinds.risk, limit: 30 })
    expect(custom.kinds.hints).toEqual(rules.kinds.hints)
  })

  it.each([
    [{ penality: 10 }, 'rules.penality: unknown setting'],
    [{ penalty: '10' }, 'rules.penalty: a number'],
    [{ penalty: -1 }, 'rules.penalty: a number'],
    [{ kinds: { hints: { points: [1, 2] } } }, 'a list of 4 numbers'],
    [[], 'an object is expected'],
    [{ kinds: { hints: { questions: 0 } } }, 'one or more'],
    [{ kinds: { risk: { limit: 0 } } }, 'one second or more'],
  ])('refuses %o', (custom, message) => expect(() => mergeRules(custom)).toThrow(message))
})
