import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import { estimateSeconds, planKinds } from '../shared/plan.ts'
import { defaultRules as rules, mergeRules, watchTime } from '../shared/rules.ts'
import { hintsAt, hintValue, judge, pointsOf } from '../shared/scoring.ts'
import { judgeTyped, normalise } from '../shared/typed.ts'
import { clues, kinds, type ChoiceQuestion, type Question } from '../shared/types.ts'
import { beatAt, rise } from '../web/src/lib/countdown.ts'
import { betweenNotes, questionNotes, tunes, type Note } from '../web/src/lib/notes.ts'
import { pulses, pulseWatch, type Moment } from '../web/src/lib/pulses.ts'
import {
  ask,
  bool,
  browse,
  everyone,
  four,
  gain,
  give,
  guess,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  started,
  toRound,
  two,
  typed,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { testLibrary } from './helpers.ts'

// The server of the last tests needs the real `setImmediate` and `nextTick`.
const toFake = ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] as const
beforeEach(() => vi.useFakeTimers({ now: 1_000_000, toFake: [...toFake] }))
afterEach(() => vi.useRealTimers())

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

  /** What a typed answer is worth at the limit, where there is no speed bonus. */
  const worth = (text: string, answer: string, over: Partial<ChoiceQuestion> = {}) => {
    const question: Question = {
      key: 'p/1',
      type: 'choice',
      theme: 'x',
      difficulty: 1,
      text: '?',
      answer,
      wrong: ['Bill Gates', 'Mozart', 'Pythagore'],
      ...over,
    }
    const given = { mode: 'typed', text } as const
    const verdict = judge(rules, question, given)
    return [verdict, pointsOf(rules, question, [{ answer: given, verdict, seconds: 25 }]).points]
  }
  const exact = ['right', 150]
  const close = ['close', 113]
  const wrong = ['wrong', -25]

  it.each([
    ['etoile', "L'Étoile", {}],
    ['ÉTOILE !', "L'Étoile", {}],
    ['l etoile', "L'Étoile", {}],
    ['coeur-de-pirate', 'Cœur de pirate', {}],
    ['duna', 'Danube', { accept: ['Duna'] }],
    ['Tom Jerry', 'Tom et Jerry', {}],
    ['Tom and Jerry', 'Tom et Jerry', {}],
    ['Tom Jerry', 'Tom and Jerry', {}],
    ['curriculum vitae', 'Curriculum vitæ', {}],
  ])('[TYPED-01] %s is exact for %s, all the points', (text, answer, over) =>
    expect(worth(text, answer, over)).toEqual(exact),
  )

  it.each(['le ', 'la ', 'les ', "l'", 'un ', 'une ', 'des ', 'du ', 'the ', 'a ', 'an '])(
    '[TYPED-01] the article "%s" does not count',
    (article) => expect(worth(`${article}pomme`, 'Pomme')).toEqual(exact),
  )

  it.each([
    ['24', '24 ans', exact],
    ['25', '24 ans', wrong],
    ['Rocky 3', 'Rocky 2', wrong],
    ['Roky 2', 'Rocky 2', close],
    ['2', 'Rocky 2', wrong],
  ])('[TYPED-02] digits are exact: %s for %s', (text, answer, result) =>
    expect(worth(text, answer)).toEqual(result),
  )

  it.each([
    ['Nl', 'Nil', wrong],
    ['Danub', 'Danube', close],
    ['Dannube', 'Danube', close],
    ['Danybe', 'Danube', close],
    ['Danueb', 'Danube', close],
    ['Danb', 'Danube', wrong],
    ['Budpst', 'Budapest', close],
    ['Bdpst', 'Budapest', wrong],
  ])('[TYPED-03] errors allowed by length: %s for %s', (text, answer, result) =>
    expect(worth(text, answer)).toEqual(result),
  )

  it.each([
    ['Irak', wrong],
    ['Iraq', wrong],
    ['Irn', close],
  ])('[TYPED-04] %s for Iran, when Irak is a wrong choice', (text, result) =>
    expect(worth(text, 'Iran', { wrong: ['Irak', 'Syrie', 'Oman'] })).toEqual(result),
  )

  it.each([
    ['risk', '', 'Danube', 325],
    ['risk', '   ', 'Danube', 325],
    ['hints', '', 'Napoléon', 200],
    ['hints', '   ', 'Napoléon', 200],
  ] as const)('[TYPED-05] in %s, "%s" is not an answer', (kind, empty, answer, total) => {
    const table = started({ settings: { kinds: [kind] } })
    setScore(table, 0, 100)
    until(table, 'question')
    give(table, 0, typed(empty), 0)
    expect(phase(table)).toBe('question')
    expect(view(table, 0).answer).toBeNull()
    ask(table, [0, typed(answer), 1])
    expect(score(table, 0)).toBe(total)
  })

  it('accepts a variant, small errors included', () => {
    expect(judgeTyped('Hugo', ['Victor Hugo', 'Hugo'])).toBe('right')
    expect(judgeTyped('Huggo', ['Victor Hugo', 'Hugo'])).toBe('close')
  })
})

describe('points', () => {
  const players = (count: number) => Array.from({ length: count }, (_, i) => `P${i}`)

  it('[SCORE-01] a right choice, by time, with four choices then two', () => {
    const table = started({ nicks: players(7) })
    ask(
      table,
      [0, four('Danube'), 2],
      [1, four('Danube'), 13.5],
      [2, four('Danube'), 25],
      [3, two('Danube'), 2],
      [4, two('Danube'), 13.5],
      [5, two('Danube'), 25],
      [6, four('Danube'), 0],
    )
    expect(everyone(table, gain)).toEqual([150, 125, 100, 75, 63, 50, 150])
  })

  it('[SCORE-02] a typed answer, by time, exact then close', () => {
    const table = started({ nicks: players(6) })
    ask(
      table,
      [0, typed('Danube'), 2],
      [1, typed('Danube'), 13.5],
      [2, typed('Danube'), 25],
      [3, typed('Danub'), 2],
      [4, typed('Danub'), 13.5],
      [5, typed('Danub'), 25],
    )
    expect(everyone(table, gain)).toEqual([225, 188, 150, 169, 141, 113])
  })

  it('[SCORE-03] true or false, by time', () => {
    const table = started({ nicks: players(3), settings: { kinds: ['truefalse'] } })
    ask(table, [0, bool(true), 2], [1, bool(true), 6], [2, bool(true), 10])
    expect(everyone(table, gain)).toEqual([75, 63, 50])
  })

  it.each([
    ['risk', [two('Rhin'), four('Oder'), typed('Volga')], [0, 13, 25]],
    ['truefalse', [bool(false)], [0, 5, 10]],
  ] as const)('[SCORE-04] a wrong answer in %s costs 25, never below zero', (kind, wrong, times) => {
    const given = wrong.flatMap((pick) => times.map((seconds) => [pick, seconds] as const))
    const table = started({ nicks: players(given.length), settings: { kinds: [kind] } })
    for (const [before, after] of [[100, 75], [10, 0], [0, 0]] as const) {
      table.ids.forEach((_, i) => setScore(table, i, before))
      ask(table, ...given.map(([pick, at], i): [number, Choose, number] => [i, pick, at]))
      expect(everyone(table, score)).toEqual(given.map(() => after))
    }
  })

  it('[SCORE-05] doing nothing, passing, or stopping at the choice of risk costs nothing', () => {
    // The choice of risk stays on the phone, which passes by itself at the limit.
    const table = started({ nicks: players(3) })
    table.ids.forEach((_, i) => setScore(table, i, 100))
    ask(table, [1, nothing, 3], [2, nothing, 25])
    expect(everyone(table, gain)).toEqual([0, 0, 0])
    expect(everyone(table, score)).toEqual([100, 100, 100])
  })

  it.each([
    [true, 125, -50],
    [false, 63, -25],
  ])('[SCORE-06] last round doubled: %s', (lastDouble, right, wrong) => {
    const table = started({ nicks: players(2), settings: { lastDouble } })
    const play = () => {
      table.ids.forEach((_, i) => setScore(table, i, 100))
      ask(table, [0, two('Danube'), 13.5], [1, two('Rhin'), 5])
      return everyone(table, gain)
    }
    expect(play()).toEqual([63, -25])
    toRound(table, 1)
    expect(play()).toEqual([right, wrong])
  })

  it('[SCORE-06] a game of one round doubles nothing', () => {
    const table = started({ nicks: players(2), settings: { rounds: 1, lastDouble: true } })
    setScore(table, 1, 100)
    ask(table, [0, two('Danube'), 13.5], [1, two('Rhin'), 5])
    expect(everyone(table, gain)).toEqual([63, -25])
    expect(table.game.hostView().round).toMatchObject({ total: 1, double: false })
  })

  it('[SCORE-10] a game that ends early doubles nothing', () => {
    const table = started({ settings: { rounds: 3, lastDouble: true } })
    toRound(table, 1)
    const all = testLibrary().packs[0]!.questions['fr']!.map(({ key }) => key)
    table.state.used = [...new Set([...table.state.used, ...all])]
    const double: boolean[] = []
    browse(table, ({ game }) => double.push(game.hostView().round!.double))
    expect(table.state.roundIndex).toBe(1)
    expect(new Set(double)).toEqual(new Set([false]))
  })

  it('[SCORE-08] the phone gets its time and the part of speed in the points', () => {
    const told = (table: Table, i: number) => {
      const { points, bonus, seconds } = view(table, i).result!
      return [points, bonus, seconds]
    }
    const table = started({ nicks: players(5) })
    const right = four('Danube')
    ask(
      table,
      [0, right, 2],
      [1, right, 13.5],
      [2, right, 25],
      [3, four('Rhin'), 3],
      [4, nothing, 1],
    )
    expect(everyone(table, told)).toEqual([
      [150, 50, 2],
      [125, 25, 13.5],
      [100, 0, 25],
      [0, 0, 3],
      [0, 0, null],
    ])
    const doubled = started({ settings: { rounds: 2, lastDouble: true } })
    toRound(doubled, 1)
    ask(doubled, [0, right, 2])
    expect(told(doubled, 0)).toEqual([300, 100, 2])
    const hints = started({ settings: { kinds: ['hints'] } })
    ask(hints, [0, typed('Napoléon'), 5])
    expect(told(hints, 0)).toEqual([100, 0, 5])
    const estimate = started({ settings: { kinds: ['estimate'] } })
    ask(estimate, [0, guess(220), 2])
    expect(told(estimate, 0)).toEqual([113, 38, 2])

    const team = started({ nicks: players(2), teams: { Reds: [0, 1] } })
    ask(team, [0, right, 2], [1, four('Rhin'), 4])
    expect(everyone(team, told)).toEqual([
      [113, 38, 2],
      [113, 38, 4],
    ])
    const late = started({ nicks: players(2) })
    until(late, 'question')
    pass(late, 8)
    give(late, 0, right, 2)
    until(late, 'reveal')
    expect(told(late, 0)[2]).toBe(5)
  })

  it('[HINT-02] four hints: the value falls 3 seconds after each new hint', () => {
    const times = [1, 5.9, 8.9, 9.1, 16.9, 17.1, 24.9, 25.1, 35]
    const table = started({ nicks: players(9), settings: { kinds: ['hints'] } })
    ask(table, ...times.map((at, i): [number, Choose, number] => [i, typed('Napoléon'), at]))
    expect(everyone(table, gain)).toEqual([100, 100, 100, 75, 75, 50, 50, 25, 25])
  })

  it('[HINT-03] four hints: a close answer is worth three quarters of the value', () => {
    const table = started({ nicks: players(4), settings: { kinds: ['hints'] } })
    const times = [5, 12, 20, 30]
    ask(table, ...times.map((at, i): [number, Choose, number] => [i, typed('Napoleo'), at]))
    expect(everyone(table, gain)).toEqual([75, 56, 38, 19])
  })

  it('[HINT-04] four hints: a single try, without penalty', () => {
    const table = started({ nicks: players(2), settings: { kinds: ['hints'] } })
    setScore(table, 0, 100)
    until(table, 'question')
    give(table, 0, typed('César'), 0)
    pass(table, 1)
    give(table, 0, typed('Napoléon'), 1)
    expect(view(table, 0).answer).toEqual({ mode: 'typed', text: 'César' })
    ask(table, [1, nothing, 2])
    expect(gain(table, 0)).toBe(0)
    expect(score(table, 0)).toBe(100)
  })
})

describe('choose your risk', () => {
  it('[RISK-02] two choices are the right answer and the decoy', () => {
    const table = started({ settings: { rounds: 1 } })
    let seen = 0
    while (phase(table) !== 'podium') {
      if (phase(table) === 'question') {
        const { choices, two: kept } = view(table, 0).question!
        const [first, second] = kept as [number, number]
        expect(kept).toHaveLength(2)
        expect([choices![first], choices![second]].toSorted()).toEqual(['Danube', 'Rhin'])
        // The order of the letters, which says nothing.
        expect(first).toBeLessThan(second)
        for (const other of ['Elbe', 'Oder']) {
          give(table, 0, two(other), 0)
          expect(view(table, 0).answer).toBeNull()
        }
        seen++
      }
      table.game.admin({ do: 'next' })
    }
    expect(seen).toBe(8)
  })

  it('[RISK-06] the right answer uses the four places, the same on all screens', () => {
    const table = lobby({
      nicks: ['Ana', 'Bob'],
      settings: { rounds: 13 },
      library: testLibrary(40),
    })
    const places: number[] = []
    let letters: string[] = []
    browse(table, () => {
      if (phase(table) === 'question') {
        const [ana, bob] = everyone(table, (t, i) => view(t, i).question!)
        letters = ana!.choices!
        expect(letters.toSorted()).toEqual(['Danube', 'Elbe', 'Oder', 'Rhin'])
        expect(bob!.choices).toEqual(letters)
        const [sent] = table.events.prepare.mock.lastCall!
        expect(sent).toMatchObject({ id: ana!.id, choices: letters })
        places.push(letters.indexOf('Danube'))
      } else if (phase(table) === 'reveal') {
        const host = table.game.hostView()
        expect(host.question!.choices).toEqual(letters)
        expect(host.spread!.choices.map(({ label }) => label)).toEqual(letters)
        for (const { question } of everyone(table, view)) expect(question!.choices).toEqual(letters)
      }
    })
    expect(places.length).toBeGreaterThanOrEqual(100)
    expect(new Set(places.slice(0, 100))).toEqual(new Set([0, 1, 2, 3]))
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

  it('[SETUP-03] estimates the duration of a game', () => {
    expect(estimateSeconds(rules, ['risk'])).toBe(782)
    expect(estimateSeconds(rules, ['truefalse'])).toBe(833)
    expect(estimateSeconds(rules, ['hints'])).toBe(485)
    expect(estimateSeconds(rules, ['estimate'])).toBe(536.75)
    expect(estimateSeconds(rules, ['timeline'])).toBe(515)
    expect(estimateSeconds(rules, ['sudoku'])).toBe(452)
    expect(estimateSeconds(rules, ['ladder'])).toBe(1523)
    expect(estimateSeconds(rules, ['music'])).toBe(945.5)
    expect(estimateSeconds(rules, ['film'])).toBe(641)
    expect(estimateSeconds(rules, ['videogame'])).toBe(812)
    expect(estimateSeconds(rules, ['year'])).toBe(536.75)
    // Its reading time is that of the excerpt, and its sequel comes before the answer.
    expect(estimateSeconds(rules, ['witness'])).toBe(638)
    expect(estimateSeconds(rules, ['list'])).toBe(618.5)
    expect(estimateSeconds(rules, ['pair'])).toBe(680)
    const chain = (['easy', 'normal', 'hard'] as const).map((difficulty) =>
      estimateSeconds(rules, ['chain'], { difficulty }),
    )
    expect(chain).toEqual([250.5, 263, 275.5])
    expect(estimateSeconds(rules, ['picture'])).toBe(470)
    expect(estimateSeconds(rules, ['flags'])).toBe(722)
    const half = ['risk', 'hints', 'risk', 'truefalse'] as const
    expect(estimateSeconds(rules, [...half, ...half])).toBe(5764)
    const breaks = { reveal: 10, ranking: 15 }
    expect(estimateSeconds(rules, [...half, ...half], { breaks })).toBe(1924)
  })
})

describe('rules file', () => {
  it('changes only what it names', () => {
    const custom = mergeRules({ penalty: 10, kinds: { risk: { limit: 30 } } })
    expect(custom.penalty).toBe(10)
    expect(custom.kinds.risk).toEqual({ ...rules.kinds.risk, limit: 30 })
    expect(custom.kinds.hints).toEqual(rules.kinds.hints)
  })

  it('[HINT-05] the instants of the hints', () => {
    const own = mergeRules({ kinds: { hints: { at: [0, 5, 10, 20] } } })
    expect([4.9, 5, 9.9, 10, 19.9, 20].map((at) => hintsAt(own, at))).toEqual([1, 2, 2, 3, 3, 4])
    expect([7.9, 8, 12.9, 13, 22.9, 23].map((at) => hintValue(own, at))).toEqual([100, 75, 75, 50, 50, 25])
    // A file older than these instants, which only changes the limit.
    for (const [limit, expected] of [
      [70, [0, 12, 28, 44]],
      [14, [0, 2.4, 5.6, 8.8]],
    ] as const) {
      const { at } = mergeRules({ kinds: { hints: { limit } } }).kinds.hints
      expect(at).toHaveLength(4)
      at.forEach((time, i) => expect(time).toBeCloseTo(expected[i]!))
    }
    expect(mergeRules({ kinds: { hints: { margin: 2 } } }).kinds.hints.at).toEqual([0, 6, 14, 22])
    for (const at of [[1, 6, 14, 22], [0, 6, 6, 22], [0, 14, 6, 22], [0, 6, 14, 35], [0, 6, 14]]) {
      const custom = { kinds: { hints: { at } } }
      expect(() => mergeRules(custom), String(at)).toThrow('rules.kinds.hints.at')
    }
  })

  it.each([
    [{ penality: 10 }, 'rules.penality: unknown setting'],
    [{ penalty: '10' }, 'rules.penalty: a number'],
    [{ penalty: -1 }, 'rules.penalty: a number'],
    [{ kinds: { hints: { points: [1, 2] } } }, 'a list of 4 numbers'],
    [[], 'an object is expected'],
    [{ kinds: { hints: { questions: 0 } } }, 'one or more'],
    [{ kinds: { risk: { limit: 0 } } }, 'one second or more'],
    // In seconds, as for the music, and not a share of the video.
    [{ kinds: { film: { start: 30 } } }, 'rules.kinds.film.start: a share of the video'],
    [{ kinds: { year: { start: 1.1 } } }, 'rules.kinds.year.start: a share of the video'],
  ])('refuses %o', (custom, message) => expect(() => mergeRules(custom)).toThrow(message))

  it('[OPS-04] is read from the data folder, over the default values', () => {
    const custom = configWith('{ "phases": { "reveal": 15 } }').rules
    expect(custom).toEqual({ ...rules, phases: { ...rules.phases, reveal: 15 } })
    const table = started({ rules: custom, settings: { breaks: undefined } })
    ask(table, [0, nothing, 1])
    pass(table, 14.75)
    expect(phase(table)).toBe('reveal')
    pass(table, 0.25)
    expect(phase(table)).not.toBe('reveal')
  })

  it('[OPS-10] still starts with the time to choose a theme of the older versions', () => {
    const custom = configWith('{ "phases": { "themeChoice": 20, "reveal": 15 }, "penalty": 10 }').rules
    expect(custom).toEqual({ ...rules, penalty: 10, phases: { ...rules.phases, reveal: 15 } })
    expect(() => mergeRules({ phases: { themeChoices: 20 } })).toThrow('rules.phases.themeChoices')
  })

  it.each([
    ['{ "phases": { "reveal": 15 }', /rules\.json/],
    ['{ "phases": { "reveal": -1 } }', /rules\.phases\.reveal/],
    ['{ "phases": { "reveal": "15" } }', /rules\.phases\.reveal/],
  ])('[OPS-04] stops the server when it is wrong: %s', (text, fault) =>
    expect(() => configWith(text)).toThrow(fault),
  )
})

describe('old games', () => {
  const day = 86_400_000

  /** Plays and closes a game, then starts the server again each time, that many days after. */
  async function keptAfter(days: number[], env: Record<string, string> = {}) {
    const config = configWith('{}', env)
    const path = join(config.dataFolder, 'quiz.sqlite')
    const table = started({ nicks: ['Nadia', 'Omar'] })
    ask(table, [0, typed('Istros'), 1], [1, nothing, 2])
    table.game.admin({ do: 'close' })
    table.game.dispose()
    const store = new Store(path)
    store.save(table.state)
    store.close()
    const closed = Date.now()

    const kept: boolean[] = []
    for (const after of days) {
      vi.setSystemTime(closed + after * day)
      const app = await createApp(config, testLibrary(), new Store(path))
      await app.close()
      const text = everythingIn(path)
      expect(text.includes('Istros')).toBe(text.includes('Nadia'))
      kept.push(text.includes('Nadia'))
    }
    return kept
  }

  it('[OPS-05] are deleted after 30 days, players and answers included', async () => {
    expect(await keptAfter([0, 29, 31])).toEqual([true, true, false])
  })

  it('[OPS-05] are deleted by a server that keeps running', async () => {
    const config = configWith('{}')
    const path = join(config.dataFolder, 'quiz.sqlite')
    const table = started({ nicks: ['Nadia'] })
    ask(table, [0, typed('Istros'), 1])
    table.game.admin({ do: 'close' })
    table.game.dispose()
    const store = new Store(path)
    store.save(table.state)
    const closed = Date.now()
    const app = await createApp(config, testLibrary(), store)
    // The server only looks once a day: the days between are skipped.
    const at = (days: number) => {
      vi.setSystemTime(closed + (days - 1) * day)
      vi.advanceTimersByTime(day)
      const text = everythingIn(path)
      return ['Nadia', 'Istros'].map((word) => text.includes(word))
    }
    expect(at(29)).toEqual([true, true])
    expect(at(31)).toEqual([false, false])
    await app.close()
  })

  it('[OPS-05] are deleted after KEEP_DAYS', async () => {
    expect(await keptAfter([0, 2], { KEEP_DAYS: '1' })).toEqual([true, false])
  })
})

it('[PACK-05] a folder of packs next to the application', () => {
  const folder = mkdtempSync(join(tmpdir(), 'own-'))
  const write = (path: string, content: unknown) =>
    writeFileSync(join(folder, path), JSON.stringify(content))
  for (const name of ['mine', 'video-games']) {
    mkdirSync(join(folder, name))
    write(`${name}/pack.json`, { title: 'Mine', author: 'A', licence: '0BSD' })
    const base = { type: 'truefalse', theme: 'cheese', difficulty: 1, text: 'T', answer: true }
    write(`${name}/questions.fr.json`, { questions: [{ ...base, id: 'a', status: 'validated' }] })
  }
  mkdirSync(join(folder, '.git'))
  write('themes.json', [{ id: 'cheese', fr: 'Fromage', en: 'Cheese' }])

  const { library, problems } = loadLibrary(configWith('{}', { PACKS_DIR: folder }).packFolders)
  expect(problems).toEqual([`video-games: replaced by the one in ${folder}`])
  expect(library.get('fr', 'mine/a')?.theme).toBe('cheese')
  expect(library.packs.find(({ name }) => name === 'video-games')?.title).toBe('Mine')
  expect(library.packs.map(({ name }) => name)).toContain('general-knowledge')
  expect(library.themes).toContainEqual({ id: 'cheese', fr: 'Fromage', en: 'Cheese' })

  // Unreadable: a file in place of the folder, since the tests may run as root.
  expect(loadLibrary([join(folder, 'themes.json')]).problems).toEqual([expect.stringMatching(/themes/)])

  const missing = join(folder, 'nowhere')
  const without = configWith('{}', { PACKS_DIR: missing })
  expect(without.packFolders).not.toContain(missing)
  expect(without.problems).toEqual([expect.stringContaining(missing)])
})

function configWith(rulesFile: string, env: Record<string, string> = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'quiz-'))
  writeFileSync(join(folder, 'rules.json'), rulesFile)
  return readConfig({ DATA_DIR: folder, ...env })
}

/** Every row of every table, as text. */
function everythingIn(path: string): string {
  const db = new DatabaseSync(path)
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  const rows = tables.map(({ name }) => db.prepare(`SELECT * FROM "${name}"`).all())
  db.close()
  return JSON.stringify(rows)
}

describe('countdown', () => {
  it.each([10, 25, 60])('[ADMIN-17] the beats of a question of %i s', (total) => {
    const beats: number[] = []
    for (let left = total; left >= 0; left = Math.round(left * 10 - 1) / 10) {
      const beat = beatAt(left)
      if (beat > 0 && beat !== beats.at(-1)) beats.push(beat)
    }
    const end = [10, 9, 8, 7, 6, 5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5]
    const before = total === 60 ? 25 : total === 25 ? 8 : 0
    const start = Array.from({ length: before }, (_, i) => 10 + 2 * (before - i))
    expect(beats).toEqual([...start, ...end])
    const notes = beats.map((beat) => rise(beat, total))
    expect(notes).toEqual(notes.toSorted((a, b) => a - b))
    expect([notes[0], notes.at(-1)]).toEqual([0, 1])
    expect(new Set(notes).size).toBe(notes.length)
  })
})

describe('sounds', () => {
  const beatsOf = (total: number) => {
    const beats: number[] = []
    for (let left = total; left > 0; left = Math.round(left * 10 - 1) / 10) {
      const beat = beatAt(left)
      if (beat < total && beat !== beats.at(-1)) beats.push(beat)
    }
    return beats
  }
  const goesUp = (values: number[]) =>
    values.every((value, i) => i === 0 || value > values[i - 1]!)

  it.each([10, 25, 60])('[SOUND-01] tick, tock and a pulse, in a question of %i s', (total) => {
    const beats = beatsOf(total).map((beat) => questionNotes(beat, total))
    const clock = beats.map((notes) => notes.filter(({ role }) => role === 'tick' || role === 'tock'))
    for (const notes of clock) expect(notes).toHaveLength(1)
    const steps = clock.map(([note]) => note!)
    for (const [i, { role, pitch }] of steps.entries()) {
      if (i === 0) continue
      const last = steps[i - 1]!
      expect(role).not.toBe(last.role)
      expect(Math.max(pitch / last.pitch, last.pitch / pitch)).toBeGreaterThan(1.25)
    }
    for (const role of ['tick', 'tock']) {
      expect(goesUp(steps.filter((note) => note.role === role).map(({ pitch }) => pitch))).toBe(true)
    }
    for (const notes of beats) {
      const [first] = notes.filter(({ role }) => role === 'pulse')
      expect(first!.at).toBe(0)
      expect(first!.pitch).toBeLessThan(200)
    }
  })

  it('[SOUND-02] a heartbeat and a tension in the last ten seconds', () => {
    const beats = beatsOf(25)
    const pulses = beats.map(
      (beat) => questionNotes(beat, 25).filter(({ role }) => role === 'pulse').length,
    )
    expect(pulses).toEqual(beats.map((beat) => (beat > 10 ? 1 : 2)))
    const tension = beats.map((beat) => questionNotes(beat, 25).find(({ role }) => role === 'tension'))
    expect(tension.map(Boolean)).toEqual(beats.map((beat) => beat <= 10))
    const end = tension.filter((note) => note !== undefined)
    expect(goesUp(end.map(({ pitch }) => pitch))).toBe(true)
    expect(goesUp(end.map(({ loud }) => loud))).toBe(true)
    const last = beats.filter((beat) => beat <= 10)
    last.forEach((beat, i) => expect(end[i]!.long).toBeGreaterThan(beat - (last[i + 1] ?? 0)))
    const [six, five] = [last.indexOf(6), last.indexOf(5)]
    expect(end[five]!.loud).toBeGreaterThan(1.5 * end[six]!.loud)
  })

  it('[SOUND-03] an intermission does not sound like a question', () => {
    const question = beatsOf(25).flatMap((beat) => questionNotes(beat, 25))
    const between = beatsOf(15).flatMap((beat) => betweenNotes(beat, 15))
    const waves = (notes: Note[]) => new Set(notes.map(({ wave }) => wave))
    expect(waves(question).isDisjointFrom(waves(between))).toBe(true)
    expect(between.some(({ role }) => role === 'pulse' || role === 'tension')).toBe(false)
    const { phones, intermission } = tunes
    expect(waves(phones).isDisjointFrom(waves(intermission))).toBe(true)
    const loudest = (notes: Note[]) => Math.max(...notes.map(({ loud }) => loud))
    expect(loudest(intermission)).toBeLessThan(loudest(phones))
    for (const { wave, filter } of [...question, ...between, ...Object.values(tunes).flat()]) {
      expect(['sine', 'triangle', 'sawtooth', 'bell']).toContain(wave)
      expect(filter).toBeLessThanOrEqual(3000)
      if (wave === 'sawtooth') expect(filter).toBeLessThanOrEqual(1200)
    }
  })
})

describe('vibrations of a phone', () => {
  const asleep: Moment = { question: null, called: false, left: 0, limit: 0, choosing: false, attacked: false }
  /** What a phone feels second by second, from the opening to the end, with the seconds left. */
  function felt(watch: ReturnType<typeof pulseWatch>, limit: number, answered = -1, from = limit, id = 1) {
    const list: [number, string][] = []
    for (let left = from; left >= 0; left--) {
      const pulse = watch({ ...asleep, question: id, called: left > answered && left > 0, left, limit })
      if (pulse) list.push([left, pulse])
    }
    return list
  }

  it('[UI-15] at the opening, then five seconds before the end for who has not answered', () => {
    const opening = [25, 'open']
    expect(felt(pulseWatch(), 25)).toEqual([opening, [5, 'hurry']])
    expect(felt(pulseWatch(), 25, 12)).toEqual([opening])
    expect(felt(pulseWatch(), 10)).toEqual([[10, 'open']])
    expect(felt(pulseWatch(), 11)).toEqual([[11, 'open'], [5, 'hurry']])
    expect(felt(pulseWatch(), 25, -1, 4)).toEqual([[4, 'open']])
    // One question after the other, on the same phone.
    const watch = pulseWatch()
    expect(felt(watch, 25)).toHaveLength(2)
    expect(felt(watch, 25, -1, 25, 2)).toHaveLength(2)
  })

  it('[UI-22] how long there is something to look at on the main screen', () => {
    const of = (kind: (typeof kinds)[number]) => watchTime(rules, { kind, limit: rules.kinds[kind].limit })
    const watched = kinds.map((kind) => [kind, of(kind)] as const).filter(([, seconds]) => seconds > 0)
    const { film, year, picture } = rules.kinds
    expect(watched).toEqual([['film', film.excerpt], ['year', year.excerpt], ['picture', (picture.limit * 2) / 3]])
    const clear = clues.map((shows) => watchTime(rules, { kind: 'videogame', shows, limit: 30 }))
    expect(clear).toEqual([8, 8, 20, 0, 0])
  })

  it('[UI-15] once per question, even after a pause', () => {
    const watch = pulseWatch()
    const at = (left: number, called = true) =>
      watch({ ...asleep, question: 1, called, left, limit: 25 })
    expect([at(25), at(6), at(4), at(4, false), at(4), at(3), at(1)]).toEqual([
      'open',
      null,
      'hurry',
      null,
      'open',
      null,
      null,
    ])
  })

  it('[UI-15] a theme or an opponent to choose is felt once', () => {
    const watch = pulseWatch()
    const seen = [false, true, true, false, true].map((choosing) => watch({ ...asleep, choosing }))
    expect(seen).toEqual([null, 'open', null, null, 'open'])
  })

  it('[UI-15] an attack is felt once, and every pulse is long enough', () => {
    const watch = pulseWatch()
    const seen = [false, true, true, false, true].map((attacked) => watch({ ...asleep, attacked }))
    expect(seen).toEqual([null, 'attacked', null, null, 'attacked'])
    for (const pattern of Object.values(pulses)) {
      const long = pattern.filter((_, i) => i % 2 === 0)
      expect(Math.min(...long)).toBeGreaterThanOrEqual(200)
    }
    const shapes = Object.values(pulses).map(({ length }) => (length + 1) / 2)
    expect(shapes).toEqual([2, 1, 3])
  })
})
