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
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import { judge, pointsOf } from '../shared/scoring.ts'
import { judgeTyped, normalise } from '../shared/typed.ts'
import type { ChoiceQuestion, Question } from '../shared/types.ts'
import { beatAt, rise } from '../web/src/lib/countdown.ts'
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
    const times = [1, 9.9, 12.9, 13.1, 22.9, 23.1, 32.9, 33.1, 40]
    const table = started({ nicks: players(9), settings: { kinds: ['hints'] } })
    ask(table, ...times.map((at, i): [number, Choose, number] => [i, typed('Napoléon'), at]))
    expect(everyone(table, gain)).toEqual([100, 100, 100, 75, 75, 50, 50, 25, 25])
  })

  it('[HINT-03] four hints: a close answer is worth three quarters of the value', () => {
    const table = started({ nicks: players(4), settings: { kinds: ['hints'] } })
    const times = [5, 15, 25, 35]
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
    expect(estimateSeconds(rules, ['risk'])).toBe(277)
    expect(estimateSeconds(rules, ['truefalse'])).toBe(228)
    expect(estimateSeconds(rules, ['hints'])).toBe(195)
    expect(estimateSeconds(rules, ['estimate'])).toBe(181.75)
    expect(estimateSeconds(rules, ['timeline'])).toBe(210)
    expect(estimateSeconds(rules, ['sudoku'])).toBe(197)
    expect(estimateSeconds(rules, ['ladder'])).toBe(668)
    expect(estimateSeconds(rules, ['music'])).toBe(340.5)
    const half = ['risk', 'hints', 'risk', 'truefalse'] as const
    expect(estimateSeconds(rules, [...half, ...half])).toBe(1954)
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

  it('[OPS-04] is read from the data folder, over the default values', () => {
    const custom = configWith('{ "phases": { "reveal": 15 } }').rules
    expect(custom).toEqual({ ...rules, phases: { ...rules.phases, reveal: 15 } })
    const table = started({ rules: custom })
    ask(table, [0, nothing, 1])
    pass(table, 14.75)
    expect(phase(table)).toBe('reveal')
    pass(table, 0.25)
    expect(phase(table)).not.toBe('reveal')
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
  expect(() => configWith('{}', { PACKS_DIR: missing })).toThrow(missing)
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
