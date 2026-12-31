import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { templateOf } from '../server/draw.ts'
import { loadLibrary } from '../server/packs.ts'
import rules from '../shared/rules.json' with { type: 'json' }
import { judgeTyped, normalise } from '../shared/typed.ts'
import type { Question, Settings } from '../shared/types.ts'
import { browse, lobby, phase } from './engine.ts'

const own = new URL('../packs', import.meta.url).pathname

describe('packs of the repository', () => {
  const { library, problems } = loadLibrary([own])
  const questions = library.packs.flatMap((pack) => Object.values(pack.questions).flat())

  it('[PACK-01] are all valid, those of other sites apart with their licence', () => {
    // The loader compares each file with the schemas, and says what it leaves out.
    expect(problems).toEqual([])
    expect(questions.length).toBeGreaterThan(4000)

    const read = (path: string) => JSON.parse(readFileSync(join(own, path), 'utf8'))
    const themes = new Set(read('themes.json').map(({ id }: { id: string }) => id))
    const names = library.packs.map(({ name }) => name)
    expect(names).toEqual(expect.arrayContaining(['openquizzdb', 'trivia-api', 'wikidata', 'wwtbm']))
    for (const name of names) {
      const about = read(`${name}/pack.json`)
      if (name === 'openquizzdb') {
        expect(about.licence).toMatch(/^CC-BY-SA/)
        expect(about.attribution).toContain('OpenQuizzDB')
      }
      if (name === 'trivia-api') {
        expect(about.licence).toMatch(/^CC-BY-NC/)
        expect(about.attribution).toContain('The Trivia API')
      }
      if (name === 'wwtbm') {
        expect(about.licence).toBe('no licence stated')
        expect(about.attribution).toContain('https://huggingface.co/datasets/WWTBM/wwtbm')
      }
      for (const file of readdirSync(join(own, name)).filter((entry) => entry !== 'pack.json')) {
        const questions: { id: string; theme: string }[] = read(`${name}/${file}`).questions
        expect(new Set(questions.map(({ id }) => id)).size, file).toBe(questions.length)
        expect(questions.filter(({ theme }) => !themes.has(theme))).toEqual([])
        const foreign = questions.filter((entry) => /openquizz|OQDB/i.test(JSON.stringify(entry)))
        expect(foreign).toHaveLength(name === 'openquizzdb' ? questions.length : 0)
        const trivia = questions.filter(({ id }) => id.startsWith('tta-'))
        expect(trivia).toHaveLength(name === 'trivia-api' ? questions.length : 0)
        const show = questions.filter(({ id }) => id.startsWith('wwtbm-'))
        expect(show).toHaveLength(name === 'wwtbm' ? questions.length : 0)
      }
    }
  })

  it('[PACK-15] those of other sites have the date of their extraction', () => {
    for (const { name, attribution, extracted } of library.packs) {
      if (attribution) expect(extracted, name).toMatch(/^\d{4}-\d\d-\d\d$/)
      else expect(extracted, name).toBeUndefined()
    }
  })

  it('accept their own answers when typed, and refuse their wrong choices', () => {
    for (const question of questions) {
      if (question.type !== 'choice' && question.type !== 'hints') continue
      expect(normalise(question.answer), question.key).not.toBe('')
      const accepted = [question.answer, ...(question.accept ?? [])]
      const wrong = question.type === 'choice' ? question.wrong : []
      for (const text of accepted) expect(judgeTyped(text, accepted, wrong)).toBe('right')
      for (const text of wrong) {
        expect(judgeTyped(text, accepted, wrong), `${question.key}: ${text}`).toBe('wrong')
      }
    }
  })
})

it('[PACK-11] have a full round of estimates and of timelines in five themes, geek culture among them', () => {
  const { library } = loadLibrary([own])
  for (const lang of ['fr', 'en']) {
    const questions = library.packs.flatMap((pack) => pack.questions[lang] ?? [])
    for (const [type, count] of [
      ['estimate', rules.kinds.estimate.questions],
      ['order', rules.kinds.timeline.questions],
    ] as const) {
      const of = questions.filter((entry) => entry.type === type && entry.difficulty <= 3)
      const themes = [...new Set(of.map(({ theme }) => theme))]
      const full = themes.filter((id) => of.filter(({ theme }) => theme === id).length >= count)
      expect(full.length, `${lang} ${type}`).toBeGreaterThanOrEqual(5)
      expect(full, `${lang} ${type}`).toContain('geek')
    }
  }
})

it('[PACK-16] have a full round of Pokémon riddles in every difficulty', () => {
  const { library } = loadLibrary([own])
  const packs = library.packs.map(({ name }) => name)
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const settings = { lang: 'fr', difficulty, packs, themes: ['pokemon'] } as Settings
    const drawn = library.available(settings, 'risk', new Set())
    expect(drawn.length, difficulty).toBeGreaterThanOrEqual(rules.kinds.risk.questions)
  }
  const riddles = library.packs.flatMap((pack) => pack.questions['fr'] ?? [])
  const answers = riddles.flatMap((q) => (q.theme === 'pokemon' && q.type === 'choice' ? q.answer : []))
  expect(new Set(answers).size).toBe(answers.length)
})

it('[PACK-22] have a full round of each kind of video in every difficulty', () => {
  const { library } = loadLibrary([own])
  const packs = library.packs.map(({ name }) => name)
  const themes = library.themes.map(({ id }) => id)
  for (const lang of ['fr', 'en'])
    for (const difficulty of ['easy', 'normal', 'hard'])
      for (const kind of ['film', 'year', 'witness'] as const) {
        const settings = { lang, difficulty, packs, themes } as Settings
        const drawn = library.available(settings, kind, new Set())
        expect(drawn.length, `${lang} ${difficulty} ${kind}`).toBeGreaterThanOrEqual(rules.kinds[kind].questions)
      }
})

it('[PACK-23] have every kind of round without media in each theme of nature, sciences and mysteries', () => {
  const { library } = loadLibrary([own])
  const packs = library.packs.map(({ name }) => name)
  const all = library.packs.flatMap((pack) => pack.questions['fr'] ?? [])
  for (const theme of ['animals', 'nature', 'biology', 'astronomy', 'science', 'conspiracy', 'warhammer']) {
    const settings = { lang: 'fr', difficulty: 'normal', packs, themes: [theme] } as Settings
    for (const kind of ['risk', 'truefalse', 'hints', 'estimate'] as const) {
      const { length } = library.available(settings, kind, new Set())
      expect(length, `${theme} ${kind}`).toBeGreaterThanOrEqual(rules.kinds[kind].questions)
    }
    for (const kind of ['timeline', 'list', 'pair', 'chain'] as const) {
      expect(library.available(settings, kind, new Set()).length, `${theme} ${kind}`).toBeGreaterThan(0)
    }
    const own = all.filter((one) => one.theme === theme)
    const subs = new Set(own.map((one) => library.subOf('fr', one)))
    subs.delete('rest')
    expect(subs.size, theme).toBeGreaterThanOrEqual(3)
    const statements = own.flatMap((one) => (one.type === 'truefalse' ? normalise(one.text) : []))
    expect(new Set(statements).size, theme).toBe(statements.length)
  }
})

it('[PACK-24] have two decades, with eight sub-themes and full rounds in every difficulty', () => {
  const { library } = loadLibrary([own])
  const packs = library.packs.map(({ name }) => name)
  const subs = ['adverts', 'brands', 'films', 'games', 'logos', 'series', 'toys', 'video-games']
  const written = ['risk', 'truefalse', 'hints', 'estimate', 'timeline'] as const
  for (const theme of ['nineties', 'two-thousands']) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      const settings = { lang: 'fr', difficulty, packs, themes: [theme] } as Settings
      for (const kind of [...written, 'picture'] as const) {
        const { length } = library.available(settings, kind, new Set())
        expect(length, `${theme} ${difficulty} ${kind}`).toBeGreaterThanOrEqual(rules.kinds[kind].questions)
      }
    }
    const questions = library.packs.flatMap((pack) => pack.questions['fr'] ?? []).filter((one) => one.theme === theme)
    const bySub = Map.groupBy(questions, (one) => library.subOf('fr', one))
    expect([...bySub.keys()].toSorted(), theme).toEqual(subs)
    for (const [sub, list] of bySub) {
      expect(list.length, `${theme}/${sub}`).toBeGreaterThanOrEqual(20)
      const types = ['choice', 'estimate', 'hints', 'order', 'truefalse', ...(sub === 'logos' ? ['picture'] : [])]
      expect([...new Set(list.map(({ type }) => type))].toSorted(), `${theme}/${sub}`).toEqual(types.toSorted())
    }
  }
})

it('[PACK-25] have a Warcraft sub-theme, and statements of Le Tunnel about half true, each with its video', () => {
  const { library } = loadLibrary([own])
  const packs = library.packs.map(({ name }) => name)
  const games = library.packs.flatMap((pack) => pack.questions['fr'] ?? []).filter((one) => one.theme === 'video-games')
  const subs = [...new Set(games.map((one) => library.subOf('fr', one)!))]
  expect(subs).toEqual(expect.arrayContaining(['blizzard', 'warcraft']))
  const warcraft = games.filter((one) => library.subOf('fr', one) === 'warcraft')
  expect(warcraft.length).toBeGreaterThanOrEqual(20)
  const without = subs.filter((sub) => sub !== 'warcraft').map((sub) => `video-games/${sub}`)
  const settings = { lang: 'fr', difficulty: 'normal', packs, themes: ['video-games'], without } as Settings
  for (const kind of ['risk', 'truefalse'] as const) {
    const { length } = library.available(settings, kind, new Set())
    expect(length, kind).toBeGreaterThanOrEqual(rules.kinds[kind].questions)
  }

  const show = library.packs.find(({ name }) => name === 'le-tunnel')!.questions['fr']!
  const { questions } = JSON.parse(readFileSync(join(own, 'le-tunnel/questions.fr.json'), 'utf8'))
  expect(questions).toHaveLength(show.length)
  for (const { id, source } of questions as { id: string; source?: string }[]) {
    expect(source, id).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/)
    // The episode of the show about Warcraft.
    if (!source!.includes('G-w5Zr0Lfks')) continue
    const question = library.get('fr', `le-tunnel/${id}`)!
    expect(question.theme, id).toBe('video-games')
    if (question.type !== 'pair') expect(library.subOf('fr', question), id).toBe('warcraft')
  }
  const share = (list: Question[]) => list.filter((one) => one.type === 'truefalse' && one.answer).length / list.length
  const statements = show.filter(({ type }) => type === 'truefalse')
  expect(statements.filter(({ explanation }) => !explanation).map(({ key }) => key)).toEqual([])
  expect(share(statements)).toBeGreaterThanOrEqual(0.45)
  expect(share(statements)).toBeLessThanOrEqual(0.55)
  for (const [level, list] of Map.groupBy(statements, ({ difficulty }) => difficulty)) {
    expect(share(list), `level ${level}`).toBeGreaterThanOrEqual(0.35)
    expect(share(list), `level ${level}`).toBeLessThanOrEqual(0.65)
  }
})

describe('the questions made from Wikidata', () => {
  const { library } = loadLibrary([own])
  const pack = library.packs.find(({ name }) => name === 'wikidata')!
  const statements = (lang: string, theme: string) =>
    pack.questions[lang]!.filter((entry) => entry.type === 'truefalse' && entry.theme === theme)
  const share = (list: Question[]) => list.filter((one) => one.type === 'truefalse' && one.answer).length / list.length
  const choice = (lang: string, id: string) => {
    const found = library.get(lang, `wikidata/wd-capital-${id}`)
    if (found?.type !== 'choice') throw new Error(id)
    return found.wrong
  }

  it('[PACK-18] have 250 true or false of geography, from ten templates, half of them true', () => {
    for (const lang of ['fr', 'en']) {
      const list = statements(lang, 'geography')
      expect(list.length, lang).toBeGreaterThanOrEqual(250)
      expect(share(list), lang).toBeGreaterThanOrEqual(0.45)
      expect(share(list), lang).toBeLessThanOrEqual(0.55)
      const templates = Map.groupBy(list, templateOf)
      expect(templates.size, lang).toBeGreaterThanOrEqual(10)
      for (const [name, own] of templates) {
        expect(own.length, `${lang} ${name}`).toBeLessThanOrEqual(list.length / 4)
        expect(share(own), `${lang} ${name}`).toBeGreaterThanOrEqual(0.35)
        expect(share(own), `${lang} ${name}`).toBeLessThanOrEqual(0.65)
      }
      expect(new Set(list.map(({ text }) => normalise(text))).size, lang).toBe(list.length)
      for (const { text } of list) expect(text).not.toMatch(/undefined| (de|à) les? |\bque [AEIOUÉ]/)
    }
  })

  it('[PACK-19] offer countries nearby as wrong choices of a capital', () => {
    // Wellington, then Tbilisi.
    const oceania = ['Australia', 'Vanuatu', 'Solomon Islands', 'Fiji', 'Samoa', 'Tonga', 'Papua New Guinea', 'Tuvalu']
    const caucasus = ['Armenia', 'Azerbaijan', 'Russia', 'Turkey', 'Iran', 'Iraq', 'Syria']
    expect(oceania).toEqual(expect.arrayContaining(choice('en', 'Q664')))
    expect(caucasus).toEqual(expect.arrayContaining(choice('en', 'Q230')))
  })

  it('[PACK-20] do not show the right choice by its length', () => {
    for (const lang of ['fr', 'en']) {
      const list = pack.questions[lang]!.filter((entry) => entry.type === 'choice')
      const long = list.filter(({ answer, wrong }) => answer.length > 1.6 * Math.max(...wrong.map((one) => one.length)))
      expect(long.length / list.length, lang).toBeLessThanOrEqual(0.02)
    }
  })

  it('[PACK-21] have true or false in eleven other themes, of two templates in most', () => {
    const two = ['science', 'history', 'books', 'screen', 'music', 'geek', 'technology']
    const one = ['video-games', 'myths', 'people', 'sport']
    for (const lang of ['fr', 'en']) {
      for (const theme of [...two, ...one]) {
        const templates = new Set(statements(lang, theme).map(templateOf))
        expect(templates.size, `${lang} ${theme}`).toBeGreaterThanOrEqual(two.includes(theme) ? 2 : 1)
      }
    }
  })
})

describe('a broken pack', () => {
  it('loses its bad questions, not the good ones', () => {
    const folder = mkdtempSync(join(tmpdir(), 'packs-'))
    const pack = join(folder, 'mine')
    mkdirSync(pack)
    writeFileSync(join(folder, 'themes.json'), '[{"id":"x","fr":"X","en":"X"}]')
    writeFileSync(join(pack, 'pack.json'), '{"title":"T","author":"A","licence":"0BSD"}')
    const good = {
      id: 'a',
      type: 'truefalse',
      theme: 'x',
      difficulty: 1,
      text: 'T',
      status: 'unverified',
      answer: true,
    }
    writeFileSync(
      join(pack, 'questions.fr.json'),
      JSON.stringify({
        questions: [
          good,
          good,
          { ...good, id: 'b', answer: 'yes' },
          { ...good, id: 'c', theme: 'y' },
          { ...good, id: 'd', type: 'other' },
        ],
      }),
    )
    mkdirSync(join(folder, 'empty'))
    writeFileSync(join(folder, 'other.zip'), '')
    const { library, problems } = loadLibrary([folder, join(folder, 'missing')])
    expect(library.packs[0]!.questions['fr']!.map(({ key }) => key)).toEqual(['mine/a'])
    expect(problems).toHaveLength(6)
  })
})

type Fields = Record<string, unknown>
const base = { theme: 'one', difficulty: 1, text: 'T', status: 'unverified' }
const five = ['1', '2', '3', '4', '5'].map((n) => ({ label: `Item ${n}`, value: `${n} m` }))
const twice = (over: Fields) => five.map((item, i) => (i === 4 ? { ...item, ...over } : item))
const make = {
  choice: (id: string, over: Fields = {}): Fields => ({
    ...base,
    id,
    type: 'choice',
    answer: 'Danube',
    wrong: ['Rhin', 'Elbe', 'Oder'],
    ...over,
  }),
  truefalse: (id: string, over: Fields = {}): Fields => ({
    ...base,
    id,
    type: 'truefalse',
    answer: true,
    ...over,
  }),
  hints: (id: string, over: Fields = {}): Fields => ({
    ...base,
    id,
    type: 'hints',
    answer: 'Napoléon',
    hints: ['1', '2', '3', '4'],
    ...over,
  }),
  estimate: (over: Fields = {}): Fields => ({ ...base, id: 'a', type: 'estimate', answer: 8849, ...over }),
  order: (over: Fields = {}): Fields => ({
    ...base,
    id: 'a',
    type: 'order',
    direction: 'Du plus petit au plus grand',
    items: five,
    ...over,
  }),
}
const themes = ['one', 'two', 'three', 'off']

/** Writes a pack named "mine" with these questions, by language, and loads it. */
function load(questions: Record<string, Fields[]>) {
  const folder = mkdtempSync(join(tmpdir(), 'packs-'))
  mkdirSync(join(folder, 'mine'))
  const write = (path: string, content: unknown) =>
    writeFileSync(join(folder, path), JSON.stringify(content))
  write('themes.json', themes.map((id) => ({ id, fr: id, en: id })))
  write('mine/pack.json', { title: 'T', author: 'A', licence: '0BSD' })
  for (const [lang, list] of Object.entries(questions)) {
    write(`mine/questions.${lang}.json`, { questions: list })
  }
  return loadLibrary([folder])
}

describe('a question of a pack', () => {
  it.each<[string, Fields, boolean]>([
    ['a text of 140 characters', make.choice('a', { text: 'é'.repeat(140) }), true],
    ['a text of 141 characters', make.choice('a', { text: 'é'.repeat(141) }), false],
    ['an explanation of 200', make.choice('a', { explanation: 'é'.repeat(200) }), true],
    ['an explanation of 201', make.choice('a', { explanation: 'é'.repeat(201) }), false],
    ['difficulty 0', make.choice('a', { difficulty: 0 }), false],
    ['difficulty 1', make.choice('a', { difficulty: 1 }), true],
    ['difficulty 5', make.choice('a', { difficulty: 5 }), true],
    ['difficulty 6', make.choice('a', { difficulty: 6 }), false],
    ['an unknown status', make.choice('a', { status: 'perfect' }), false],
    ['no identifier', make.choice('a', { id: undefined }), false],
    ['two wrong choices', make.choice('a', { wrong: ['Rhin', 'Elbe'] }), false],
    ['four hints', make.hints('a'), true],
    ['three hints', make.hints('a', { hints: ['1', '2', '3'] }), false],
    ['true as the answer of a truefalse', make.truefalse('a'), true],
    ['a text as the answer of a truefalse', make.truefalse('a', { answer: 'true' }), false],
  ])('[PACK-02] with %s: accepted or refused', (_, question, accepted) => {
    const { library, problems } = load({ fr: [question] })
    expect(library.packs[0]!.questions['fr']).toHaveLength(accepted ? 1 : 0)
    expect(problems).toHaveLength(accepted ? 0 : 1)
  })
})

describe('an estimate or a timeline of a pack', () => {
  it.each<[string, Fields, boolean]>([
    ['an estimate', make.estimate(), true],
    ['an estimate with everything', make.estimate({ unit: 'm', tolerance: 5, clue: 'C' }), true],
    ['an answer of 0', make.estimate({ answer: 0 }), false],
    ['a text as answer', make.estimate({ answer: '8849' }), false],
    ['a tolerance of 0', make.estimate({ tolerance: 0 }), false],
    ['a timeline', make.order(), true],
    ['four items', make.order({ items: five.slice(1) }), false],
    ['the same value twice', make.order({ items: twice({ value: '1 m' }) }), false],
    ['the same label twice', make.order({ items: twice({ label: 'Item 1' }) }), false],
    ['no direction', make.order({ direction: undefined }), false],
  ])('[PACK-10] %s: accepted or refused', (_, question, accepted) => {
    const { library, problems } = load({ fr: [question] })
    expect(library.packs[0]!.questions['fr']).toHaveLength(accepted ? 1 : 0)
    expect(problems).toHaveLength(accepted ? 0 : 1)
  })
})

describe('the questions of a game', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** Plays a whole game and tells what the screens showed. */
  function draw(library: ReturnType<typeof load>['library'], settings: Partial<Settings>) {
    const table = lobby({
      library,
      settings: { packs: ['mine'], themes: ['one', 'two', 'three'], ...settings },
    })
    const seen = {
      keys: new Set<string>(),
      texts: new Set<string>(),
      kinds: new Set<string>(),
      themes: new Set<string>(),
    }
    browse(table, () => {
      const { round, question, nextKind, themeChoice } = table.game.hostView()
      seen.kinds.add(round!.kind)
      seen.themes.add(round!.theme!)
      if (nextKind) seen.kinds.add(nextKind)
      for (const theme of themeChoice?.options ?? []) seen.themes.add(theme)
      if (phase(table) !== 'question') return
      seen.keys.add(table.state.current!.key)
      seen.texts.add(question!.text)
    })
    return seen
  }
  /** `count` questions of each theme, made from their identifier and theme. */
  const each = (count: number, one: (id: string, theme: string) => Fields) =>
    themes.flatMap((theme) => Array.from({ length: count }, (_, i) => one(`${theme}-${i}`, theme)))

  it.each([
    ['easy', [1, 2]],
    ['normal', [1, 2, 3]],
    ['hard', [3, 4, 5]],
  ] as const)('[SETUP-05] in %s have levels %j', (difficulty, levels) => {
    const { library } = load({
      fr: [1, 2, 3, 4, 5].flatMap((level) =>
        each(4, (id, theme) => make.choice(`${level}-${id}`, { theme, difficulty: level })),
      ),
    })
    const { keys } = draw(library, { difficulty, rounds: 3 })
    const found = new Set([...keys].map((key) => library.get('fr', key)!.difficulty))
    expect([...found].toSorted()).toEqual(levels)
  })

  it('[SETUP-06] leave out what is switched off, and a kind without questions', () => {
    const { library, problems } = load({
      fr: [
        ...each(16, (id, theme) => make.choice(`c-${id}`, { theme })),
        ...each(20, (id, theme) => make.truefalse(`t-${id}`, { theme })),
        ...each(8, (id, theme) => make.hints(`h-${id}`, { theme, difficulty: 5 })),
      ],
    })
    expect(problems).toEqual([])
    for (let i = 0; i < 20; i++) {
      const seen = draw(library, { kinds: ['risk', 'hints'], difficulty: 'easy', rounds: 5 })
      expect([...seen.kinds]).toEqual(['risk'])
      expect([...seen.themes].toSorted()).toEqual(['one', 'three', 'two'])
    }
  })

  it('[PACK-04] are in the chosen language, whatever their status', () => {
    const list = (lang: string) =>
      ['unverified', 'checked', 'validated'].flatMap((status) =>
        each(1, (id, theme) =>
          make.choice(`${status}-${id}`, { theme, status, text: `${lang} ${status}` }),
        ),
      )
    const { library, problems } = load({ fr: list('fr'), en: list('en') })
    expect(problems).toEqual([])
    for (const lang of ['fr', 'en'] as const) {
      const { texts } = draw(library, { lang, rounds: 3 })
      const statuses = ['checked', 'unverified', 'validated']
      expect([...texts].toSorted()).toEqual(statuses.map((status) => `${lang} ${status}`))
    }
  })
})
