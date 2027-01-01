import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { familyOf, templateOf } from '../server/draw.ts'
import { Game } from '../server/game.ts'
import { groupOf } from '../server/groups.ts'
import { Library, type Theme } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { levelsOf, sizesFor } from '../shared/plan.ts'
import { defaultRules as rules } from '../shared/rules.ts'
import { groupKey, totalOf, type Stock } from '../shared/total.ts'
import { labelOf } from '../shared/tracks.ts'
import { normalise } from '../shared/typed.ts'
import {
  kinds,
  questionless,
  type AudioQuestion,
  type Kind,
  type Question,
  type Settings,
} from '../shared/types.ts'
import { browse, lobby } from './engine.ts'
import { testLibrary } from './helpers.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const statement = (id: string, over: Partial<Question> = {}) =>
  ({ key: `p/${id}`, type: 'truefalse', theme: 'one', difficulty: 1, text: `${id}?`, answer: true, ...over }) as Question
const many = (count: number, id: string, over: Partial<Question> = {}) =>
  Array.from({ length: count }, (_, i) => statement(`${id}${i}`, over))
const facts = (count: number, template: string) =>
  Array.from({ length: count }, (_, i) => statement(template, { key: `wikidata/wd-${template}-Q${i}` }))

const libraryOf = (themes: Theme[], fr: Question[], en: Question[] = []) =>
  new Library(themes, [{ name: 't', title: 'T', author: 'A', licence: '0BSD', questions: { fr, en } }])
const theme = (id: string, subthemes?: Theme['subthemes']): Theme => ({ id, fr: id, en: id, subthemes })
const sub = (id: string, ...from: string[]) => ({ id, fr: id, en: id, from })

/** Every question of whole games, by its key. */
function asked(library: Library, settings: Partial<Settings>, games = 1) {
  const seen = new Set<string>()
  for (let i = 0; i < games; i++) {
    const table = lobby({ library, settings })
    browse(table, ({ state }) => {
      for (const key of state.round!.keys) seen.add(key)
    })
    table.game.dispose()
  }
  return seen
}

describe('sub-themes', () => {
  const themes = [
    theme('one', [sub('magic', 'Harry Potter', '« L’École des Sorciers »'), sub('manga', 'wd-manga')]),
    theme('two'),
    theme('single', [sub('all', 'Jeux de mots')]),
  ]

  it('[THEME-01] are offered from 20 questions, in each language', () => {
    const fr = [
      ...many(12, 'a', { subtheme: 'HARRY POTTER' }),
      ...many(8, 'b', { subtheme: "L'ecole des sorciers" }),
      ...facts(19, 'manga'),
      ...many(3, 'c', { subtheme: 'Something else' }),
      ...many(30, 'd', { theme: 'two', subtheme: 'Harry Potter' }),
      ...many(30, 'e', { theme: 'single', subtheme: 'Jeux de mots' }),
    ]
    const pairs = Array.from({ length: 20 }, (_, i): Question => ({
      ...{ key: `p/pair${i}`, type: 'pair', theme: 'one', difficulty: 1, text: '?' },
      ...{ subtheme: 'Harry Potter', options: ['A', 'B'], answer: 'both' },
    }))
    const en = [...many(19, 'a', { subtheme: 'Harry Potter' }), ...facts(20, 'manga'), ...many(3, 'c')]
    const library = libraryOf(themes, [...fr, ...pairs], en)
    const count = (lang: string, list: Question[]) => {
      const counts: Record<string, number> = {}
      for (const question of list) {
        const name = `${question.theme}/${library.subOf(lang, question)}`
        counts[name] = (counts[name] ?? 0) + 1
      }
      return counts
    }
    expect(count('fr', fr)).toEqual({ 'one/magic': 20, 'one/rest': 22, 'two/null': 30, 'single/null': 30 })
    expect(count('en', en)).toEqual({ 'one/manga': 20, 'one/rest': 22 })
    expect(count('fr', pairs)).toEqual({ 'one/rest': 20 })
  })

  it('[THEME-02] a sub-theme that is off is never asked, in any kind of round', () => {
    // Each kind has its 36 questions in turn in the three groups of the theme "one".
    const group = (question: Question) => ['Magic', 'Space', undefined][Number(/\d+$/.exec(question.key)![0]) % 3]
    const base = testLibrary(90, ['one', 'two'])
    const questions = base.packs[0]!.questions['fr']!.filter(({ key }) => key !== 't/small')
    const list = questions.map((one) => {
      const subtheme = one.theme === 'one' ? group(one) : undefined
      return { ...one, ...(subtheme && { subtheme }) }
    })
    const library = libraryOf([theme('one', [sub('magic', 'Magic'), sub('space', 'Space')]), theme('two')], list)
    const all = kinds.filter((kind) => !questionless(kind))
    const subsOf = (without: string[], themes = ['one']) => {
      const found = new Set<string>()
      for (const mixed of [true, false]) {
        const settings = { kinds: all, themes, without, mixed, rounds: 8, difficulty: 'normal' as const }
        for (const key of asked(library, settings, 2)) {
          const question = library.get('fr', key)!
          found.add(question.theme === 'one' ? library.subOf('fr', question)! : question.theme)
        }
      }
      return [...found].toSorted()
    }
    expect(subsOf([])).toEqual(['magic', 'rest', 'space'])
    expect(subsOf(['one/space'])).toEqual(['magic', 'rest'])
    expect(subsOf(['one/magic', 'one/rest'])).toEqual(['space'])
    expect(subsOf(['one/magic', 'one/space'])).toEqual(['rest'])
    const none = ['one/magic', 'one/space', 'one/rest']
    expect(subsOf(none, ['one', 'two'])).toEqual(['two'])
    const table = lobby({ library, settings: { kinds: all, themes: ['one'], without: none } })
    table.game.admin({ do: 'start' })
    expect(table.state.phase).toBe('lobby')
    table.game.dispose()
  })

  it('[THEME-03] the blind test offers no title of a sub-theme that is off', () => {
    const songs = (count: number, id: string, subtheme?: string) =>
      Array.from({ length: count }, (_, i): AudioQuestion => {
        const name = `${id} ${'abcdefghijklmnopqrstuvwxyz'[i]!.repeat(4)}`
        const own = { key: `p/${id}${i}`, answer: name, artist: `Band ${name}`, deezer: i + 1 }
        return { type: 'audio', theme: 'music', difficulty: 1, text: '?', ...(subtheme && { subtheme }), ...own }
      })
    const library = libraryOf([theme('music', [sub('rock', 'Rock')])], [...songs(20, 'rock', 'Rock'), ...songs(20, 'jazz')])
    const paths = ['wxyz', 'zyxw', 'yxwz', 'xwzy'].map((name) => `Folder ${name} - Mine ${name}.mp3`)
    const heard = (without: string[]) => {
      const questions = { music: 20 }
      const settings = { kinds: ['music' as const], themes: ['music'], rounds: 2, ownMusic: true, questions, without }
      const table = lobby({ library, settings })
      table.game.setTracks(paths)
      const found = new Set<string>()
      browse(table, ({ state }) => {
        if (!state.current) return
        const right = labelOf(table.game['find'](state.current!.key) as AudioQuestion)
        for (const choice of [right, ...state.current!.deal!.choices]) {
          found.add(/rock|jazz|Mine/.exec(choice)![0])
        }
      })
      table.game.dispose()
      return [...found].toSorted()
    }
    expect(heard(['music/rest'])).toEqual(['rock'])
    expect(heard(['music/rock'])).toEqual(['Mine', 'jazz'])
  })

  it('[THEME-04] are all on in a game that says nothing of them', () => {
    const library = libraryOf(themes, [...many(20, 'a', { subtheme: 'Harry Potter' }), ...many(20, 'b')])
    const settings = { kinds: ['truefalse' as const], themes: ['one'], rounds: 4 }
    const table = lobby({ library, settings })
    table.game.dispose()
    const saved = JSON.parse(JSON.stringify(table.state))
    expect(saved.settings).not.toHaveProperty('without')
    const game = new Game(saved, library, rules, table.events)
    game.restore()
    const seen = new Set<string>()
    browse({ ...table, game, state: game.state }, ({ state }) => {
      // None during the programme.
      for (const key of state.round?.keys ?? []) seen.add(library.subOf('fr', library.get('fr', key)!)!)
    })
    game.dispose()
    expect([...seen].toSorted()).toEqual(['magic', 'rest'])
  })

  it('[DRAW-14] a single sub-theme still gives whole and varied rounds', () => {
    const texts = ['A', 'B', 'C', 'D']
    const library = libraryOf(
      [theme('one', [sub('magic', 'Harry Potter'), sub('varied', ...texts)]), theme('two'), theme('three')],
      [
        ...many(30, 'hp', { subtheme: 'Harry Potter' }),
        ...texts.flatMap((subtheme) => many(10, subtheme, { subtheme })),
        ...many(40, 'x'),
        ...many(40, 'y', { theme: 'two' }),
        ...many(40, 'z', { theme: 'three' }),
      ],
    )
    const play = (without: string[], over: Partial<Settings>) => {
      const list: Question[][] = []
      const table = lobby({ library, settings: { kinds: ['truefalse'], mixed: true, without, ...over } })
      browse(table, ({ state }) => {
        if (state.phase === 'intro') list.push(state.round!.keys.map((key) => library.get('fr', key)!))
      })
      table.game.dispose()
      return list
    }
    for (const mixed of [true, false]) {
      const magic = play(['one/varied', 'one/rest'], { themes: ['one'], rounds: 3, mixed })
      expect(magic.map((round) => round.length)).toEqual([10, 10, 10])
      expect(new Set(magic.flat().map(({ key }) => key)).size).toBe(30)
      expect(magic.flat().every(({ subtheme }) => subtheme === 'Harry Potter')).toBe(true)

      for (const round of play(['one/magic', 'one/rest'], { themes: ['one'], rounds: 3, mixed })) {
        const families = round.map(familyOf)
        const counts = [...Map.groupBy(families, (family) => family).values()].map((list) => list.length)
        expect(counts.toSorted()).toEqual([2, 2, 3, 3])
        expect(families.filter((family, i) => family === families[i - 1])).toEqual([])
      }
    }
    const three = play(['one/varied', 'one/rest'], { rounds: 3 }).flat()
    const byTheme = Map.groupBy(three, (question) => question.theme)
    expect([...byTheme.values()].map((list) => list.length)).toEqual([10, 10, 10])
    expect(byTheme.get('one')!.every(({ subtheme }) => subtheme === 'Harry Potter')).toBe(true)
  })
})

describe('the packs of the repository', () => {
  const folder = new URL('../packs', import.meta.url).pathname
  const { library } = loadLibrary([folder])

  it('[THEME-06] have a list of sub-themes that holds together', () => {
    const themes = JSON.parse(readFileSync(`${folder}/themes.json`, 'utf8')) as Theme[]
    const all = library.packs.flatMap(({ questions }) => Object.values(questions).flat())
    const problems: string[] = []
    for (const { id, subthemes = [] } of themes) {
      const ids = subthemes.map((entry) => entry.id)
      if (new Set(ids).size < ids.length || ids.includes('rest')) problems.push(`${id}: identifiers`)
      const known = new Set(
        all.flatMap((one) => {
          if (one.theme !== id) return []
          const template = templateOf(one)
          return template ? `wd-${template}` : one.subtheme ? normalise(one.subtheme) : []
        }),
      )
      const named = new Set<string>()
      for (const { fr, en, from } of subthemes) {
        if (!fr || !en || from.length === 0) problems.push(`${id}/${fr}: names`)
        for (const text of from) {
          const name = text.startsWith('wd-') ? text : normalise(text)
          if (named.has(name)) problems.push(`${id}: ${text} twice`)
          if (!known.has(name)) problems.push(`${id}: ${text} is nowhere`)
          named.add(name)
        }
      }
    }
    expect(problems).toEqual([])
    for (const [lang, least] of [
      ['fr', 10],
      ['en', 5],
    ] as const) {
      const questions = library.packs.flatMap((pack) => pack.questions[lang] ?? [])
      const offered = new Set(questions.flatMap((one) => (library.subOf(lang, one) ? one.theme : [])))
      expect(offered.size, lang).toBeGreaterThanOrEqual(least)
    }
  })

  it('[THEME-09] each pop culture sub-theme alone makes a game with every kind it has', { timeout: 60_000 }, () => {
    const home: Record<string, string[]> = {
      geek: ['harry-potter', 'lord-of-the-rings', 'marvel', 'dc-comics', 'board-games'],
      screen: ['star-wars', 'disney', 'simpsons', 'kaamelott'],
      books: ['asterix', 'tintin'],
      technology: ['computing'],
    }
    const questions = library.packs.flatMap((pack) => pack.questions['fr'] ?? [])
    for (const [theme, subs] of Object.entries(home)) {
      const all = new Set(questions.flatMap((one) => (one.theme === theme ? library.subOf('fr', one)! : [])))
      expect([...all], theme).toEqual(expect.arrayContaining(subs))
      for (const only of subs) {
        const without = [...all].filter((one) => one !== only).map((one) => `${theme}/${one}`)
        const own = questions.filter((one) => one.theme === theme && library.subOf('fr', one) === only)
        const played: Kind[] = []
        for (const kind of kinds) {
          if (questionless(kind)) continue
          for (const mixed of [true, false]) {
            const packs = library.packs.map(({ name }) => name)
            const settings = { kinds: [kind], themes: [theme], packs, without, mixed, rounds: 3, adaptive: true }
            const table = lobby({ library, settings })
            const stock = library.available(table.state.settings, kind, new Set(), levelsOf(rules, table.state.settings))
            table.game.dispose()
            const seen = stock.length ? [...asked(library, settings)] : []
            if (stock.length) played.push(kind)
            expect(seen.length > 0, `${only}, ${kind}`).toBe(stock.length > 0)
            for (const key of seen) expect(own, `${only}, ${kind}`).toContain(library.get('fr', key))
          }
        }
        // Everything but music and pictures comes from the questions written for these sub-themes.
        const expected: Kind[] = ['risk', 'hints', 'truefalse', 'ladder', 'estimate', 'timeline']
        expect(new Set(played), only).toEqual(new Set(expected))
      }
    }
  })

  const stockOf = (settings: Settings): Stock =>
    new Map(
      kinds.map((kind) => {
        const list =
          questionless(kind) ? [] : library.available(settings, kind, new Set(), levelsOf(rules, settings))
        const groups = [...new Set(list.map((one) => (one.type === 'pair' ? groupOf(one) : '')))]
        const place = (one: Question) =>
          one.type === 'pair' ? groupKey(one.theme, groups.indexOf(groupOf(one))) : one.theme
        return [kind, new Map([...Map.groupBy(list, place)].map(([id, { length }]) => [id, length]))]
      }),
    )

  it('[SETUP-22] a number of questions announced as exact is the one of the game', () => {
    const choices: Kind[][] = [
      ['truefalse'],
      ['hints'],
      ['ladder'],
      ['letters'],
      ['letters', 'truefalse'],
      ['hints', 'truefalse', 'ladder'],
      ['music', 'estimate', 'timeline'],
      ['pair'],
      ['list', 'pair', 'chain'],
      ['film', 'year'],
      ['witness'],
      ['witness', 'truefalse'],
      ['videogame'],
      ['videogame', 'truefalse'],
      kinds.filter((kind) => kind !== 'ladder'),
      [...kinds],
    ]
    let exact = 0
    for (const list of choices) {
      for (const rounds of [1, 3, 8, 20]) {
        for (const mixed of [true, false]) {
          for (const length of ['short', 'normal', 'long'] as const) {
            const settings: Settings = {
              ...{ lang: 'fr', difficulty: 'normal', kinds: list, rounds, mixed, adaptive: true },
              ...{ lastDouble: false, teams: false, actions: false },
              themes: library.themes.map(({ id }) => id),
              packs: library.packs.map(({ name }) => name),
              questions: sizesFor(rules, length),
            }
            const total = totalOf(rules, settings, stockOf(settings))
            const name = `${list.join('+')} ${rounds} ${mixed} ${length}: ${total.count}`
            expect(total.count, name).toBeGreaterThan(0)
            // Several questions can be about one video or one game, which comes once.
            if (list.length === 1 && ['witness', 'videogame'].includes(list[0]!)) expect(total.exact, name).toBe(false)
            if (!total.exact) continue
            exact++
            const table = lobby({ library, settings })
            let count = 0
            browse(table, ({ state }) => {
              if (state.phase === 'intro') count += state.round!.keys.length
            })
            table.game.dispose()
            expect(count, name).toBe(total.count)
          }
        }
      }
    }
    expect(exact).toBeGreaterThan(50)
  }, 60_000)
})

it('[SETUP-21] the number of questions of a whole game', () => {
  const stock = (count: number): Stock =>
    new Map(kinds.map((kind) => [kind, new Map(['one', 'two', 'three'].map((id) => [id, count]))]))
  const total = (list: Kind[], rounds: number, over: Partial<Settings> = {}, count = 1000) =>
    totalOf(rules, { lang: 'fr', kinds: list, rounds, mixed: true, ...over }, stock(count))
  const lengths = (['short', 'normal', 'long'] as const).map((length) =>
    total(['truefalse'], 4, { questions: sizesFor(rules, length) }),
  )
  expect(lengths).toEqual([20, 40, 60].map((count) => ({ count, exact: true })))
  expect(total(['truefalse', 'hints'], 2)).toEqual({ count: 14, exact: true })
  const one = total(['truefalse', 'hints'], 1)
  expect(one.exact).toBe(false)
  expect(one.count).toBeGreaterThan(5)
  expect(one.count).toBeLessThan(9)
  expect(total(['ladder', 'truefalse'], 3)).toEqual({ count: 35, exact: true })
  for (const mixed of [true, false]) {
    expect(total(['truefalse'], 4, { mixed }, 4)).toEqual({ count: 12, exact: false })
    // The last round is short, but every round has questions.
    expect(total(['truefalse'], 3, { mixed }, 4)).toEqual({ count: 12, exact: false })
  }
  const few = new Map(stock(1000)).set('truefalse', stock(5).get('truefalse')!)
  const ranOut = totalOf(rules, { lang: 'fr', kinds: ['truefalse', 'hints'], rounds: 4, mixed: true }, few)
  expect(ranOut).toEqual({ count: rules.kinds.truefalse.questions + 3 * rules.kinds.hints.questions, exact: false })
  expect(total(['truefalse'], 4, {}, 0).count).toBe(0)

  const groups = new Map([[groupKey('one', 0), 12], [groupKey('one', 1), 12], [groupKey('two', 2), 12]])
  const pairs = (list: Kind[], rounds: number, mixed: boolean, own = groups) =>
    totalOf(rules, { lang: 'fr', kinds: list, rounds, mixed }, new Map(stock(1000)).set('pair', own))
  for (const mixed of [true, false]) {
    expect(pairs(['pair'], 3, mixed)).toEqual({ count: 24, exact: true })
    expect(pairs(['pair'], 4, mixed)).toEqual({ count: 24, exact: false })
    expect(pairs(['pair', 'chain'], 2, mixed)).toEqual({ count: 9, exact: true })
    // One short round, then full ones of the other kind.
    const short = new Map([...groups].map(([key]) => [key, 4]))
    expect(pairs(['pair', 'truefalse'], 4, mixed, short)).toEqual({ count: 34, exact: false })
  }
})
