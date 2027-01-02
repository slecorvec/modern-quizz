import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Library } from '../server/library.ts'
import { loadLibrary, questionFault } from '../server/packs.ts'
import { allowedPicture, blurOf, hiddenShare, lightOf } from '../shared/pictures.ts'
import { mergeRules } from '../shared/rules.ts'
import { pictureValue } from '../shared/scoring.ts'
import { difficulties, langs, type Difficulty, type PictureQuestion, type Settings } from '../shared/types.ts'
import { ask, everyone, gain, give, nothing, pass, phase, score, setScore, started, typed, until, view, type Table } from './engine.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const names = ['Panda', 'Koala', 'Castor', 'Loutre', 'Zèbre', 'Girafe']
const picture = (theme: string, i: number, over: Partial<PictureQuestion> = {}): PictureQuestion => ({
  type: 'picture',
  key: `t/${theme}-${i}`,
  theme,
  difficulty: 1,
  text: 'What is it?',
  answer: names[i]!,
  url: `https://upload.wikimedia.org/${theme}/${i}.jpg`,
  credit: 'Ada, CC BY 4.0',
  ...over,
})
const six = (theme: string, over: Partial<PictureQuestion> = {}) => names.map((_, i) => picture(theme, i, over))
const libraryOf = (questions: PictureQuestion[]) => {
  const themes = [...new Set(questions.map(({ theme }) => theme))]
  return new Library(
    themes.map((id) => ({ id, fr: id, en: id })),
    [{ name: 't', title: 'T', author: 'A', licence: '0BSD', questions: { fr: questions } }],
  )
}
const pictures = (themes: string[], over: Partial<Settings> = {}) => ({ kinds: ['picture' as const], rounds: 1, themes, ...over })
const running = ({ state, game }: Table) => game['find'](state.current!.key) as PictureQuestion
const right = (table: Table) => typed(running(table).answer)(table)

describe('points', () => {
  it('[PICT-01] the value falls with time', () => {
    const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eva', 'Fay', 'Gus', 'Hal', 'Ida']
    const table = started({
      nicks,
      library: libraryOf(six('zoo')),
      settings: pictures(['zoo'], { rounds: 2, lastDouble: true, questions: { picture: 1 } }),
    })
    for (let i = 0; i < nicks.length; i++) setScore(table, i, 100)
    ask(
      table,
      [0, right, 0],
      [6, (t) => typed(running(t).answer.slice(0, -1))(t), 5],
      [7, typed('Rhinocéros'), 5],
      [8, nothing, 5],
      [1, right, 9.9],
      [2, right, 10],
      [3, right, 20],
      [4, right, 25],
      [5, right, 30],
    )
    expect(everyone(table, gain)).toEqual([100, 100, 70, 40, 10, 10, 75, 0, 0])
    expect(everyone(table, (t, i) => view(t, i).result!.bonus)).toEqual(Array(9).fill(0))
    ask(table, [0, right, 12])
    expect(gain(table, 0)).toBe(140)
  })

  it('[PICT-02] the instants of the rules file', () => {
    const { picture: usual } = mergeRules({}).kinds
    expect(usual).toEqual({ questions: 4, limit: 30, points: [100, 70, 40, 10], at: [0, 10, 20, 25] })
    const stretched = mergeRules({ kinds: { picture: { limit: 60 } } })
    expect(stretched.kinds.picture.at).toEqual([0, 20, 40, 50])
    expect([0, 19.9, 20, 40, 50, 60].map((at) => pictureValue(stretched, at))).toEqual([100, 100, 70, 40, 10, 10])
    for (const at of [[1, 10, 20, 25], [0, 20, 10, 25], [0, 10, 20, 30]]) {
      expect(() => mergeRules({ kinds: { picture: { at } } })).toThrow(/rules\.kinds\.picture\.at/)
    }
  })

  it('[PICT-03] in a team', () => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1], Blues: [2, 3] },
      library: libraryOf(six('zoo')),
      settings: pictures(['zoo']),
    })
    setScore(table, 0, 100)
    setScore(table, 2, 100)
    ask(table, [0, right, 5], [1, typed('Rhinocéros'), 6], [2, typed('Baleine'), 6], [3, typed('Autruche'), 7])
    expect([gain(table, 0), gain(table, 2)]).toEqual([75, 0])
  })

  it('[PICT-04] one answer, typed', () => {
    const table = started({ library: libraryOf(six('zoo')), settings: pictures(['zoo']) })
    until(table, 'question')
    for (const bad of [() => ({ mode: 'two' as const, choice: 0 }), () => ({ mode: 'four' as const, choice: 0 }), typed(' ')]) {
      give(table, 0, bad, 0)
      expect(view(table, 0).answer).toBeNull()
    }
    give(table, 0, typed('Baleine'), 0)
    give(table, 0, right, 0)
    expect(view(table, 0).answer).toEqual({ mode: 'typed', text: 'Baleine' })
  })
})

describe('the picture', () => {
  it('[PICT-05] its address is for the main screen alone, the answer for nobody', () => {
    const table = started({ library: libraryOf(six('zoo', { effect: 'silhouette' })), settings: pictures(['zoo']) })
    const seen = new Set<string>()
    for (let i = 0; i < 40 && phase(table) !== 'reveal'; i++) {
      const main = table.game.hostView()
      const { answer, url } = running(table)
      const phone = JSON.stringify([view(table, 0), table.events.prepare.mock.lastCall])
      expect(phone).not.toMatch(/https:|wikimedia|"picture":[^"]|silhouette|Ada|t\/zoo/)
      expect(phone).not.toContain(answer)
      expect(main.picture).toEqual({ id: table.state.current!.id, url, effect: 'silhouette' })
      expect(main.revealed).toBeNull()
      const told = JSON.stringify(main)
      expect(told).not.toMatch(/Ada|t\/zoo/)
      expect(told).not.toContain(answer)
      seen.add(phase(table))
      pass(table, 1)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['intro', 'reading', 'question']))
    until(table, 'reveal')
    const { id, key } = table.state.history[0]!
    const { answer, url } = table.game['find'](key) as PictureQuestion
    const main = table.game.hostView()
    expect(main.revealed).toEqual({ id, url, effect: 'silhouette' })
    expect(main.picture!.id).toBe(id! + 1)
    expect(main.solution).toEqual({ answer, credit: 'Ada, CC BY 4.0' })
    expect(view(table, 0).solution).toEqual({ answer, credit: 'Ada, CC BY 4.0' })
    expect(JSON.stringify(view(table, 0))).not.toMatch(/https:|wikimedia/)
  })

  it('[PICT-06] the question waits for it', () => {
    const table = started({ library: libraryOf([...six('zoo'), ...six('farm')]), settings: pictures(['zoo', 'farm'], { rounds: 2 }) })
    table.playsMusic = false
    until(table, 'loading')
    table.game.markReady(table.ids[0]!, table.state.current!.id)
    pass(table, 5)
    expect(phase(table)).toBe('loading')
    table.game.markTrack(table.state.current!.id, true)
    expect(phase(table)).toBe('reading')
    pass(table, 3)
    ask(table, [0, right, 1])
    expect(score(table, 0)).toBe(100)

    until(table, 'loading')
    const { theme, key } = running(table)
    const refuse = () => table.game.markTrack(table.state.current!.id, false)
    refuse()
    expect(phase(table)).toBe('loading')
    expect(running(table).key).not.toBe(key)
    expect(running(table).theme).toBe(theme)
    expect(new Set(table.state.round!.keys).size).toBe(table.state.round!.keys.length)
    refuse()
    refuse()
    expect(phase(table)).toBe('ranking')
    expect(score(table, 0)).toBe(100)

    until(table, 'loading')
    pass(table, 10.5)
    expect(table.game.hostView().paused).toEqual({ resumeAt: null, auto: true, music: true })
    table.game.markTrack(table.state.current!.id, true)
    expect(table.state.paused).toBeNull()
    until(table, 'reading')
  })

  it('[PICT-06] a silent phone does not hold a picture that came late', () => {
    const table = started({ library: libraryOf(six('zoo')), settings: pictures(['zoo']) })
    table.playsMusic = false
    until(table, 'loading')
    pass(table, 5)
    expect(phase(table)).toBe('loading')
    table.game.markTrack(table.state.current!.id, true)
    expect(phase(table)).toBe('reading')
  })

  it('[PICT-16] the journal says which one was shown or replaced', () => {
    const table = started({ library: libraryOf(six('zoo')), settings: pictures(['zoo']) })
    table.playsMusic = false
    until(table, 'loading')
    const { id, key } = table.state.current!
    table.game.markTrack(id, false)
    const next = table.state.current!
    table.game.markTrack(next.id, true)
    until(table, 'question')
    const lines = table.events.log.mock.calls
    const of = (name: string) => lines.filter(([event]) => event === name).map(([, fields]) => fields)
    expect(of('picture')).toEqual([{ question: id, key, ok: false }, { question: next.id, key: next.key, ok: true }])
    expect(of('replaced')).toEqual([{ question: id, key, by: next.key }])
    expect(of('question')).toMatchObject([{ question: next.id, key: next.key, kind: 'picture' }])
    until(table, 'reveal')
    pass(table, 25)
    expect(table.state.paused).not.toBeNull()
    expect(of('no-picture')).toHaveLength(1)
  })

  it('how much of it is hidden', () => {
    const times = [-1, 0, 10, 20, 25, 30, 40]
    const blurs = times.map((at) => blurOf(hiddenShare(at, 30)))
    expect(blurs[0]).toBe(blurs[1])
    expect(blurs[1]).toBeGreaterThanOrEqual(5)
    expect(blurs.slice(-2)).toEqual([0, 0])
    expect(blurs.toSorted((a, b) => b - a)).toEqual(blurs)
    const steps = times.map((at) => hiddenShare(at, 30, [0, 10, 20, 25]))
    expect(new Set(steps.slice(1)).size).toBe(4)
    expect(steps.at(-1)).toBeGreaterThan(0)
    expect([0, 24.9, 25, 27.5, 30].map((at) => lightOf(at, 30))).toEqual([0, 0, 0, 0.5, 1])
  })
})

describe('packs', () => {
  const base = { id: 'a', type: 'picture', theme: 'zoo', difficulty: 1, text: 'What?', status: 'checked', answer: 'Panda' }
  const online = 'https://upload.wikimedia.org/a.jpg'
  /** A folder of packs, whose pack `p` holds these questions, and what the server says of it. */
  const load = (questions: object[], posters?: boolean) => {
    const folder = mkdtempSync(join(tmpdir(), 'quiz-'))
    mkdirSync(join(folder, 'p', 'media'), { recursive: true })
    writeFileSync(join(folder, 'themes.json'), '[{"id":"zoo","fr":"Z","en":"Z"}]')
    writeFileSync(join(folder, 'p', 'pack.json'), '{"title":"P","author":"A","licence":"0BSD"}')
    writeFileSync(join(folder, 'p', 'media', 'panda.jpg'), 'panda')
    writeFileSync(join(folder, 'secret.jpg'), 'secret')
    const list = questions.map((one, i) => ({ ...base, id: `q${i}`, ...one }))
    writeFileSync(join(folder, 'p', 'questions.fr.json'), JSON.stringify({ questions: list }))
    const { library, problems } = loadLibrary([folder], undefined, posters)
    return { folder, library, problems, ids: library.packs[0]!.questions['fr']!.map(({ key }) => key) }
  }

  it('[PICT-07] one source, on an allowed site', () => {
    const good = [{ url: online, effect: 'silhouette' }, { file: 'panda.jpg', credit: 'Ada, CC0' }, { tmdb: 603 }]
    const bad = [
      { url: 'http://upload.wikimedia.org/a.jpg' },
      { url: 'https://example.org/a.jpg' },
      { url: 'https://upload.wikimedia.org.example.org/a.jpg' },
      { url: 'https://ada:key@upload.wikimedia.org/a.jpg' },
      { url: 'https://upload.wikimedia.org:8443/a.jpg' },
      { url: 'a.jpg' },
      { file: 'koala.jpg', credit: 'Ada, CC0' },
      { file: 'panda.jpg' },
      { file: '../../secret.jpg', credit: 'Ada, CC0' },
      { url: online, tmdb: 603 },
      { url: online, file: 'panda.jpg', credit: 'Ada, CC0' },
      {},
      { url: online, effect: 'zoom' },
      { tmdb: '603' },
    ]
    const { folder, library, problems, ids } = load([...good, ...bad], true)
    expect(ids).toEqual(['p/q0', 'p/q1', 'p/q2'])
    expect(problems.map((problem) => /\[(\d+)\]/.exec(problem)![1])).toEqual(bad.map((_, i) => String(i + 3)))
    expect(library.file('fr', 'p/q1')).toBe(join(folder, 'p', 'media', 'panda.jpg'))
    expect(library.file('fr', 'p/q0')).toBeNull()
  })

  it('[PICT-08] no question on a poster without a key', () => {
    const questions = [{ url: online }, { tmdb: 603 }]
    expect(load(questions)).toMatchObject({ problems: [], ids: ['p/q0'] })
    expect(load(questions, true)).toMatchObject({ problems: [], ids: ['p/q0', 'p/q1'] })
  })
})

describe('the pack of the repository', () => {
  const folder = new URL('../packs', import.meta.url).pathname
  const load = (posters: boolean) => loadLibrary([folder], undefined, posters)
  const subjects = {
    people: /^Q\d+-person$/,
    paintings: /-painting$/,
    monuments: /-monument$/,
    animals: /-animal$/,
    dishes: /-dish$/,
    films: /-film$/,
    games: /-game$/,
    pokemon: /-pokemon$/,
  }

  it('[PICT-17] enough of each subject, credited, in both languages', () => {
    const { library, problems } = load(true)
    expect(problems).toEqual([])
    const pack = library.packs.find(({ name }) => name === 'pictures')!
    expect(pack.licence).toBe('CC0-1.0')
    for (const lang of langs) {
      const questions = pack.questions[lang] as PictureQuestion[]
      for (const [subject, name] of Object.entries(subjects)) {
        const own = questions.filter(({ key }) => name.test(key.replace('pictures/', '')))
        expect(own.length, `${lang} ${subject}`).toBeGreaterThanOrEqual(60)
        expect(new Set(own.map(({ answer }) => answer.toLowerCase())).size, `${lang} ${subject}`).toBe(own.length)
      }
      for (const question of questions) {
        expect(questionFault({ ...question, id: 'x', key: undefined })).toBeDefined()
        expect(question.type).toBe('picture')
        expect(question.file, question.key).toBeUndefined()
        if (question.url) expect(allowedPicture(question.url), question.key).toBe(true)
        if (question.url?.includes('wikimedia')) expect(question.credit, question.key).toMatch(/Commons/)
      }
      const generation = (one: PictureQuestion) => Number(/\d/.exec(one.subtheme ?? '')?.[0])
      const pokemon = questions.filter(({ theme }) => theme === 'pokemon')
      expect(new Set(pokemon.map(generation))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]))
      for (const first of pokemon) {
        for (const later of pokemon) {
          if (generation(first) < generation(later)) expect(first.difficulty).toBeLessThanOrEqual(later.difficulty)
        }
      }
    }
  })

  it('[PICT-20] no picture on which the answer was read, nor its return with an import', () => {
    const ids = [
      ...['Q160236-monument', 'Q127429-monument', 'Q13205-monument', 'Q7604504-monument'],
      ...['Q160112-monument', 'Q636537-painting', 'Q890678-painting', 'Q674846-painting'],
      ...['Q3869871-painting', 'Q192783-dish', 'Q212193-dish', 'Q208729-dish', 'Q6584-dish'],
      ...['Q215707-dish', 'Q1615-person', 'Q1189-person'],
    ]
    const { skip } = JSON.parse(readFileSync(join(folder, 'pictures', 'pack.json'), 'utf8')) as { skip: string[] }
    expect(skip).toEqual(expect.arrayContaining(ids))
    const { questions } = load(true).library.packs.find(({ name }) => name === 'pictures')!
    const keys = Object.values(questions).flatMap((list) => list.map(({ key }) => key))
    expect(keys.length).toBeGreaterThan(0)
    for (const id of ids) expect(keys).not.toContain(`pictures/${id}`)
  })
  it('[PICT-23] the logos of the decades are never clear before the reveal', () => {
    const { questions } = load(true).library.packs.find(({ name }) => name === 'decades')!
    const logos = questions['fr']!.filter((question) => question.type === 'picture')
    expect(logos.length).toBeGreaterThanOrEqual(24)
    for (const logo of logos) expect(logo, logo.key).toMatchObject({ subtheme: 'Logos', effect: 'brand' })
  })

  it('[PICT-17] a full round in each difficulty without a key', () => {
    const { library } = load(false)
    for (const lang of langs) {
      for (const difficulty of Object.keys(difficulties) as Difficulty[]) {
        const themes = library.themes.map(({ id }) => id)
        const settings: Settings = {
          ...{ lang, difficulty, rounds: 1, kinds: ['picture'], themes, packs: ['pictures'] },
          ...{ lastDouble: false, teams: false, actions: false },
        }
        const found = library.available(settings, 'picture', new Set())
        expect(found.length, `${lang} ${difficulty}`).toBeGreaterThanOrEqual(60)
        expect(found.every((one) => (one as PictureQuestion).tmdb === undefined)).toBe(true)
      }
    }
  })
})
