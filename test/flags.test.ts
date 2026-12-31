import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countries, drawFlags, drawingOf, forms, readFlag, stories, type Country } from '../server/flags.ts'
import { Game } from '../server/game.ts'
import type { HostView, PlayerView } from '../shared/messages.ts'
import { mergeRules } from '../shared/rules.ts'
import { difficulties, langs, type Difficulty, type FlagQuestion, type Settings } from '../shared/types.ts'
import { ask, everyone, four, gain, give, lobby, nothing, pass, phase, setScore, started, until, view, type Choose, type Table } from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const levels = Object.keys(difficulties) as Difficulty[]
const flags = (over: Partial<Settings> = {}) => ({ kinds: ['flags' as const], rounds: 1, themes: [], packs: [], ...over })
const running = ({ state }: Table) => readFlag(state.current!.key, state.settings.lang)!
const right: Choose = (table) => four(running(table).answer)(table)
const wrong: Choose = (table) => four(running(table).wrong[0]!)(table)
const formOf = (key: string) => key.split(':')[1]!.replace(/[+-].*/, '')
const country = (code: string) => countries.find((one) => one.code === code)!
/** The country of the answer, then those of the wrong choices. */
const inKey = (key: string) => {
  const [, , first, others] = key.split(':')
  return [first!, ...others!.split(',')].map(country)
}
const rounds = (count: number, difficulty: Difficulty, size = 8) =>
  Array.from({ length: count }, () => drawFlags({ count: size, levels: difficulties[difficulty], difficulty }))

it('[FLAG-01] the points of a flag', () => {
  const table = started({ nicks: ['Ana', 'Bob', 'Cleo', 'Dan'], settings: flags({ rounds: 2, lastDouble: true }) })
  for (let i = 0; i < 4; i++) setScore(table, i, 100)
  ask(table, [0, right, 2], [2, wrong, 2], [1, right, 15], [3, nothing, 15])
  expect(everyone(table, gain)).toEqual([150, 100, -25, 0])
  until(table, 'ranking')
  ask(table, [0, right, 2])
  expect(gain(table, 0)).toBe(300)
})

it('[FLAG-14] in a team, the best answer and not the majority', () => {
  const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve']
  const table = started({ nicks, teams: { Reds: [0, 1, 2], Blues: [3, 4] }, settings: flags() })
  setScore(table, 0, 100)
  setScore(table, 3, 100)
  ask(table, [0, right, 2], [1, wrong, 3], [2, wrong, 3], [3, wrong, 3], [4, wrong, 3])
  expect([gain(table, 0), gain(table, 3)]).toEqual([75, -25])
})

describe('the questions', () => {
  it.each(levels)('[FLAG-02] rounds in %s', (difficulty) => {
    for (const keys of rounds(300, difficulty)) {
      expect(keys).toHaveLength(8)
      const played = keys.map(formOf)
      expect(new Set(played).size).toBeGreaterThanOrEqual(4)
      expect(played.filter((form, i) => form === played[i - 1])).toEqual([])
      for (const form of played) expect(forms).toContain(form)
      for (const key of keys) {
        for (const lang of langs) {
          const { answer, wrong: others, difficulty: level, text } = readFlag(key, lang)!
          expect(new Set([answer, ...others]).size).toBe(4)
          expect(difficulties[difficulty]).toContain(level)
          expect(text).toMatch(lang === 'fr' ? /drapeau/i : /flag/i)
        }
      }
    }
  })

  it('[FLAG-02] each form, in both languages', () => {
    const read = (key: string) => langs.map((lang) => readFlag(key, lang)!)
    expect(read('flag:name:bs:fr,us,gb').map(({ text, answer }) => [text, answer])).toEqual([
      ['De quel pays est ce drapeau ?', 'Bahamas'],
      ['Which country has this flag?', 'Bahamas'],
    ])
    expect(read('flag:pick:bs:fr,us,gb').map(({ text, wrong }) => [text, wrong])).toEqual([
      ['Quel est le drapeau des Bahamas ?', ['France', 'États-Unis', 'Royaume-Uni']],
      ['Which one is the flag of the Bahamas?', ['France', 'United States', 'United Kingdom']],
    ])
    expect(read('flag:grey:jp:fr,us,gb')[1]).toMatchObject({ shown: 'jp', grey: true, difficulty: 2 })
    expect(read('flag:detail+star:us:fr,it,gb').map(({ text }) => text)).toEqual([
      'Quel pays a une étoile sur son drapeau ?',
      'Which country has a star on its flag?',
    ])
    expect(read('flag:detail-red:gr:fr,it,gb').map(({ text }) => text)).toEqual([
      'Quel pays n’a pas de rouge sur son drapeau ?',
      'Which country has no red on its flag?',
    ])
    expect(read('flag:story:us-stars')[1]).toMatchObject({ answer: 'The 50 states', shown: 'us' })
    for (const key of ['flag:name:xx:fr,us,gb', 'flag:name:fr:it', 'flag:story:none', 'flag:other:fr:it,us,gb', 'flag:detail+blur:fr:it,us,gb', 'flags/wd-1']) {
      expect(readFlag(key, 'fr')).toBeUndefined()
    }
  })

  it.each(levels)('[FLAG-03] twenty rounds of twenty in %s', { timeout: 60_000 }, (difficulty) => {
    for (let game = 0; game < 5; game++) {
      const used: string[] = []
      for (let round = 0; round < 20; round++) {
        used.push(...drawFlags({ count: 20, levels: difficulties[difficulty], difficulty, used }))
      }
      const what = used.map((key) => key.split(':').slice(0, 3).join(':'))
      expect(what).toHaveLength(400)
      expect(what.filter((one, i) => what.indexOf(one) !== i)).toEqual([])
      const first = used.slice(0, 40).filter((key) => formOf(key) !== 'story').map((key) => inKey(key)[0]!.code)
      expect(new Set(first).size).toBe(first.length)
    }
  })

  it('[FLAG-04] the wrong choices mislead more in a harder game', { timeout: 60_000 }, () => {
    const place = (a: Country, b: Country) => {
      const at = a.near.indexOf(b.code)
      return at < 0 ? 12 : at
    }
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
    const alike = { easy: 0, normal: 0 }
    const distances = levels.map((difficulty) => {
      const keys = rounds(200, difficulty).flat().filter((key) => formOf(key) !== 'story')
      for (const key of keys) {
        const all = inKey(key)
        const [first, ...others] = all as [Country, ...Country[]]
        for (const one of all) {
          for (const other of all) {
            expect(one.twins, key).not.toContain(other.code)
            if (formOf(key) === 'grey') expect(one.greyTwins, key).not.toContain(other.code)
          }
        }
        if (difficulty === 'easy') {
          for (const one of others) expect(Math.abs(one.level - first.level), key).toBeLessThanOrEqual(1)
        }
      }
      if (difficulty !== 'hard') {
        const drawn = keys.filter((key) => ['name', 'pick'].includes(formOf(key))).map(inKey)
        const near = drawn.flatMap(([first, ...others]) =>
          others.map((one) => Number(one.region === first!.region || first!.near.includes(one.code))),
        )
        alike[difficulty] = average(near)
      }
      return average(
        keys
          .filter((key) => ['name', 'pick'].includes(formOf(key)))
          .flatMap((key) => {
            const [first, ...others] = inKey(key) as [Country, ...Country[]]
            return others.map((one) => place(first, one))
          }),
      )
    })
    // From the same part of the world, or alike, nearly always.
    expect(alike.normal).toBeGreaterThan(0.95)
    expect(alike.easy).toBeLessThan(0.7)
    const [easy, normal, hard] = distances as [number, number, number]
    expect(hard).toBeLessThan(4)
    expect(normal).toBeLessThan(easy)
    expect(normal).toBeGreaterThan(hard + 2)
    // In an adaptive game, its level decides, not its difficulty.
    const at = (level: number) => {
      const keys = Array.from({ length: 200 }, () => drawFlags({ count: 8, levels: [1, 2, 3, 4, 5], level, reach: 2, difficulty: 'normal' })).flat()
      const drawn = keys.filter((key) => ['name', 'pick'].includes(formOf(key))).map(inKey) as [Country, ...Country[]][]
      return average(drawn.flatMap(([first, ...others]) => others.map((one) => place(first, one))))
    }
    expect(at(4.5)).toBeLessThan(4)
    expect(at(1.5)).toBeGreaterThan(at(3))
    // Nobody can tell these two apart.
    expect(country('td').twins).toEqual(['ro'])
    expect(country('ro').twins).toEqual(['td'])
  })

  it('[FLAG-05] only the right one has what is asked, or only it has not', () => {
    let seen = 0
    for (const key of levels.flatMap((difficulty) => rounds(300, difficulty)).flat()) {
      if (formOf(key) === 'story') continue
      const all = inKey(key)
      if (formOf(key) === 'grey') for (const one of all) expect(one.bands, key).toBeUndefined()
      const [, sign, name] = /^detail([+-])(\w+)$/.exec(key.split(':')[1]!) ?? []
      if (!sign) continue
      seen++
      expect(all.map(({ has }) => has.includes(name!)), key).toEqual([0, 1, 2, 3].map((i) => (i === 0) === (sign === '+')))
      for (const { has, doubt } of all) expect(!has.includes(name!) && doubt.includes(name!), key).toBe(false)
    }
    expect(seen).toBeGreaterThan(300)
  })
})

/** A game whose round holds these questions. */
function playing(keys: string[], over: Partial<Settings> = {}) {
  const table = started({ nicks: ['Ana', 'Bob'], settings: flags(over) })
  const round = table.state.round!
  round.keys = keys
  round.index = -1
  table.game['nextQuestion']()
  return table
}

describe('what the screens receive', () => {
  const cases: [string, string, Partial<FlagQuestion>][] = [
    ['name', 'flag:name:it:mx,hu,ie', {}],
    ['pick', 'flag:pick:it:mx,hu,ie', {}],
    ['grey', 'flag:grey:jp:kr,br,ca', {}],
    ['detail', 'flag:detail+star:us:fr,it,gb', {}],
    ['story', 'flag:story:swiss-cross', {}],
  ]
  it.each(cases)('[FLAG-06] %s', (form, key) => {
    const table = playing([key, key])
    const { id, key: asked } = table.state.current!
    const question = readFlag(key, 'fr')!
    until(table, 'question')
    const base = `/api/games/ABCD/flag/${id}`
    const { choices } = table.state.current!.deal!
    const prepared = table.events.prepare.mock.lastCall![0]
    for (const shown of [view(table, 0).question!, table.game.hostView().question!, prepared]) {
      const { flag, flags: places, choices: offered, pick } = shown
      expect(offered).toEqual(form === 'pick' ? ['A', 'B', 'C', 'D'] : choices)
      expect(pick).toBe(form === 'pick' ? true : undefined)
      expect(flag).toBe(question.shown ? `${base}/shown` : undefined)
      expect(places).toEqual(form === 'pick' ? [0, 1, 2, 3].map((i) => `${base}/${i}`) : undefined)
    }
    for (const told of [view(table, 0), prepared, table.game.hostView()] as (PlayerView | HostView)[]) {
      const text = JSON.stringify({ ...told, me: undefined })
      expect(text).not.toContain(asked)
      expect(text).not.toMatch(/"shown"|"wrong"|"grey"|"difficulty":\d|flag:/)
      if (form === 'pick') for (const name of question.wrong) expect(text).not.toContain(name)
    }
    expect(view(table, 0).solution).toBeNull()
    // Whoever knows the address cannot ask for more than that either.
    const at = (place: string) => table.game.flagAt(id, place)
    expect(at('colours')).toBeNull()
    expect(at('shown')).toEqual(question.shown ? { code: question.shown, grey: form === 'grey' } : null)
    expect([0, 1, 2, 3].map((i) => at(String(i))?.code)).toEqual(
      form === 'pick' ? choices.map((name) => question.flags![name]) : Array(4).fill(undefined),
    )

    give(table, 0, right, 1)
    until(table, 'reveal')
    for (const screen of [view(table, 0), table.game.hostView()]) {
      expect(screen.solution!.answer).toBe(question.answer)
      expect(screen.question!.choices).toEqual(choices)
      expect(screen.question!.flags).toEqual(question.flags && [0, 1, 2, 3].map((i) => `${base}/${i}`))
      expect(screen.question!.flag).toBe(question.shown ? `${base}/colours` : undefined)
    }
    expect(at('colours')).toEqual(question.shown ? { code: question.shown, grey: false } : null)
    expect([0, 1, 2, 3].map((i) => at(String(i))?.code)).toEqual(choices.map((name) => question.flags?.[name]))
    for (const place of ['4', '-1', '', 'x', '00']) expect(at(place)).toBeNull()
    expect(table.game.hostView().spread!.choices.find((choice) => choice.right)).toEqual({ label: question.answer, count: 1, right: true })
  })
})

describe('the data', () => {
  it('[FLAG-08] the drawings and the names', () => {
    expect(countries).toHaveLength(194)
    const folder = new URL('../server/flags/svg/', import.meta.url)
    const files = readdirSync(folder)
    expect(files.toSorted()).toEqual(countries.map(({ code }) => `${code}.svg`).toSorted())
    for (const lang of langs) expect(new Set(countries.map((one) => one[lang])).size).toBe(194)
    for (const { code, level } of countries) {
      const drawing = drawingOf(code, false)
      expect(drawing.length, code).toBeLessThan(160_000)
      expect(drawing, code).toMatch(/^<svg [^>]*viewBox="/)
      expect(drawing, code).not.toMatch(/<(title|desc|text|script|image|metadata|foreignObject)|<!|\bon\w+=/)
      expect(drawing.replaceAll('http://www.w3.org/', ''), code).not.toMatch(/https?:|href="[^#]|url\([^#]/)
      expect(drawingOf(code, true)).toContain('grayscale(1)')
      expect([1, 2, 3, 4, 5]).toContain(level)
    }
    expect(readFileSync(new URL('../README.md', folder), 'utf8')).toMatch(/country-flags[\s\S]*public\s+domain/)
  })

  it('[FLAG-09] the written questions', () => {
    expect(stories.length).toBeGreaterThanOrEqual(40)
    expect(new Set(stories.map(({ id }) => id)).size).toBe(stories.length)
    for (const { id, source, difficulty, shown, ...texts } of stories) {
      expect(source, id).toMatch(/^The World Factbook, /)
      expect([1, 2, 3, 4, 5]).toContain(difficulty)
      if (shown) expect(country(shown), id).toBeDefined()
      for (const lang of langs) {
        const { text, answer, wrong: others, explanation = '' } = texts[lang]
        expect(new Set([answer, ...others]).size, id).toBe(4)
        expect(text.length, id).toBeLessThanOrEqual(140)
        expect(explanation.length, id).toBeLessThanOrEqual(200)
        for (const label of [answer, ...others]) expect(label.length, id).toBeLessThanOrEqual(60)
        // Quotation marks, apostrophes and spaces of each language, as in the packs.
        expect([text, answer, ...others, explanation].join(), id).not.toMatch(/'|"/)
      }
    }
  })
})

describe('in a game', () => {
  it('[FLAG-10] without a pack nor a theme', () => {
    const table = started({ settings: flags({ rounds: 2 }) })
    expect(table.game.hostView().round).toMatchObject({ kind: 'flags', theme: null })
    until(table, 'question')
    expect(view(table, 0).question!.theme).toBeNull()
    until(table, 'ranking')
    expect(table.state.themeChoice).toBeNull()

    const none = lobby({
      library: withQuestions(testLibrary(), () => []),
      settings: { kinds: ['flags', 'truefalse'] },
    })
    none.game.admin({ do: 'start' })
    expect(phase(none)).toBe('lobby')
    expect(none.game.hostView().startable).toBe(false)
  })

  it('[FLAG-10] flags take the place of a kind that has run out of questions', () => {
    const library = withQuestions(testLibrary(), (all) => all.filter(({ type }) => type === 'truefalse').slice(0, 3))
    const table = started({ library, settings: { kinds: ['truefalse', 'flags'], rounds: 4 } })
    until(table, 'podium')
    const played = table.state.history.map(({ kind }) => kind)
    expect(played.filter((kind) => kind === 'truefalse')).toHaveLength(3)
    expect(played.filter((kind) => kind === 'flags')).toHaveLength(24)
  })

  it('[FLAG-11] a restart in the middle of a question', () => {
    const table = started({ settings: flags() })
    ask(table, [0, right, 2])
    until(table, 'question')
    table.game.dispose()
    const saved = JSON.parse(JSON.stringify(table.state)) as Table['state']
    const game = new Game(saved, testLibrary(), mergeRules({}), table.events)
    game.restore()
    const next: Table = { ...table, game, state: game.state }
    expect(next.state.paused).not.toBeNull()
    expect(view(next, 0).me.score).toBe(150)
    expect(next.state.round!.index).toBe(2)
    game.admin({ do: 'resume' })
    ask(next, [0, right, 2])
    expect(view(next, 0).me.score).toBe(300)
  })

  it('[FLAG-12] the level follows the players', () => {
    const table = started({ settings: flags({ adaptive: true, questions: { flags: 20 } }) })
    const level = () => {
      const { keys, index } = table.state.round!
      // Those that the change has drawn again: the next one is already on the phones.
      const left = keys.slice(index + 2).map((key) => readFlag(key, 'fr')!.difficulty)
      return left.reduce((sum, one) => sum + one, 0) / left.length
    }
    until(table, 'question')
    const start = level()
    const varied = () => {
      const forms = table.state.round!.keys.map(formOf)
      expect(forms.filter((form, i) => form === forms[i - 1])).toEqual([])
    }
    for (let i = 0; i < 5; i++) {
      ask(table, [0, right, 1])
      varied()
    }
    const high = level()
    expect(table.state.level).toBe(4.5)
    expect(high).toBeGreaterThan(start + 1)
    for (let i = 0; i < 6; i++) {
      ask(table, [0, wrong, 1])
      varied()
    }
    expect(table.state.level).toBe(1.5)
    expect(level()).toBeLessThan(high - 1)
    pass(table, 1)
  })
})
