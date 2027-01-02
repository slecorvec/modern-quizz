import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawFrom, familyOf } from '../server/draw.ts'
import { Game } from '../server/game.ts'
import type { Library } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { estimateSeconds, sizesFor } from '../shared/plan.ts'
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import { type Kind, type Question, type Settings } from '../shared/types.ts'
import {
  ask,
  bool,
  browse,
  lobby,
  nothing,
  phase,
  started,
  teamId,
  until,
  view,
  type Table,
} from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const statement = (id: string, over: Partial<Question> = {}) =>
  ({
    key: `p/${id}`,
    type: 'truefalse',
    theme: 'one',
    difficulty: 1,
    text: `${id}?`,
    answer: true,
    ...over,
  }) as Question
const many = (count: number, id: string, over: Partial<Question> = {}) =>
  Array.from({ length: count }, (_, i) => statement(`${id}${i}`, over))
const libraryOf = (questions: Question[]) => withQuestions(testLibrary(1), () => questions)

const tally = <T>(list: T[]) => {
  const counts = new Map<T, number>()
  for (const entry of list) counts.set(entry, (counts.get(entry) ?? 0) + 1)
  return counts
}
const follows = <T>(list: T[]) => list.filter((entry, i) => i > 0 && entry === list[i - 1])

/** Every round of a whole game, with the questions it was given at its start. */
function rounds(library: Library, settings: Partial<Settings>) {
  const table = lobby({ library, settings })
  const list: { kind: Kind; theme: string | null; questions: Question[] }[] = []
  browse(table, ({ state }) => {
    if (state.phase !== 'intro') return
    const { kind, theme, keys } = state.round!
    list.push({ kind: kind as Kind, theme, questions: keys.map((key) => library.get(state.settings.lang, key)!) })
  })
  table.game.dispose()
  return list
}

describe('families', () => {
  it('[DRAW-01] a template, a subtheme, or none', () => {
    expect(familyOf(statement('x', { key: 'wikidata/wd-border-Q1-Q2' }))).toBe(
      familyOf(statement('y', { key: 'wikidata/wd-border-Q3-Q4', subtheme: 'Other' })),
    )
    const order = familyOf(statement('x', { key: 'wikidata/wd-manga-line-3' }))
    expect(order).toBe(familyOf(statement('x', { key: 'wikidata/wd-manga-Q1' })))
    expect(order).not.toBe(familyOf(statement('x', { key: 'wikidata/wd-border-Q1' })))
    const [a, b] = many(2, 'a', { subtheme: 'Politique' }).map(familyOf)
    expect(a).toBe(b)
    const [c, d] = many(2, 'a').map(familyOf)
    expect(c).not.toBe(d)
    expect(c).not.toBe(a)
  })

  it('[DRAW-02] share a round, and do not follow themselves', () => {
    const pool = [
      ...many(50, 'a', { subtheme: 'A' }),
      ...many(4, 'b', { subtheme: 'B' }),
      ...many(2, 'c', { subtheme: 'C' }),
      statement('d'),
    ]
    for (let i = 0; i < 200; i++) {
      const drawn = drawFrom(pool, 10).map(familyOf)
      const counts = tally(drawn)
      expect([3, 4]).toContain(counts.get(familyOf(pool[0]!)))
      expect([3, 4]).toContain(counts.get(familyOf(pool[50]!)))
      expect(counts.get(familyOf(pool[54]!))).toBe(2)
      expect(counts.get(familyOf(pool[56]!))).toBe(1)
      expect(follows(drawn)).toEqual([])

      const few = [...many(3, 'a', { subtheme: 'A' }), ...many(2, 'b', { subtheme: 'B' })]
      expect(follows(drawFrom(few, 5).map(familyOf))).toEqual([])
    }
    const alone = drawFrom(many(9, 'a', { subtheme: 'A' }), 4)
    expect(new Set(alone.map(({ key }) => key)).size).toBe(4)
    const levels = [1, 2, 3].flatMap((difficulty) =>
      ['A', 'B'].flatMap((subtheme) => many(3, `${difficulty}${subtheme}`, { difficulty, subtheme })),
    )
    for (let i = 0; i < 50; i++) {
      const rising = drawFrom(levels, 8, { rising: true }).map(({ difficulty }) => difficulty)
      expect(rising).toEqual(rising.toSorted())
    }
  })

  it('[DRAW-12] stay apart whenever an order allows it', () => {
    const possible = (list: string[], last?: string): boolean =>
      list.length === 0 ||
      [...new Set(list)].some((family) => {
        const rest = list.toSpliced(list.indexOf(family), 1)
        return family !== last && possible(rest, family)
      })
    const upTo = (most: number) => 1 + Math.floor(Math.random() * most)
    let tight = 0
    for (let i = 0; i < 3000; i++) {
      const pool = Array.from({ length: upTo(3) }, (_, theme) =>
        Array.from({ length: upTo(3) }, (_, family) =>
          many(upTo(3), `${theme}${family}`, { theme: `${theme}`, subtheme: `${family}` }),
        ),
      ).flat(2)
      const asked = pool.splice(0, Math.floor(Math.random() * 2))
      const drawn = drawFrom(pool, 1 + upTo(6), { asked }).map(familyOf)
      const before = asked[0] && familyOf(asked[0])
      if (!possible(drawn, before)) continue
      tight += Number(new Set(drawn).size * 2 <= drawn.length + 1)
      expect(follows(before ? [before, ...drawn] : drawn)).toEqual([])
    }
    expect(tight).toBeGreaterThan(50)
  })

  it('[DRAW-03] a theme made of a single template waits for the others', () => {
    const library = libraryOf([
      ...Array.from({ length: 60 }, (_, i) =>
        statement(`b${i}`, { theme: 'one', key: `wikidata/wd-border-${i}` }),
      ),
      ...many(60, 'two', { theme: 'two', subtheme: 'Jeux de mots' }),
      ...many(60, 'three', { theme: 'three' }),
      ...many(60, 'small', { theme: 'small' }),
    ])
    const themes = ['one', 'two', 'three', 'small']
    const settings = { kinds: ['truefalse' as const], rounds: 4, themes }
    const seen = new Set<string | null>()
    for (let i = 0; i < 20; i++) {
      const table = lobby({ library, settings })
      browse(table, ({ state }) => {
        seen.add(state.round!.theme)
        for (const theme of state.themeChoice?.options ?? []) seen.add(theme)
      })
      table.game.dispose()
    }
    expect([...seen].toSorted()).toEqual(['small', 'three', 'two'])
    expect(rounds(library, { ...settings, themes: ['one'], rounds: 1 })[0]!.theme).toBe('one')
  })
})

describe('rounds that draw from every theme', () => {
  const settings = { mixed: true, kinds: ['truefalse' as const], rounds: 1 }

  it('[DRAW-04] spread the themes, and each question shows its own', () => {
    for (let i = 0; i < 30; i++) {
      const [round] = rounds(testLibrary(), settings)
      expect(round!.theme).toBeNull()
      const themes = round!.questions.map(({ theme }) => theme)
      expect([...tally(themes).values()].toSorted()).toEqual([3, 3, 4])
      for (const start of [0, 3, 6]) expect(new Set(themes.slice(start, start + 3)).size).toBe(3)
      expect(follows(themes)).toEqual([])

      // "small" has one question.
      const [other] = rounds(testLibrary(), { ...settings, themes: ['one', 'two', 'small'] })
      const counts = tally(other!.questions.map(({ theme }) => theme))
      expect(counts.get('small')).toBe(1)
      expect([counts.get('one')!, counts.get('two')!].toSorted()).toEqual([4, 5])
    }
    const table = started({ settings })
    const theme = () => table.game['find'](table.state.round!.keys[table.state.round!.index]!)
    for (const wanted of ['question', 'reveal', 'question']) {
      until(table, wanted)
      for (const screen of [view(table, 0), table.game.hostView()]) {
        expect(screen.round!.theme).toBeNull()
        expect(screen.question!.theme).toBe((theme() as Question).theme)
      }
    }
  })

  it('[DRAW-04] over a game, the themes seen least come first', () => {
    for (let i = 0; i < 20; i++) {
      const list = rounds(testLibrary(), { ...settings, rounds: 3, questions: { truefalse: 2 } })
      const themes = list.flatMap(({ questions }) => questions.map(({ theme }) => theme))
      expect([...tally(themes).values()]).toEqual([2, 2, 2])
    }
  })

  it('[DRAW-05] leave nobody a theme to choose, but give the last one its actions again', () => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1], Blues: [2, 3] },
      settings: { ...settings, rounds: 2, actions: true, questions: { truefalse: 1 } },
    })
    ask(table, [0, bool(true), 2], [1, nothing, 2], [2, nothing, 2], [3, nothing, 2])
    until(table, 'ranking')
    expect(table.game.hostView().themeChoice).toBeNull()
    expect(view(table, 2).themeChoice).toBeNull()
    expect([view(table, 0).freeAction, view(table, 2).freeAction]).toEqual([false, true])
    expect(table.state.teams.find(({ id }) => id === teamId(table, 'Blues'))!.free).toHaveLength(3)
    expect(view(table, 2).options.mixed).toBe(true)
    until(table, 'intro')
    expect(table.state.round).toMatchObject({ kind: 'truefalse', theme: null })
  })

  it('[DRAW-06] are varied with the real packs', () => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const real = {
      packs: library.packs.map(({ name }) => name),
      themes: library.themes.map(({ id }) => id),
      rounds: 1,
    }
    const of = (questions: Question[], template: string) =>
      questions.filter(({ key }) => key.startsWith(`wikidata/wd-${template}-`)).length
    for (let i = 0; i < 50; i++) {
      const [mixed] = rounds(library, { ...real, ...settings })
      expect(mixed!.questions).toHaveLength(10)
      expect(of(mixed!.questions, 'border')).toBeLessThanOrEqual(1)
      const [geography] = rounds(library, { ...real, kinds: ['risk'], themes: ['geography'] })
      expect(geography!.questions).toHaveLength(8)
      expect(of(geography!.questions, 'capital')).toBeLessThanOrEqual(1)
    }
  })

  it('[DRAW-09] blind test: the choices and the replacements follow the theme of the question', () => {
    const songs = (theme: string, count: number) =>
      Array.from({ length: count }, (_, i): Question => {
        const answer = `${theme} ${'abcdefgh'[i]!.repeat(5)}`
        const key = `p/${theme}${i}`
        return { type: 'audio', key, theme, difficulty: 1, text: '?', answer, deezer: i + 1 }
      })
    const table = started({
      library: libraryOf([...songs('one', 5), ...songs('two', 5)]),
      settings: { ...settings, kinds: ['music'], questions: { music: 4 } },
    })
    const running = () => table.game['find'](table.state.current!.key) as Question
    const checked = () => {
      const { theme } = running()
      for (const choice of table.state.current!.deal!.choices) expect(choice).toMatch(theme)
      return theme
    }
    table.playsMusic = false
    until(table, 'loading')
    const theme = checked()
    table.game.markTrack(table.state.current!.id, false)
    expect(phase(table)).toBe('loading')
    expect(checked()).toBe(theme)
    // Everything else of that theme has been heard.
    const heard = songs(theme, 5).map(({ key }) => key)
    table.state.used.push(...heard.filter((key) => !table.state.used.includes(key)))
    table.game.markTrack(table.state.current!.id, false)
    expect(checked()).not.toBe(theme)
  })
})

describe('number of questions', () => {
  it('[DRAW-07] is the one of the setup, for each kind', () => {
    const { risk, truefalse } = Object.fromEntries(
      rounds(testLibrary(20), {
        kinds: ['risk', 'truefalse'],
        questions: { risk: 3 },
      }).map(({ kind, questions }) => [kind, questions.length]),
    )
    expect([risk, truefalse]).toEqual([3, 10])

    const library = libraryOf([
      ...many(40, 'one', { theme: 'one' }),
      ...many(40, 'two', { theme: 'two' }),
      ...many(12, 'three', { theme: 'three' }),
    ])
    for (let i = 0; i < 20; i++) {
      const settings = { kinds: ['truefalse' as const], questions: { truefalse: 15 }, rounds: 3 }
      const list = rounds(library, settings)
      expect(list.map(({ questions }) => questions.length)).toEqual([15, 15, 15])
      expect(list.map(({ theme }) => theme)).not.toContain('three')
    }
    const climb = started({ settings: { kinds: ['ladder'], questions: { risk: 3, ladder: 3 }, rounds: 1 } })
    expect(climb.state.round!.keys).toHaveLength(15)
  })

  it.each([true, false])('[DRAW-13] a kind with little content has one short round, mixed: %s', (mixed) => {
    const { truefalse, risk } = rules.kinds
    const played = (count: number, kinds: Kind[]) => {
      const library = withQuestions(testLibrary(60), (questions) => [
        ...questions.filter(({ type }) => type !== 'truefalse'),
        ...many(count, 'few'),
      ])
      const list = rounds(library, { kinds, rounds: 6, mixed, themes: ['one', 'two', 'three'] })
      const sizes = (kind: Kind) =>
        list.filter((round) => round.kind === kind).map(({ questions }) => questions.length)
      return { truefalse: sizes('truefalse'), risk: sizes('risk') }
    }
    for (let i = 0; i < 10; i++) {
      for (const [count, first] of [
        [3, 3],
        [truefalse.questions + 3, truefalse.questions],
      ] as const) {
        expect(played(count, ['truefalse', 'risk'])).toEqual({
          truefalse: [first],
          risk: Array(5).fill(risk.questions),
        })
      }
    }
    expect(played(3, ['truefalse']).truefalse).toEqual([3])

    const library = withQuestions(testLibrary(60), (questions) => [
      ...questions.filter(({ type }) => type !== 'truefalse'),
      ...many(3, 'few'),
    ])
    for (let i = 0; i < 20; i++) {
      const list = rounds(library, {
        ...{ kinds: ['truefalse', 'risk', 'estimate'] as Kind[], rounds: 10, mixed },
        ...{ themes: ['one', 'two', 'three'] },
      }).map(({ kind }) => kind)
      expect(list.filter((kind) => kind === 'truefalse')).toHaveLength(1)
      expect(list.filter((kind, n) => kind === list[n - 1])).toEqual([])
    }
  })

  it('[DRAW-16] a kind that takes the place of another one is not that of the round before or after', () => {
    const library = withQuestions(testLibrary(60), (questions) => [
      ...questions.filter(({ type }) => type !== 'truefalse'),
      ...many(3, 'few'),
    ])
    const played = (plan: Kind[], kinds: Kind[]) => {
      const table = lobby({ library, settings: { kinds, rounds: plan.length } })
      table.game.admin({ do: 'start' })
      table.state.plan = plan
      const seen: Kind[] = []
      browse(table, ({ state }) => {
        if (state.phase === 'intro') seen[state.roundIndex] = state.round!.kind as Kind
      })
      table.game.dispose()
      // The first round has begun with the plan of the start.
      return seen.slice(1)
    }
    const three: Kind[] = ['truefalse', 'risk', 'estimate']
    expect(played(['truefalse', 'risk', 'truefalse', 'risk'], three)).toEqual(['risk', 'estimate', 'risk'])
    const four: Kind[] = ['truefalse', 'risk', 'estimate', 'timeline']
    const last = played(['truefalse', 'risk', 'truefalse', 'estimate'], four)
    expect(last).toEqual(['risk', 'timeline', 'estimate'])
    // Nothing else is left.
    expect(played(['truefalse', 'risk', 'truefalse'], ['truefalse', 'risk'])).toEqual(['risk', 'risk'])
  })

  it('[SETUP-19] changes the duration', () => {
    const settings = { questions: { truefalse: 5 } }
    expect(estimateSeconds(rules, ['truefalse'], settings)).toBe(480.5)
    expect(estimateSeconds(rules, ['hints'], settings)).toBe(485)
    const ladder = estimateSeconds(rules, ['ladder'], { questions: { ladder: 3 } })
    expect(ladder).toBe(estimateSeconds(rules, ['ladder']))
  })

  it('[SETUP-20] short, normal and long games', () => {
    const expected = {
      risk: [4, 8, 12],
      truefalse: [5, 10, 15],
      hints: [2, 4, 6],
      estimate: [3, 5, 8],
      timeline: [2, 4, 6],
      music: [5, 10, 15],
      film: [3, 6, 9],
      videogame: [4, 8, 12],
      year: [3, 5, 8],
      witness: [3, 5, 8],
      picture: [2, 4, 6],
      flags: [4, 8, 12],
      list: [3, 6, 9],
      pair: [4, 8, 12],
      sudoku: [2, 3, 5],
      letters: [1, 2, 3],
    }
    for (const [i, length] of (['short', 'normal', 'long'] as const).entries()) {
      const column = Object.entries(expected).map(([kind, sizes]) => [kind, sizes[i]])
      // None for the rising ladder nor the chain of memory.
      expect(sizesFor(rules, length)).toEqual(Object.fromEntries(column))
    }
    const custom = mergeRules({ kinds: { truefalse: { questions: 16 }, hints: { questions: 1 } } })
    const both = (length: 'short' | 'normal' | 'long') => {
      const { truefalse, hints } = sizesFor(custom, length)
      return [truefalse, hints]
    }
    expect([both('short'), both('normal'), both('long')]).toEqual([[8, 1], [16, 1], [20, 2]])
  })
})

it('[DRAW-08] a game saved before these settings goes on as it was', () => {
  const table: Table = started({ settings: { rounds: 3, kinds: ['truefalse'] } })
  until(table, 'question')
  table.game.dispose()
  const saved = JSON.parse(JSON.stringify(table.state))
  for (const name of ['mixed', 'questions', 'adaptive']) {
    expect(saved.settings).not.toHaveProperty(name)
  }
  const game = new Game(saved, testLibrary(), rules, table.events)
  game.restore()
  const next: Table = { ...table, game, state: game.state }
  const { theme } = next.state.round!
  expect(theme).not.toBeNull()
  game.admin({ do: 'resume' })
  browseTo(next, 'ranking')
  expect(next.state.themeChoice!.options.length).toBeGreaterThan(1)
  expect(next.state.themeChoice!.options).not.toContain(theme)
  browseTo(next, 'intro')
  expect(next.state.round!.theme).not.toBeNull()
  expect(next.state.round!.keys).toHaveLength(10)
  expect(next.state).not.toHaveProperty('level')
})

function browseTo(table: Table, wanted: string) {
  for (let i = 0; i < 200 && phase(table) !== wanted; i++) table.game.admin({ do: 'next' })
  expect(phase(table)).toBe(wanted)
}
