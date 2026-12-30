import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawFrom } from '../server/draw.ts'
import { Game } from '../server/game.ts'
import { firstLevel, nextLevel } from '../server/level.ts'
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import type { Difficulty, Question, Settings, Verdict } from '../shared/types.ts'
import {
  ask,
  bool,
  browse,
  four,
  lobby,
  phase,
  solved,
  started,
  until,
  view,
  type Table,
} from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const levels = [1, 2, 3, 4, 5]
/** Statements of every level: "true" is always right. */
const statements = (perLevel = 30, themes = ['one', 'two', 'three'], over: Partial<Question> = {}) =>
  themes.flatMap((theme) =>
    levels.flatMap((difficulty) =>
      Array.from({ length: perLevel }, (_, i) => {
        const key = `p/${theme}-${difficulty}-${i}`
        const text = `${key}?`
        return { type: 'truefalse', key, theme, difficulty, text, answer: true, ...over } as Question
      }),
    ),
  )
const libraryOf = (questions: Question[]) => withQuestions(testLibrary(1), () => questions)
const adaptive: Partial<Settings> = { adaptive: true, kinds: ['truefalse'], rounds: 2 }

const answers = (count: number, verdict: Verdict, seconds = 1) =>
  Array.from({ length: count }, () => ({ verdict, seconds }))
const levelOf = (table: Table, key = table.state.current!.key) =>
  table.game['library'].get('fr', key)!.difficulty
const rest = ({ state }: Table) => state.round!.keys.slice(state.round!.index + 1)
const quick = (table: Table, right = true) =>
  ask(table, ...table.ids.map((_, i): Parameters<typeof ask>[1] => [i, bool(right), 1]))

describe('level', () => {
  it('[ADAPT-01] moves with the share of right answers and their time', () => {
    const wrong = (count: number) => answers(count, 'wrong')
    const after = (given: ReturnType<typeof answers>, silent = 0) =>
      nextLevel(rules, 'normal', 2, 20, given, silent)
    expect(after([...answers(7, 'right', 10), ...wrong(3)])).toBe(2.5)
    expect(after([...answers(7, 'right', 10.1), ...wrong(3)])).toBe(2)
    expect(after([...answers(6, 'right'), ...wrong(4)])).toBe(2)
    expect(after([...answers(3, 'right'), ...wrong(7)])).toBe(1.5)
    expect(after([...answers(4, 'right'), ...wrong(6)])).toBe(2)
    expect(after([...answers(6, 'right'), ...answers(2, 'partial', 19), ...wrong(2)])).toBe(2.5)
    expect(after([...answers(7, 'close'), ...wrong(3)])).toBe(2.5)
    expect(after([...answers(3, 'right'), ...answers(7, 'none')])).toBe(1.5)
    expect(after(answers(7, 'right'), 3)).toBe(2.5)
    expect(after(answers(6, 'right'), 4)).toBe(2)
    expect(after(answers(3, 'right'))).toBe(2.5)
    expect(after([])).toBe(2)
  })

  it('[ADAPT-01] silent and connected is wrong, away does not count', () => {
    for (const [away, level] of [
      [[], 1.5],
      [[1, 2, 3], 2.5],
    ] as const) {
      const table = started({
        nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
        library: libraryOf(statements()),
        settings: adaptive,
      })
      for (const i of away) table.away.add(i)
      ask(table, [0, bool(true), 1])
      expect(table.state.level).toBe(level)
      table.game.dispose()
    }
  })

  it('[ADAPT-02] starts from the difficulty and stays within its bounds', () => {
    const all: Difficulty[] = ['easy', 'normal', 'hard']
    expect(all.map((difficulty) => firstLevel(rules, difficulty))).toEqual([1.5, 2, 3.5])
    const repeat = (difficulty: Difficulty, from: number, times: number, verdict: Verdict) => {
      let level = from
      for (let i = 0; i < times; i++) {
        level = nextLevel(rules, difficulty, level, 20, answers(1, verdict), 0)
      }
      return level
    }
    const tops = all.map((one) => repeat(one, firstLevel(rules, one), 10, 'right'))
    expect(tops).toEqual([3, 5, 5])
    expect(all.map((one, i) => repeat(one, tops[i]!, 20, 'wrong'))).toEqual([1, 1, 2])
    expect(() => mergeRules({ adaptive: { start: { easy: 4 } } })).toThrow('adaptive.start.easy')
  })
})

describe('questions', () => {
  it('[ADAPT-03] follow the level at once, up then down', () => {
    const table = started({ library: libraryOf(statements()), settings: { ...adaptive, rounds: 3 } })
    expect(table.state.round!.keys.map((key) => levelOf(table, key))).toEqual(Array(10).fill(2))
    let level = 2
    for (let i = 0; i < 9; i++) {
      quick(table)
      level = Math.min(5, level + 0.5)
      expect(table.state.level).toBe(level)
      // The next one is already dealt.
      for (const key of rest(table)) {
        expect(Math.abs(levelOf(table, key) - level)).toBeLessThanOrEqual(0.5)
      }
      expect(table.state.current!.key).toBe(rest(table)[0])
    }
    quick(table)
    until(table, 'intro')
    expect(table.state.round!.keys.map((key) => levelOf(table, key))).toEqual(Array(10).fill(5))
    for (let i = 0; i < 8; i++) quick(table, false)
    expect(table.state.level).toBe(1)
    expect(levelOf(table)).toBe(1)
  })

  it('[ADAPT-03] of "choose your risk" still rise within what is left of the round', () => {
    const table = started({ library: testLibrary(60), settings: { ...adaptive, kinds: ['risk'] } })
    for (let i = 0; i < 6; i++) {
      ask(table, [0, four('Danube'), 1])
      const left = rest(table).map((key) => levelOf(table, key))
      expect(left).toEqual(left.toSorted())
    }
  })

  it('[ADAPT-04] are drawn again with the same rules', () => {
    const families = statements().map((question, i) => ({ ...question, subtheme: 'ABCDE'[i % 5]! }))
    const library = libraryOf(families)
    for (let i = 0; i < 20; i++) {
      const table = started({ library, settings: { ...adaptive, mixed: true } })
      for (let n = 0; n < 9; n++) {
        quick(table)
        const { keys } = table.state.round!
        expect(new Set(keys).size).toBe(10)
        const drawn = keys.map((key) => library.get('fr', key)!)
        for (const start of [0, 3, 6]) {
          expect(new Set(drawn.slice(start, start + 3).map(({ theme }) => theme)).size).toBe(3)
        }
        expect(drawn.filter(({ theme }, at) => theme === drawn[at - 1]?.theme)).toEqual([])
      }
      table.game.dispose()
      // A family that has come three times waits for the one that has not.
      const of = (subtheme: string) =>
        statements(1, ['one'], { subtheme }).map((one) => ({ ...one, key: `${one.key}${subtheme}` }))
      const asked = of('A').slice(0, 3)
      const next = drawFrom([...of('A').slice(3), ...of('B')], 3, { asked })
      expect(next.map(({ subtheme }) => subtheme)).toEqual(['B', 'B', 'B'])
    }
  })

  it('[ADAPT-10] an excerpt that cannot be played is replaced by one of the level', () => {
    const songs = levels.flatMap((difficulty) =>
      Array.from({ length: 5 }, (_, i): Question => {
        const id = `${'abcde'[difficulty - 1]!.repeat(4)} ${'vwxyz'[i]!.repeat(4)}`
        const deezer = 10 * difficulty + i
        return { type: 'audio', key: `p/${id}`, theme: 'one', difficulty, text: '?', answer: id, deezer }
      }),
    )
    for (let i = 0; i < 20; i++) {
      const settings: Partial<Settings> = { ...adaptive, kinds: ['music'], questions: { music: 2 } }
      const table = started({ library: libraryOf(songs), settings })
      table.playsMusic = false
      until(table, 'loading')
      const { id, key } = table.state.current!
      table.game.markTrack(id, false)
      expect(table.state.current!.key).not.toBe(key)
      expect(levelOf(table)).toBe(2)
      table.game.dispose()
    }
  })

  it('[ADAPT-05] a cancelled question gives its effect back', () => {
    for (const [right, moved] of [
      [true, 2.5],
      [false, 1.5],
    ] as const) {
      const table = started({ library: libraryOf(statements()), settings: adaptive })
      quick(table, right)
      expect(table.state.level).toBe(moved)
      const { key } = table.state.current!
      table.game.admin({ do: 'skip' })
      expect(table.state.level).toBe(2)
      expect(table.state.current!.key).toBe(key)
      expect(rest(table)).toHaveLength(8)
      expect(rest(table).map((one) => levelOf(table, one))).toEqual(Array(8).fill(2))
      // Before its reveal, a question has had no effect.
      until(table, 'question')
      table.game.admin({ do: 'skip' })
      expect(table.state.level).toBe(2)
      table.game.dispose()
    }
    const top = started({ library: libraryOf(statements()), settings: adaptive })
    top.state.level = 5
    quick(top)
    top.game.admin({ do: 'skip' })
    expect(top.state.level).toBe(5)
  })

  it('[ADAPT-06] neither the ladder, nor the sudoku, nor the option off', () => {
    const ladder = started({ library: testLibrary(20), settings: { ...adaptive, kinds: ['ladder'] } })
    ask(ladder, [0, four('Danube'), 1])
    const sudoku = started({ settings: { ...adaptive, kinds: ['sudoku'] } })
    ask(sudoku, [0, solved, 1])
    for (const table of [ladder, sudoku]) {
      expect(table.state.level).toBe(2)
      expect(table.game.hostView().shift).toBeNull()
    }
    const off = lobby({
      library: libraryOf(statements(5)),
      settings: { ...adaptive, adaptive: false, rounds: 4 },
    })
    const seen = new Set<number>()
    browse(off, (table) => {
      if (phase(table) === 'question') quick(table)
      if (table.state.current) seen.add(levelOf(table))
      expect(table.game.hostView().shift).toBeNull()
    })
    expect([...seen].toSorted()).toEqual([1, 2, 3])
    expect(off.state).not.toHaveProperty('level')
  })

  it('[ADAPT-07] the level survives a restart', () => {
    const table = started({ library: libraryOf(statements()), settings: adaptive })
    quick(table)
    table.game.dispose()
    const saved = JSON.parse(JSON.stringify(table.state))
    const game = new Game(saved, table.game['library'], rules, table.events)
    game.restore()
    expect(game.state.level).toBe(2.5)
    // The question shown can still be cancelled.
    game.admin({ do: 'skip' })
    expect(game.state.level).toBe(2)
    game.dispose()
  })

  it('[ADAPT-08] a theme too far from the level waits', () => {
    const library = libraryOf([
      ...statements(10, ['one']).filter(({ difficulty }) => difficulty <= 3),
      ...statements(10, ['two']).filter(({ difficulty }) => difficulty === 5),
    ])
    const settings = { ...adaptive, mixed: true, themes: ['one', 'two'], rounds: 4 }
    const table = started({ library, settings })
    const themes = () => new Set(rest(table).map((key) => library.get('fr', key)!.theme))
    for (const level of [2.5, 3, 3.5]) {
      quick(table)
      expect(table.state.level).toBe(level)
      expect([...themes()]).toEqual(['one'])
    }
    quick(table)
    expect(table.state.level).toBe(4)
    expect(library.get('fr', table.state.current!.key)!.theme).toBe('two')
    table.game.dispose()

    const played = lobby({ library, settings })
    browse(played, () => {})
    expect(played.state.history.slice(0, 30).every(({ key }) => key.includes('one'))).toBe(true)
    expect(played.state.history).toHaveLength(40)

    // Both have a full round, but one of them is far from the level.
    for (let i = 0; i < 20; i++) {
      const single = started({ library, settings: { ...settings, mixed: false, rounds: 1 } })
      expect(single.state.round!.theme).toBe('one')
      single.game.dispose()
    }
  })
})

it('[ADAPT-09] the main screen alone is told, unless nothing is left', () => {
  const table = started({
    library: libraryOf(statements()),
    settings: { ...adaptive, rounds: 1, questions: { truefalse: 3 } },
  })
  const told = [true, false, true].map((right) => {
    quick(table, right)
    expect(view(table, 0)).not.toHaveProperty('shift')
    return table.game.hostView().shift
  })
  expect(told).toEqual(['up', 'down', null])
  until(table, 'podium')
  expect(table.game.hostView().shift).toBeNull()
})
