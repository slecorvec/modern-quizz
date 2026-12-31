import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Library } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { allowedPicture, logoBlurOf } from '../shared/pictures.ts'
import { defaultRules } from '../shared/rules.ts'
import { normalise } from '../shared/typed.ts'
import {
  difficulties,
  isSound,
  langs,
  type AudioQuestion,
  type Clue,
  type Difficulty,
  type GameQuestion,
  type Question,
  type Settings,
} from '../shared/types.ts'
import { ask, browse, everyone, four, gain, lobby, pass, phase, score, setScore, started, typed, until, view, type Table } from './engine.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const steam = 'https://shared.akamai.steamstatic.com'
const names = ['Portal', 'Rust', 'Limbo', 'Celeste', 'Hades', 'Fez', 'Spore', 'Braid']
const base = (key: string) => ({ key: `t/${key}`, theme: 'play', difficulty: 1, text: 'Which one?' })
/** The clue `shows` of the game `i`. */
const clue = (i: number, shows: Clue, over: Partial<GameQuestion> = {}): GameQuestion => ({
  ...base(`${shows}-${i}`),
  type: 'game',
  shows,
  answer: names[i]!,
  ...(isSound(shows) ? { deezer: 7000 + i } : { url: `${steam}/${shows}/${i}.jpg`, credit: 'Ada, CC0' }),
  ...over,
})
const each = (shows: Clue, count = names.length) => names.slice(0, count).map((_, i) => clue(i, shows))
/** With a song, a film and a hidden picture of the same theme, which must never come. */
const others: Question[] = [
  { ...base('song'), type: 'audio', answer: 'A song', artist: 'Someone', deezer: 1 },
  { ...base('film'), type: 'clip', answer: 'A film', youtube: 'abcdefghijk' },
  { ...base('picture'), type: 'picture', answer: 'A picture', url: `${steam}/a.jpg` },
]
const libraryOf = (questions: Question[]) =>
  new Library(
    [{ id: 'play', fr: 'Jeux', en: 'Games' }],
    [{ name: 't', title: 'T', author: 'A', licence: '0BSD', questions: { fr: [...others, ...questions] } }],
  )
const only = (over: Partial<Settings> = {}): Partial<Settings> => ({ kinds: ['videogame'], rounds: 1, themes: ['play'], ...over })
const running = ({ state, game }: Table) => game['find'](state.current!.key) as GameQuestion
const title = (table: Table) => typed(running(table).answer)(table)
const right = (table: Table) => four(running(table).answer)(table)
const wrong = (table: Table) => {
  const at = table.state.current!.deal!.choices.indexOf(running(table).answer)
  return { mode: 'four' as const, choice: (at + 1) % 4 }
}

describe('which video game', () => {
  it('[GAME-01] four choices, and a free answer', () => {
    const table = started({ nicks: ['Ana', 'Bob', 'Cleo', 'Dan', 'Eva'], library: libraryOf(each('logo')), settings: only() })
    for (let i = 0; i < 5; i++) setScore(table, i, 100)
    ask(table, [0, right, 2], [1, wrong, 2], [2, title, 2], [3, typed('Nothing like it'), 2])
    expect(everyone(table, gain)).toEqual([150, -25, 225, -25, 0])
  })

  it.each(['screenshot', 'artwork', 'logo', 'music', 'sound'] as const)('[GAME-02] nothing tells the game before the reveal: %s', (shows) => {
    const table = started({ library: libraryOf(each(shows)), settings: only() })
    const seen = new Set<string>()
    for (let i = 0; i < 300 && phase(table) !== 'reveal'; i++) {
      const [phone, main] = [view(table, 0), table.game.hostView()]
      const told = JSON.stringify([phone, table.events.prepare.mock.lastCall])
      // Alone: the time of day, in milliseconds, can hold the same four digits.
      expect(told).not.toMatch(/https:|steam|(?<!\d)700\d(?!\d)|"track"|Ada|t\/(logo|music|sound|screenshot|artwork)/)
      expect([phone.solution, main.solution, main.spread]).toEqual([null, null, null])
      expect(main.question?.choices).toBeUndefined()
      expect(JSON.stringify(main)).not.toContain('Ada')
      if (phone.question) {
        expect(Object.keys(phone.question).toSorted()).toEqual(['choices', 'id', 'kind', 'limit', 'shows', 'text', 'theme'])
        expect(phone.question.choices).toHaveLength(4)
      }
      if (table.state.current) {
        const { id } = table.state.current
        const { url, deezer } = running(table)
        const sound = isSound(shows)
        expect(main.track).toEqual(sound ? { id, from: 'deezer', ref: String(deezer), start: null } : null)
        const effect = shows === 'logo' ? 'logo' : 'none'
        expect(main.picture).toEqual(sound ? null : { id, url, effect })
      }
      seen.add(phase(table))
      pass(table, 1)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['intro', 'reading', 'question']))
    const { answer } = table.game['find'](table.state.history[0]!.key) as GameQuestion
    const main = table.game.hostView()
    expect(main.question!.choices).toContain(answer)
    for (const { solution } of [main, view(table, 0)]) {
      expect(solution).toMatchObject({ answer, ...(!isSound(shows) && { credit: 'Ada, CC0' }) })
    }
    expect(main.revealed === null).toBe(isSound(shows))
  })

  it('[GAME-03] four different games, and no game twice', () => {
    // The first game under its three clues, the second under two names.
    const questions = [
      ...each('screenshot').map((one, i) => (i === 1 ? { ...one, accept: ['Rouille'] } : one)),
      clue(0, 'logo'),
      clue(0, 'music'),
      clue(1, 'logo', { answer: 'Rouille' }),
    ]
    const firsts = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const table = lobby({ library: libraryOf(questions), settings: only({ rounds: 4, questions: { videogame: 3 } }) })
      const played: string[] = []
      browse(table, () => {
        if (phase(table) !== 'question') return
        const { answer, key, shows } = running(table)
        if (answer === names[0]) firsts.add(shows)
        if (table.state.history.every((asked) => asked.key !== key)) played.push(answer === 'Rouille' ? 'Rust' : answer)
        const { choices } = table.state.current!.deal!
        expect(new Set(choices).size).toBe(4)
        expect(choices).toContain(answer)
        for (const choice of choices) expect([...names, 'Rouille']).toContain(choice)
        expect(choices.filter((choice) => /Rust|Rouille/.test(choice)).length).toBeLessThan(2)
      })
      expect(new Set(played)).toEqual(new Set(names))
      expect(new Set(table.state.history.map(({ key }) => key)).size).toBe(names.length)
      table.game.dispose()
    }
    expect(firsts).toEqual(new Set(['screenshot', 'logo', 'music']))
  })

  it.each(['screenshot', 'music'] as const)('[GAME-04] a %s that cannot be loaded is replaced', (shows) => {
    const table = started({ library: libraryOf(each(shows)), settings: only() })
    table.playsMusic = false
    until(table, 'loading')
    const { key } = running(table)
    const refuse = () => table.game.markTrack(table.state.current!.id, false)
    refuse()
    expect(phase(table)).toBe('loading')
    expect(running(table).key).not.toBe(key)
    expect(running(table).type).toBe('game')
    refuse()
    refuse()
    expect(phase(table)).not.toBe('loading')
    expect(score(table, 0)).toBe(0)
  })

  it('[GAME-05] one source, that suits the clue', () => {
    const folder = mkdtempSync(join(tmpdir(), 'games-'))
    mkdirSync(join(folder, 'p', 'media'), { recursive: true })
    for (const file of ['a.png', 'a.mp3']) writeFileSync(join(folder, 'p', 'media', file), 'x')
    writeFileSync(join(folder, 'themes.json'), '[{"id":"play","fr":"J","en":"G"}]')
    writeFileSync(join(folder, 'p', 'pack.json'), '{"title":"P","author":"A","licence":"0BSD"}')
    const url = `${steam}/a.jpg`
    const good = [
      { shows: 'screenshot', url },
      { shows: 'logo', file: 'a.png', credit: 'Ada, CC0' },
      { shows: 'music', deezer: 12 },
      { shows: 'sound', media: 'a.mp3' },
    ]
    const bad = [
      { shows: 'logo', deezer: 12 },
      { shows: 'music', url },
      { shows: 'artwork' },
      { shows: 'sound' },
      { shows: 'logo', url, file: 'a.png', credit: 'Ada, CC0' },
      { shows: 'music', deezer: 12, media: 'a.mp3' },
      { shows: 'smell', url },
      { url },
      { shows: 'logo', url: 'https://example.org/a.jpg' },
      { shows: 'logo', file: 'a.png' },
    ]
    const questions = [...good, ...bad].map((own, i) => ({
      ...{ id: `q${i}`, type: 'game', theme: 'play', difficulty: 1, text: 'Which one?', status: 'checked', answer: `Game ${i}` },
      ...own,
    }))
    writeFileSync(join(folder, 'p', 'questions.fr.json'), JSON.stringify({ questions }))
    const { library, problems } = loadLibrary([folder])
    expect(library.packs[0]!.questions['fr']!.map(({ key }) => key)).toEqual(good.map((_, i) => `p/q${i}`))
    expect(problems.map((problem) => /\[(\d+)\]/.exec(problem)?.[1])).toEqual(bad.map((_, i) => String(i + good.length)))
    expect(library.file('fr', 'p/q1')).toBe(join(folder, 'p', 'media', 'a.png'))
    expect(library.file('fr', 'p/q3')).toBe(join(folder, 'p', 'media', 'a.mp3'))
  })

  it('[GAME-07] a logo is never clear enough to be read', () => {
    const blurs = [1, 0.75, 0.5, 0.25, 0].map(logoBlurOf)
    expect(blurs).toEqual(blurs.toSorted((a, b) => b - a))
    expect(blurs.at(-1)).toBe(4)
  })
})

describe('the pack of the repository', () => {
  const { library, problems } = loadLibrary([new URL('../packs', import.meta.url).pathname])
  const of = (name: string, lang: string) => library.packs.find((pack) => pack.name === name)!.questions[lang]!

  it('[GAME-06] enough of each clue, in both languages', () => {
    expect(problems).toEqual([])
    const blind = new Set(langs.flatMap((lang) => (of('deezer', lang) as AudioQuestion[]).map(({ deezer }) => deezer)))
    const [fr, en] = langs.map((lang) => of('which-game', lang) as GameQuestion[])
    expect(fr!.map(({ key }) => key)).toEqual(en!.map(({ key }) => key))
    for (const questions of [fr!, en!]) {
      const count = (shows: Clue) => questions.filter((one) => one.shows === shows).length
      expect(count('screenshot')).toBeGreaterThanOrEqual(100)
      for (const shows of ['artwork', 'logo', 'music'] as const) expect(count(shows), shows).toBeGreaterThanOrEqual(40)
      expect(new Set(questions.map(({ shows, answer }) => `${shows} ${normalise(answer)}`)).size).toBe(questions.length)
      expect(new Set(questions.map(({ url, deezer }) => url ?? deezer)).size).toBe(questions.length)
      for (const { key, url, deezer, file, media, answer } of questions) {
        expect([file, media], key).toEqual([undefined, undefined])
        expect(answer.length, key).toBeLessThanOrEqual(40)
        if (url) expect(allowedPicture(url), key).toBe(true)
        else expect(blind.has(deezer), key).toBe(false)
      }
    }
  })

  it('[GAME-06] a full round in each difficulty', () => {
    for (const lang of langs) {
      for (const difficulty of Object.keys(difficulties) as Difficulty[]) {
        const settings: Settings = {
          ...{ lang, difficulty, rounds: 1, kinds: ['videogame'], themes: ['video-games'], packs: ['which-game'] },
          ...{ lastDouble: false, teams: false, actions: false },
        }
        const found = library.available(settings, 'videogame', new Set())
        const games = new Set(found.map((one) => normalise((one as GameQuestion).answer)))
        expect(games.size, `${lang} ${difficulty}`).toBeGreaterThanOrEqual(defaultRules.kinds.videogame.questions)
      }
    }
  })
})
