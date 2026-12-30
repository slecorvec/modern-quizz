import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { loadLibrary, questionFault } from '../server/packs.ts'
import { chainLength } from '../shared/chain.ts'
import type { QuestionView } from '../shared/messages.ts'
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import { normalise } from '../shared/typed.ts'
import {
  difficulties,
  type Answer,
  type ChainQuestion,
  type Kind,
  type ListQuestion,
  type PairQuestion,
  type Question,
} from '../shared/types.ts'
import {
  ask,
  bool,
  browse,
  chain,
  everyone,
  gain,
  give,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  side,
  started,
  taps,
  toRound,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { links, testLibrary, withQuestions } from './helpers.ts'

/** Avoid the intruder, this one that one or both, chain of memory: docs/round-types.md. */

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

const players = (count: number) => Array.from({ length: count }, (_, i) => `P${i}`)
const played = (kind: Kind, count: number, over: Parameters<typeof started>[0] = {}) =>
  started({ nicks: players(count), ...over, settings: { kinds: [kind], ...over.settings } })
const all = (at: number, picks: Choose[]) =>
  picks.map((pick, i): [number, Choose, number] => [i, pick, at])
const verdicts = (table: Table) => everyone(table, view).map(({ result }) => result!.verdict)
const packs = loadLibrary([new URL('../packs', import.meta.url).pathname])
const inPacks = <T extends Question>(type: T['type'], lang: string) =>
  packs.library.packs.flatMap(({ name, questions }) =>
    (questions[lang] ?? [])
      .filter((one) => one.type === type)
      .map((one) => ({ ...(one as T), pack: name })),
  )
const fault = (question: object) => questionFault({ id: 'x', status: 'checked', ...question })

const five = ['Ant', 'Bee', 'Cat', 'Dog', 'Elk'] as const

describe('avoid the intruder', () => {
  it('[LIST-01] each right proposition scores, the intruder loses everything', () => {
    const table = played('list', 6)
    table.ids.forEach((_, i) => setScore(table, i, 100))
    const picks = [
      taps(...five),
      taps('Ant', 'Cat', 'Elk'),
      taps('Dog'),
      taps(...five, 'Rock'),
      taps('Rock'),
      nothing,
    ]
    ask(table, ...all(25, picks))
    expect(everyone(table, gain)).toEqual([100, 60, 20, -25, -25, 0])
    expect(everyone(table, score)).toEqual([200, 160, 120, 75, 75, 100])
    expect(verdicts(table)).toEqual(['right', 'partial', 'partial', 'wrong', 'wrong', 'none'])
  })

  it('[LIST-02] the speed bonus follows the points won', () => {
    const table = played('list', 3)
    ask(table, [0, taps(...five), 2], [1, taps(...five), 13.5], [2, taps('Ant', 'Bee', 'Cat'), 2])
    expect(everyone(table, gain)).toEqual([150, 125, 90])
  })

  it('[LIST-03] the same order on every screen, and nothing tells the intruder', () => {
    const places = new Set<number>()
    for (let i = 0; i < 12; i++) {
      const table = played('list', 2)
      for (let n = 0; n < 6; n++) {
        until(table, 'question')
        const { question, progress, solution } = table.game.hostView()
        expect(progress).toEqual({ index: n, total: 6 })
        expect(question!.limit).toBe(25)
        expect(question!.choices!.toSorted()).toEqual([...five, 'Rock'])
        for (const phone of everyone(table, view)) {
          expect(phone.question!.choices).toEqual(question!.choices)
          expect(phone.solution).toBeNull()
        }
        expect(solution).toBeNull()
        expect(Object.keys(question!).toSorted()).toEqual(
          ['choices', 'id', 'kind', 'limit', 'text', 'theme'],
        )
        places.add(question!.choices!.indexOf('Rock'))
        give(table, 0, nothing, 1)
        give(table, 1, nothing, 1)
        until(table, 'reveal')
        expect(table.game.hostView().solution).toEqual({ intruder: 'Rock' })
      }
      until(table, 'ranking')
      table.game.dispose()
    }
    expect(places.size).toBe(6)
  })

  it('[LIST-04] an answer that is not possible is refused, and can be corrected', () => {
    const table = played('list', 1)
    until(table, 'question')
    for (const picks of [[0, 0], [6], [], [0, 1, 2, 3, 4, 5, 0], [-1]]) {
      give(table, 0, () => ({ mode: 'picks', picks }), 1)
      expect(view(table, 0).answer).toBeNull()
    }
    for (const answer of [{ mode: 'four', choice: 0 }, { mode: 'order', order: [0, 1, 2, 3, 4] }]) {
      give(table, 0, () => answer as Answer, 1)
      expect(view(table, 0).answer).toBeNull()
    }
    give(table, 0, taps('Ant'), 1)
    expect(view(table, 0).answer).toMatchObject({ mode: 'picks' })
  })

  it('[LIST-07] a team scores its best member, lowered by each intruder', () => {
    const table = played('list', 2, { teams: { Reds: [0, 1] } })
    ask(table, ...all(25, [taps('Ant', 'Bee', 'Cat'), taps(...five)]))
    expect(gain(table, 0)).toBe(100)
    ask(table, ...all(25, [taps(...five), taps('Ant', 'Rock')]))
    expect(gain(table, 0)).toBe(75)
    ask(table, ...all(25, [taps('Rock'), taps('Ant', 'Rock')]))
    expect(gain(table, 0)).toBe(-25)
  })

  it('[LIST-10] a part is neither right nor wrong in the summary of the game', () => {
    const table = played('list', 2, { settings: { rounds: 1, questions: { list: 3 } } })
    for (const [first, second] of [
      [taps('Ant', 'Bee', 'Cat', 'Dog'), taps('Dog', 'Cat', 'Bee', 'Ant')],
      [taps('Ant', 'Bee', 'Cat', 'Elk'), taps('Rock')],
      [taps(...five), taps(...five)],
    ] as const) {
      ask(table, [0, first, 3], [1, second, 3])
      const { spread } = table.game.hostView()
      expect(spread!.choices.filter(({ right }) => !right)).toEqual([
        { label: 'Rock', count: Number(gain(table, 1) < 0), right: false },
      ])
    }
    until(table, 'podium')
    expect(view(table, 0).recap).toMatchObject({ right: 1, partial: 2, missed: 0, silent: 0 })
    expect(view(table, 1).recap).toMatchObject({ right: 1, partial: 1, missed: 1, silent: 0 })
    expect(table.game.hostView().recap!.share).toBeNull()
    const said = table.events.log.mock.calls.filter(([event]) => event === 'answer')
    expect(said.slice(0, 2).map(([, fields]) => fields!['answer'])).toEqual([
      ['Ant', 'Bee', 'Cat', 'Dog'],
      ['Dog', 'Cat', 'Bee', 'Ant'],
    ])
  })

  it('[LIST-08] the lists of the packs', () => {
    for (const lang of ['fr', 'en']) {
      const lists = inPacks<ListQuestion>('list', lang)
      for (const { key, text, fits, intruder } of lists) {
        const labels = [...fits, intruder].map(normalise)
        expect(new Set(labels).size, key).toBe(6)
        expect(normalise(text), key).not.toContain(normalise(intruder))
      }
      const made = lists.filter(({ key }) => key.includes('/wd-'))
      expect(made.length, lang).toBeGreaterThanOrEqual(200)
      const templates = new Set(made.map(({ key }) => /wd-([a-z]+)-/.exec(key)![1]))
      expect(templates.size, lang).toBeGreaterThanOrEqual(12)
      if (lang === 'fr') expect(lists.length - made.length).toBeGreaterThanOrEqual(60)
      for (const levels of Object.values(difficulties)) {
        const themes = Map.groupBy(
          lists.filter(({ difficulty }) => (levels as readonly number[]).includes(difficulty)),
          ({ theme }) => theme,
        )
        const full = [...themes.values()].filter(({ length }) => length >= rules.kinds.list.questions)
        expect(full.length, `${lang} ${levels}`).toBeGreaterThanOrEqual(5)
      }
    }
  })
})

/** Twelve questions of a group, or fewer. */
const group = (theme: string, subtheme: string, count = 12, difficulty = 1): PairQuestion[] =>
  Array.from({ length: count }, (_, i) => ({
    key: `t/${theme}-${subtheme}-${i}`,
    type: 'pair',
    theme,
    subtheme,
    difficulty,
    text: `${subtheme} ${i}?`,
    options: [`A ${subtheme}`, `B ${subtheme}`],
    answer: (['a', 'b', 'both'] as const)[i % 3]!,
  }))
const groupIn = (table: Table) => {
  const { keys } = table.state.round!
  return [...new Set(keys.map((key) => key.split('-').slice(0, -1).join('-')))]
}

describe('this one, that one or both', () => {
  const costly = mergeRules({ kinds: { pair: { points: 60 } } })
  it.each([
    [0, rules, [75, 63, 50, -25, 0]],
    [1, rules, [75, 63, 50, -25, 0]],
    [2, rules, [75, 63, 50, -25, 0]],
    [0, costly, [90, 75, 60, -25, 0]],
  ])('[PAIR-01] the points, when the right answer is the choice %d', (right, rules, points) => {
    const library = withQuestions(testLibrary(1), () =>
      group('one', 'g').map((one) => ({ ...one, answer: (['a', 'b', 'both'] as const)[right]! })),
    )
    const table = played('pair', 5, { library, rules })
    table.ids.forEach((_, i) => setScore(table, i, 100))
    const pick = (choice: number): Choose => () => ({ mode: 'four', choice: choice % 3 })
    ask(
      table,
      [0, pick(right), 2],
      [1, pick(right), 5],
      [2, pick(right), 8],
      [3, pick(right + 1), 1],
      [4, nothing, 1],
    )
    expect(everyone(table, gain)).toEqual(points)
    const { solution, spread } = table.game.hostView()
    const labels = ['A g', 'B g', 'A g + B g']
    expect(solution!.answer).toBe(labels[right])
    expect(spread!.choices).toEqual(
      labels.map((label, i) => ({
        label,
        count: i === right ? 3 : Number(i === (right + 1) % 3),
        right: i === right,
      })),
    )
  })

  it.each([false, true])('[PAIR-02] one group, announced (every theme: %s)', (mixed) => {
    const table = played('pair', 1, { settings: { mixed }, library: testLibrary(24) })
    const { round } = table.game.hostView()
    expect(round!.options).toHaveLength(2)
    expect(view(table, 0).round!.options).toEqual(round!.options)
    expect(table.state.round!.keys).toHaveLength(8)
    const found = new Set(
      table.state.round!.keys.map((key) => {
        const one = testLibrary(24).get('fr', key) as PairQuestion
        return [one.theme, one.subtheme, ...one.options].join()
      }),
    )
    expect(found.size).toBe(1)
    const [first, second] = round!.options!
    for (let n = 0; n < 8; n++) {
      until(table, 'question')
      const { question, solution } = view(table, 0)
      expect(question!.choices).toEqual([first, second, `${first} + ${second}`])
      expect(question!.limit).toBe(8)
      expect(table.game.hostView().question!.choices).toEqual(question!.choices)
      expect(solution).toBeNull()
      give(table, 0, () => ({ mode: 'four', choice: 3 }), 1)
      expect(view(table, 0).answer).toBeNull()
      give(table, 0, side(), 1)
      until(table, 'reveal')
      expect(view(table, 0).result!.verdict).toBe('right')
    }
    until(table, 'ranking')
  })

  it('[PAIR-03] a group is played once', () => {
    const only = (...groups: PairQuestion[][]) =>
      withQuestions(testLibrary(), (questions) => [
        ...questions.filter(({ type }) => type !== 'pair'),
        ...groups.flat(),
      ])
    for (const mixed of [true, false]) {
      const library = only(group('one', 'g'), group('two', 'h'))
      const over = { kinds: ['pair', 'risk'] as Kind[], rounds: 6, mixed }
      const table = lobby({ library, settings: over })
      const seen: string[] = []
      browse(table, ({ state }) => {
        if (state.phase !== 'intro') return
        if (state.round!.kind === 'pair') {
          expect(groupIn(table)).toHaveLength(1)
          expect(state.round!.keys).toHaveLength(8)
        }
        seen.push(state.round!.kind === 'pair' ? groupIn(table)[0]! : 'risk')
      })
      expect(seen).toHaveLength(6)
      expect(seen.filter((one) => one !== 'risk').toSorted()).toEqual(['t/one-g', 't/two-h'])
      table.game.dispose()
    }

    // The small group of a theme waits until no other one fills a round.
    const table = played('pair', 1, {
      library: only(group('one', 'g'), group('two', 'h', 5)),
      settings: { rounds: 2 },
    })
    expect(table.state.round!.theme).toBe('one')
    toRound(table, 1)
    expect(table.state.round!.keys).toHaveLength(5)
    expect(groupIn(table)).toEqual(['t/two-h'])

    for (let i = 0; i < 10; i++) {
      const library = only(group('one', 'g', 20), group('one', 'h', 5))
      const first = played('pair', 1, { library, settings: { rounds: 2 } })
      expect(groupIn(first)).toEqual(['t/one-g'])
      until(first, 'ranking')
      first.game.dispose()
      const game = new Game(JSON.parse(JSON.stringify(first.state)), library, rules, first.events)
      game.restore()
      game.admin({ do: 'resume' })
      const back = { ...first, game, state: game.state }
      toRound(back, 1)
      expect(groupIn(back)).toEqual(['t/one-h'])
      game.dispose()
    }
  })

  it('[PAIR-05] whatever the difficulty, and whatever the level becomes', () => {
    const library = withQuestions(testLibrary(1), () => group('one', 'g', 12, 5))
    const table = played('pair', 1, { library, settings: { difficulty: 'easy', adaptive: true } })
    const keys = [...table.state.round!.keys]
    expect(new Set(keys).size).toBe(8)
    const before = table.state.level!
    for (let n = 0; n < 3; n++) ask(table, [0, side(), 1])
    expect(table.state.level).toBeGreaterThan(before)
    expect(table.state.round!.keys).toEqual(keys)
  })

  it('[PAIR-06] a team gives one answer, by majority', () => {
    const table = played('pair', 3, { teams: { Reds: [0, 1, 2] } })
    setScore(table, 0, 100)
    const given: [Parameters<typeof ask>[1][], number, right: boolean | null][] = [
      [[[0, side(), 6], [1, side(), 7], [2, side(1), 1]], 58, true],
      [[[0, side(1), 6], [1, side(1), 7], [2, side(), 1]], -25, false],
      [[[0, side(), 2], [1, side(1), 3], [2, side(2), 4]], 75, true],
      [[[0, side(), 2], [1, nothing, 1], [2, nothing, 1]], 75, true],
      [[[0, nothing, 1], [1, nothing, 1], [2, nothing, 1]], 0, null],
    ]
    for (const [answers, points, right] of given) {
      ask(table, ...answers)
      expect(gain(table, 0)).toBe(points)
      const { decided, spread } = table.game.hostView()
      const { result } = view(table, 2)
      expect(result!.verdict).toBe(right === null ? 'none' : right ? 'right' : 'wrong')
      if (right === null) {
        expect(decided).toEqual([])
        continue
      }
      const labels = spread!.choices.map(({ label }) => label)
      const { choice } = result!.decided as { choice: number }
      expect(decided).toEqual([{ name: 'Reds', badge: expect.any(Number), answer: labels[choice], right }])
      expect(spread!.choices[choice]!.right).toBe(right)
    }
  })

  it('[PAIR-08] the groups of the packs', () => {
    for (const [lang, least] of [['fr', 25], ['en', 8]] as const) {
      const groups = Map.groupBy(
        inPacks<PairQuestion>('pair', lang),
        ({ theme, subtheme }) => `${theme}/${subtheme}`,
      )
      expect(groups.size, lang).toBeGreaterThanOrEqual(least)
      for (const [name, questions] of groups) {
        expect(questions, name).toHaveLength(12)
        expect(new Set(questions.map(({ options }) => options.join('/'))).size, name).toBe(1)
        expect(new Set(questions.map(({ text }) => normalise(text))).size, name).toBe(12)
        for (const answer of ['a', 'b', 'both']) {
          const count = questions.filter((one) => one.answer === answer).length
          expect(count, `${name}: ${answer}`).toBeGreaterThanOrEqual(3)
        }
        for (const { key, text, options, answer } of questions) {
          if (answer === 'both') continue
          const right = normalise(options[answer === 'a' ? 0 : 1]!)
          expect(normalise(text).includes(right), key).toBe(false)
        }
      }
    }
  })

  it('[PAIR-09] the format of a question', () => {
    const { key: _, ...good } = group('music', 'g')[0]!
    expect(fault(good)).toBeUndefined()
    const { subtheme: __, ...alone } = good
    for (const bad of [
      alone,
      { ...good, options: ['One'] },
      { ...good, options: ['One', 'Two', 'Three'] },
      { ...good, options: ['One', 'One'] },
      { ...good, answer: 'c' },
      { ...good, answer: true },
    ]) {
      expect(fault(bad), JSON.stringify(bad)).toBeDefined()
    }
  })
})

const texts = (count: number, change: Record<number, string> = {}) =>
  links.slice(0, count).map((link, i) => change[i] ?? link)

describe('chain of memory', () => {
  it('[CHAIN-01] thirty points for each answer at its place', () => {
    const table = played('chain', 7)
    table.ids.forEach((_, i) => setScore(table, i, 100))
    ask(
      table,
      [0, chain(...texts(6)), 2],
      [1, chain(...texts(6)), 60],
      [2, chain(...texts(6, { 0: 'Paris', 1: 'Danube' })), 10],
      [3, chain(...texts(6, { 2: '', 5: ' ' })), 10],
      [4, chain('x', 'x', 'x', 'x', 'x', 'x'), 10],
      [5, nothing, 10],
      [6, chain(...texts(6, { 0: 'Duna' })), 30],
    )
    expect(everyone(table, gain)).toEqual([180, 180, 120, 120, 0, 0, 180])
    expect(verdicts(table)).toEqual([
      ...['right', 'right', 'partial', 'partial', 'wrong', 'none', 'right'],
    ])
    expect(everyone(table, view).map(({ result }) => result!.bonus)).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(table.game.hostView().spread!.placed).toEqual([4, 4, 4, 5, 5, 4])
    expect(view(table, 3).result!.places).toEqual([true, true, false, true, true, false])
    expect(view(table, 6).result!.places).toEqual(Array(6).fill(true))
    expect(view(table, 5).result).not.toHaveProperty('places')
  })

  it('[CHAIN-02] the usual tolerance, worth all the points', () => {
    const table = played('chain', 1)
    ask(table, [0, chain('le danub', 'PARIS !', 'Séven', 'monday', 'the blue', 'dog'), 5])
    expect(gain(table, 0)).toBe(180)
    expect(view(table, 0).result!.places).toEqual(Array(6).fill(true))
  })

  it.each([
    ['easy', 5],
    ['normal', 6],
    ['hard', 7],
  ] as const)('[CHAIN-03] in %s, %d questions', (difficulty, count) => {
    const table = played('chain', 1, { settings: { difficulty } })
    until(table, 'reading')
    const from = Date.now()
    const { question, openAt, progress } = view(table, 0)
    expect(progress).toEqual({ index: 0, total: 1 })
    expect(question!.steps).toHaveLength(count)
    expect(question!.each).toBe(5)
    expect(question!.limit).toBe(count * 10)
    expect(openAt! - from).toBe(count * 5000)
    until(table, 'question')
    expect(Date.now()).toBe(openAt)
    until(table, 'holding')
    expect(Date.now() - openAt!).toBe(count * 10_000)
    give(table, 0, chain(...texts(count)), count * 10)
    until(table, 'reveal')
    expect(gain(table, 0)).toBe(count * 30)
    expect(view(table, 0).question!.limit).toBe(count * 10)
    until(table, 'ranking')
  })

  it('[CHAIN-03] the level decides when the difficulty follows the players', () => {
    const lengths = [1, 1.5, 2, 3, 3.5, 5].map((level) => chainLength(rules, 'normal', level))
    expect(lengths).toEqual([5, 5, 6, 6, 7, 7])
    const table = played('chain', 1, { settings: { difficulty: 'easy', adaptive: true } })
    expect(table.state.current!.deal!.count).toBe(5)
    // The level that moves at the reveal does not change what has been asked.
    table.state.level = 1.5
    ask(table, [0, chain(...texts(5)), 5])
    table.state.level = 5
    expect(view(table, 0).solution!.steps).toHaveLength(5)
    expect(view(table, 0).question!.limit).toBe(50)
  })

  it('[CHAIN-04] nobody answers while the questions are shown', () => {
    const table = played('chain', 1)
    until(table, 'reading')
    pass(table, 20)
    expect(phase(table)).toBe('reading')
    expect(give(table, 0, chain(...texts(6)), 0)).toBe(false)
    expect(view(table, 0).answer).toBeNull()
    until(table, 'question')
    give(table, 0, chain(...texts(6)), 0)
    until(table, 'reveal')
    expect(gain(table, 0)).toBe(180)
  })

  it('[CHAIN-05] one text per question', () => {
    const table = played('chain', 1)
    until(table, 'question')
    for (const list of [texts(5), texts(7), Array(6).fill(' '), []]) {
      give(table, 0, chain(...list), 1)
      expect(view(table, 0).answer).toBeNull()
    }
    give(table, 0, chain(...Array(6).fill('x'.repeat(80))), 1)
    expect(view(table, 0).answer).toMatchObject({ mode: 'chain' })
  })

  it('[CHAIN-08] a team scores its best memory', () => {
    const table = played('chain', 3, { teams: { Reds: [0, 1, 2] }, settings: { rounds: 2 } })
    ask(
      table,
      [0, chain(...texts(6, { 0: '', 1: '', 2: '' })), 9],
      [1, chain(...texts(6, { 3: 'x' })), 9],
      [2, nothing, 9],
    )
    expect(gain(table, 0)).toBe(150)
    toRound(table, 1)
    ask(
      table,
      [0, chain('x', 'x', 'x', 'x', 'x', 'x'), 9],
      [1, chain(...texts(6, { 3: 'x' })), 9],
      [2, nothing, 9],
    )
    expect(gain(table, 0)).toBe(150)
  })

  it('[CHAIN-09] pause, then the admin who goes straight to the answers', () => {
    const table = played('chain', 1)
    until(table, 'reading')
    // Two seconds into the third question.
    pass(table, 12)
    table.game.admin({ do: 'pause' })
    pass(table, 100)
    table.game.admin({ do: 'resume' })
    until(table, 'reading')
    const { openAt: later } = table.state.current!
    const resumeAt = table.state.paused?.resumeAt ?? Date.now()
    // 30 seconds of questions, 12 of them before the pause.
    expect(later - resumeAt).toBe(18_000)
    pass(table, (resumeAt - Date.now()) / 1000 + 5)
    expect(phase(table)).toBe('reading')
    table.game.admin({ do: 'next' })
    expect(phase(table)).toBe('question')
    const opened = table.state.current!.openAt
    expect(opened).toBe(Date.now())
    until(table, 'holding')
    expect(Date.now() - opened).toBe(60_000)
  })

  it('[CHAIN-10] the chains of the packs', () => {
    for (const [lang, least] of [['fr', 40], ['en', 15]] as const) {
      const chains = inPacks<ChainQuestion>('chain', lang)
      expect(chains.length, lang).toBeGreaterThanOrEqual(least)
      for (const { key, steps } of chains) {
        expect(steps, key).toHaveLength(7)
        for (const name of ['text', 'answer'] as const) {
          expect(new Set(steps.map((step) => normalise(step[name]))).size, key).toBe(7)
        }
        for (const { text, answer } of steps) {
          expect(answer.length, `${key}: ${answer}`).toBeLessThanOrEqual(20)
          expect(` ${normalise(text)} `, key).not.toContain(` ${normalise(answer)} `)
        }
      }
    }
  })

  it('[CHAIN-12] what was refused goes to the review file, with its place', () => {
    const table = played('chain', 2)
    ask(
      table,
      [0, chain(...texts(6, { 2: 'Eight', 3: '', 4: 'Red' })), 9],
      [1, chain(...texts(6, { 2: '' })), 9],
    )
    expect(everyone(table, view).map(({ result }) => result!.claim)).toEqual(['possible', null])
    table.game.claim(table.ids[0]!)
    table.game.claim(table.ids[0]!)
    table.game.claim(table.ids[1]!)
    const { key } = table.state.history.at(-1)!
    expect(table.events.claimed.mock.calls).toEqual([[key, '3. Eight, 5. Red']])
    expect(view(table, 0).result!.claim).toBe('sent')
  })

  it('[CHAIN-13] no screen is sent an answer before the reveal', () => {
    const table = played('chain', 1)
    const wrong: string[] = []
    const look = (what: unknown) => {
      const text = JSON.stringify(what)
      wrong.push(...links.concat('Duna').filter((link) => text.includes(link)))
    }
    for (const [sent] of table.events.prepare.mock.calls as [QuestionView][]) look(sent)
    while (phase(table) !== 'question') {
      look([table.game.hostView(), view(table, 0)])
      pass(table, 1)
    }
    look([table.game.hostView(), view(table, 0)])
    expect(wrong).toEqual([])
    give(table, 0, chain('Rhine', '', '', '', '', ''), 1)
    until(table, 'reveal')
    const steps = links.slice(0, 6).map((answer, i) => ({ text: `Step ${i + 1}?`, answer }))
    expect(view(table, 0).solution).toEqual({ steps })
    const line = (wanted: string) =>
      table.events.log.mock.calls.find(([event]) => event === wanted)![1]!
    expect(line('question')).toMatchObject({
      steps: steps.map(({ text }) => text),
      right: { steps },
    })
    expect(line('answer')['answer']).toEqual(['Rhine', '', '', '', '', ''])
  })

  it('[CHAIN-16] a mini-game never cuts a chain', () => {
    let before = 0
    for (let i = 0; i < 12; i++) {
      const over = {
        ...{ kinds: ['chain', 'truefalse'] as Kind[], questions: { truefalse: 4 } },
        ...{ rounds: 10, games: true, duels: true },
      }
      const table = started({ settings: over })
      const games = new Set<string>()
      const planned = table.state.interludes!.length
      expect(planned).toBeGreaterThan(5)
      let last = ''
      for (let step = 0; step < 6000 && phase(table) !== 'podium'; step++) {
        const { interlude, round } = table.state
        const own = !interlude && round?.kind === 'chain'
        const now = interlude ? 'interlude' : own ? `chain ${phase(table)}` : phase(table)
        if (interlude?.kind === 'mini') games.add(interlude.game)
        if (last === 'interlude' && now === 'chain intro') before++
        if (last === 'chain reading') expect(['chain reading', 'chain question']).toContain(now)
        last = now
        pass(table, 1)
      }
      expect(phase(table)).toBe('podium')
      expect(games.size).toBe(planned)
    }
    expect(before).toBeGreaterThan(0)
  })

  it('[CHAIN-14] the format of a chain', () => {
    const steps = links.map((answer, i) => ({ text: `Step ${i}?`, answer }))
    const good = { type: 'chain', theme: 'general', difficulty: 1, text: 'A title', steps }
    expect(fault(good)).toBeUndefined()
    const change = (over: object) => steps.map((step, i) => (i === 3 ? { ...step, ...over } : step))
    for (const bad of [
      steps.slice(1),
      [...steps, steps[0]],
      steps.map(({ text }) => ({ text })),
      change({ text: 'x'.repeat(101) }),
      change({ answer: 'x'.repeat(41) }),
    ]) {
      expect(fault({ ...good, steps: bad })).toBeDefined()
    }
  })

  it('[CHAIN-17] neither its time nor its parts in the summary', () => {
    const start = () =>
      played('truefalse', 2, {
        rules: mergeRules({ kinds: { truefalse: { questions: 3 } } }),
        settings: { kinds: ['truefalse', 'chain'], rounds: 2 },
      })
    let table = start()
    while (table.state.plan[0] === 'chain') table = start()
    for (let i = 0; i < 3; i++) ask(table, [0, bool(true), 2], [1, bool(true), 6])
    toRound(table, 1)
    ask(table, [0, chain(...texts(6)), 58], [1, chain(...texts(6, { 5: 'x' })), 20])
    expect([0, 1].map((i) => view(table, i).result!.verdict)).toEqual(['right', 'partial'])
    ;[500, 500].forEach((points, i) => setScore(table, i, points))
    until(table, 'podium')
    expect(view(table, 0).me.rank).toBe(1)
    const { share, awards } = table.game.hostView().recap!
    expect(share).toBe(1)
    expect(awards.find((one) => one.for === 'fastest')).toMatchObject({ who: [{ name: 'P0' }] })
    expect([0, 1].map((i) => view(table, i).recap!.average)).toEqual([2, 6])
  })
})
