import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { miniKey } from '../shared/minigames.ts'
import { sizesFor } from '../shared/plan.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import {
  clipKinds,
  isClip,
  offeredKinds,
  typeOf,
  type AudioQuestion,
  type ClipQuestion,
  type PlayedQuestion,
  type Question,
  type Settings,
  type WitnessQuestion,
  type YearQuestion,
} from '../shared/types.ts'
import {
  ask,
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
  typed,
  until,
  view,
  type Table,
} from './engine.ts'
import { testLibrary, videoOf } from './helpers.ts'

/** Film clips, year of a song, what happens next: docs/round-types.md, "Clips". */

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

const films = ['Rocky', 'Gladiator', 'Titanic', 'Amadeus', 'Vertigo', 'Alien', 'Jaws', 'Psycho']
const songs = ['Chanson A', 'Chanson B', 'Chanson C', 'Chanson D', 'Chanson E', 'Chanson F']
const base = (key: string) => ({ key: `t/${key}`, theme: 'screen', difficulty: 1, text: 'What?' })
const clip = (i: number, over: Partial<ClipQuestion> = {}): ClipQuestion => ({
  ...base(`film-${i}`),
  type: 'clip',
  answer: films[i]!,
  youtube: videoOf(`film${i}`),
  ...over,
})
const year = (i: number, over: Partial<YearQuestion> = {}): YearQuestion => ({
  ...base(`year-${i}`),
  type: 'year',
  answer: 1984,
  youtube: videoOf(`year${i}`),
  ...over,
})
const witness = (i: number, over: Partial<WitnessQuestion> = {}): WitnessQuestion => ({
  ...base(`witness-${i}`),
  type: 'witness',
  answer: 'Red',
  wrong: ['Blue', 'Green', 'White'],
  youtube: videoOf(`witness${i}`),
  start: 12.5,
  cut: 27.5,
  end: 37.5,
  ...over,
})
const track = (i: number): AudioQuestion => ({
  ...base(`song-${i}`),
  type: 'audio',
  answer: songs[i]!,
  deezer: 9000 + i,
})
const make = { film: clip, year, witness }
const times = <T>(count: number, one: (i: number) => T) => Array.from({ length: count }, (_, i) => one(i))
/** With songs of the same theme, which must never come. */
const libraryOf = (questions: Question[]) => {
  const all = [...times(songs.length, track), ...questions]
  const themes = [...new Set(all.map(({ theme }) => theme))]
  return new Library(
    themes.map((id) => ({ id, fr: id, en: id })),
    [{ name: 't', title: 'T', author: 'A', licence: '0BSD', questions: { fr: all } }],
  )
}
const only = (kind: Settings['kinds'][number], over: Partial<Settings> = {}): Partial<Settings> => ({
  kinds: [kind],
  rounds: 1,
  themes: ['screen'],
  ...over,
})
const playing = (kind: keyof typeof make, nicks = ['Ana'], count = 8) =>
  started({ nicks, library: libraryOf(times<Question>(count, make[kind])), settings: only(kind) })
const running = ({ state, game }: Table) => game['find'](state.current!.key) as PlayedQuestion
const title: Parameters<typeof ask>[1][1] = (table) => typed(String(running(table).answer))(table)
const right: typeof title = (table) => four(String(running(table).answer))(table)
const wrong: typeof title = (table) => {
  const at = table.state.current!.deal!.choices.indexOf(String(running(table).answer))
  return { mode: 'four', choice: (at + 1) % 4 }
}

describe('film clips', () => {
  it('[CLIP-01] four choices, and a free answer', () => {
    const table = playing('film', ['Ana', 'Bob', 'Cleo', 'Dan', 'Eva'])
    for (let i = 0; i < 5; i++) setScore(table, i, 100)
    ask(
      table,
      [0, right, 2],
      [1, wrong, 2],
      [2, title, 2],
      [3, typed('Nothing like it'), 2],
      [4, right, 30],
    )
    expect(everyone(table, gain)).toEqual([150, -25, 225, -25, 100])
    const { spread, solution } = table.game.hostView()
    expect(spread!.choices.map(({ label, count, right }) => [label === solution!.answer, count, right]))
      .toEqual(expect.arrayContaining([[true, 2, true], [false, 1, false]]))
    expect(spread!.typed.map(({ right }) => right).toSorted()).toEqual([false, true])
    expect(view(table, 3).result!.claim).toBe('possible')
  })

  it('[CLIP-01] an answer that is not offered is refused, and can be given again', () => {
    const table = playing('film')
    until(table, 'question')
    const { choices } = table.state.current!.deal!
    for (const bad of [
      { mode: 'two', choice: 0 },
      { mode: 'song', artist: 'x', title: choices[0]! },
      { mode: 'typed', text: ' ' },
      { mode: 'number', value: 1984 },
    ] as const) {
      give(table, 0, () => bad, 0)
      expect(view(table, 0).answer).toBeNull()
    }
    give(table, 0, title, 0)
    expect(view(table, 0).answer).not.toBeNull()
  })

  it('[CLIP-02] nothing tells the film before the reveal', () => {
    const table = started({
      library: libraryOf([...times(4, (i) => clip(i, { start: 42 })), ...times(4, (i) => clip(i + 4))]),
      settings: only('film'),
    })
    const seen = new Set<string>()
    for (let i = 0; i < 300 && phase(table) !== 'podium'; i++) {
      if (phase(table) !== 'reveal') {
        const phone = view(table, 0)
        const main = table.game.hostView()
        const told = JSON.stringify([phone, table.events.prepare.mock.lastCall])
        expect(told).not.toMatch(/youtube|film\d_|"track"|t\/film/)
        expect([phone.solution, main.solution, main.spread]).toEqual([null, null, null])
        expect(main.question?.choices).toBeUndefined()
        if (phone.question) {
          const known = ['id', 'kind', 'theme', 'text', 'limit', 'choices']
          expect(Object.keys(phone.question).toSorted()).toEqual(known.toSorted())
          expect(phone.question.choices).toHaveLength(4)
        }
        if (table.state.current) {
          const { youtube, start = null } = running(table) as ClipQuestion
          const { id } = table.state.current
          expect(main.track).toEqual({ id, from: 'youtube', ref: youtube, start })
        }
      }
      seen.add(phase(table))
      pass(table, 1)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['intro', 'reading', 'question', 'reveal']))
  })

  it('[CLIP-02] the main screen gets the choices at the reveal', () => {
    const table = playing('film')
    ask(table, [0, right, 2])
    const { question, solution } = table.game.hostView()
    expect(question!.choices).toHaveLength(4)
    expect(question!.choices).toContain(solution!.answer)
  })

  it('[CLIP-13] four different films, never a song, and no film twice', () => {
    // The last two are other videos of the first two, one under another name.
    const again = [
      clip(0, { key: 't/again-0', youtube: videoOf('again0') }),
      clip(1, { key: 't/again-1', youtube: videoOf('again1'), answer: 'Le Gladiateur' }),
    ]
    const all = times(6, (i) => clip(i, i === 1 ? { accept: ['Le Gladiateur'] } : {}))
    const names = [...films.slice(0, 6), 'Le Gladiateur']
    for (let i = 0; i < 20; i++) {
      const table = lobby({
        library: libraryOf([...all, ...again]),
        settings: only('film', { kinds: ['film', 'music'], rounds: 8, questions: { film: 4, music: 3 } }),
      })
      const played = new Map<string, string>()
      browse(table, () => {
        const { round, current } = table.state
        if (phase(table) !== 'question') return
        const { answer } = running(table)
        played.set(current!.key, String(answer))
        const { choices } = current!.deal!
        expect(new Set(choices).size).toBe(4)
        expect(choices).toContain(answer)
        // Both kinds have their own titles, though they share a theme.
        for (const choice of choices) expect(round!.kind === 'film' ? names : songs).toContain(choice)
        expect(choices.filter((choice) => /Gladia/.test(choice)).length).toBeLessThan(2)
      })
      const keys = [...played.keys()]
      expect(keys.filter((key) => key.startsWith('t/song'))).toHaveLength(songs.length)
      const shown = keys.filter((key) => !key.startsWith('t/song')).map((key) => played.get(key)!)
      expect(shown.toSorted()).toEqual(films.slice(0, 6).toSorted())
    }
  })

  it('[CLIP-13] too few films make no round, unless they bring their wrong choices', () => {
    const start = (questions: Question[]) => {
      const table = lobby({ library: libraryOf(questions), settings: only('film') })
      expect(table.game.hostView().startable).toBe(questions.some((one) => 'wrong' in one))
      table.game.admin({ do: 'start' })
      return table
    }
    expect(phase(start(times(3, clip)))).toBe('lobby')
    const table = start([clip(0, { wrong: ['Heat', 'Drive', 'Up'] })])
    expect(table.state.current!.deal!.choices.toSorted()).toEqual(['Drive', 'Heat', 'Rocky', 'Up'])
  })

  it('[CLIP-13] the same video, held by two packs, is played once', () => {
    for (const kind of ['year', 'witness'] as const) {
      const again = make[kind](2, { key: 't/again' })
      const library = libraryOf([...times<Question>(3, make[kind]), again])
      const table = lobby({ library, settings: only(kind, { rounds: 3 }) })
      const videos = new Set<string>()
      browse(table, () => phase(table) === 'question' && videos.add(table.game.hostView().track!.ref!))
      expect(videos.size).toBe(3)
      expect(table.state.history).toHaveLength(3)
    }
  })
})

it('[CLIP-13] of several questions on one video, any may be the one asked', () => {
  for (const kind of ['year', 'witness'] as const) {
    const library = libraryOf(times<Question>(3, (i) => make[kind](i, { youtube: videoOf('one') })))
    const asked = new Set<string>()
    for (let n = 0; n < 60; n++) {
      const table = started({ library, settings: only(kind) })
      asked.add(table.state.current!.key)
      table.game.dispose()
    }
    expect(asked.size, kind).toBe(3)
  }
})

it('[CLIP-14] a silent phone does not hold a clip that came late', () => {
  const table = lobby({ nicks: ['Ana', 'Bob'], library: libraryOf(times<Question>(6, clip)), settings: only('film') })
  table.playsMusic = false
  table.game.admin({ do: 'start' })
  until(table, 'loading')
  const { id } = table.state.current!
  table.game.markTrack(id, true)
  // The phones still have their three seconds.
  expect(phase(table)).toBe('loading')
  pass(table, 3.5)
  expect(phase(table)).toBe('reading')

  const late = lobby({ nicks: ['Ana', 'Bob'], library: libraryOf(times<Question>(6, clip)), settings: only('film') })
  late.playsMusic = false
  late.game.admin({ do: 'start' })
  until(late, 'loading')
  pass(late, 8)
  expect(phase(late)).toBe('loading')
  late.game.markTrack(late.state.current!.id, true)
  expect(phase(late)).toBe('reading')
})

describe.each(clipKinds)('a clip that cannot be played, in a round of %s', (kind) => {
  it('[CLIP-05] is replaced by one of the same kind and theme, then the round ends', () => {
    const others = times<Question>(6, (i) => ({ ...make[kind](i), key: `t/other-${i}`, theme: 'other' }))
    const table = started({
      nicks: ['Ana', 'Bob'],
      library: libraryOf([...times<Question>(8, make[kind]), ...others]),
      settings: only(kind, { themes: ['screen', 'other'], rounds: 2 }),
    })
    for (const i of [0, 1]) setScore(table, i, 100)
    ask(table, [0, kind === 'year' ? guess(1984) : right, 2])
    const before = everyone(table, score)
    expect(before).toEqual([250, 100])
    table.playsMusic = false
    until(table, 'loading')
    const { theme } = table.state.round!
    const refused = new Set<string>()
    for (let n = 1; n <= 3; n++) {
      expect(phase(table)).toBe('loading')
      expect(running(table)).toMatchObject({ theme, type: typeOf[kind] })
      refused.add(table.state.current!.key)
      table.game.markTrack(table.state.current!.id, false)
    }
    expect(refused.size).toBe(3)
    expect(phase(table)).toBe('ranking')
    expect(everyone(table, score)).toEqual(before)
  })

  it('[CLIP-05] a silent player is waited for 45 s, then the game pauses', () => {
    const table = playing(kind)
    table.playsMusic = false
    until(table, 'loading')
    pass(table, 44.5)
    expect(table.state.paused).toBeNull()
    expect(phase(table)).toBe('loading')
    pass(table, 1)
    expect(view(table, 0).paused).toEqual({ resumeAt: null, auto: true, music: true })
    // It gives up: another clip, and the game goes on alone.
    const { key, id } = table.state.current!
    table.game.markTrack(id, false)
    expect(table.state.paused).toBeNull()
    expect(phase(table)).toBe('loading')
    expect(table.state.current!.key).not.toBe(key)
    expect(running(table).type).toBe(typeOf[kind])
    table.game.markTrack(table.state.current!.id, true)
    pass(table, 3.5)
    expect(phase(table)).toBe('reading')
  })

  it('[CLIP-08] is given up by *Next*, which is not a failure', () => {
    const table = playing(kind)
    table.playsMusic = false
    until(table, 'loading')
    const seen = new Set([table.state.current!.key])
    for (let i = 0; i < 4; i++) {
      table.game.admin({ do: 'next' })
      expect(phase(table)).toBe('loading')
      expect(running(table).type).toBe(typeOf[kind])
      seen.add(table.state.current!.key)
    }
    expect(seen.size).toBe(5)
  })

  it('[CLIP-07] stops in the middle: a pause, twice, and no second is lost', () => {
    const table = playing(kind)
    // The excerpt of a witness question plays before the answers open.
    until(table, kind === 'witness' ? 'reading' : 'question')
    pass(table, 5)
    const { id, openAt } = table.state.current!
    table.playsMusic = false
    let late = 0
    for (const wait of [4, 60]) {
      const at = Date.now()
      table.game.markTrack(id, false)
      expect(table.game.hostView().paused).toEqual({ resumeAt: null, auto: true, music: true })
      pass(table, wait)
      table.game.markTrack(id, true)
      // The countdown of the resumption.
      expect(table.state.paused!.resumeAt).toBe(Date.now() + 3000)
      pass(table, 3)
      expect(table.state.paused).toBeNull()
      late += Date.now() - at
      expect(table.state.current).toMatchObject({ id, openAt: openAt + late })
      pass(table, 2)
    }
    until(table, 'question')
    give(table, 0, kind === 'year' ? guess(1984) : right, 9)
    until(table, 'reveal')
    expect(table.state.history).toHaveLength(1)
    expect(view(table, 0).result!.verdict).toBe('right')
  })
})

describe('year of a song', () => {
  it('[YEAR-01] the points fall with the gap, and nothing is ever lost', () => {
    const nicks = times(7, (i) => `P${i}`)
    const table = playing('year', nicks)
    nicks.forEach((_, i) => setScore(table, i, 100))
    const years = [1986, 1980, 1992, 1968, 1967, 1984, 2001]
    ask(table, ...years.map((value, i): Parameters<typeof ask>[1] => [i, guess(value), 25]))
    expect(everyone(table, gain)).toEqual([100, 75, 50, 25, 0, 100, 0])
    expect(table.game.hostView()).toMatchObject({
      solution: { answer: 1984 },
      spread: { closest: [{ value: 1984 }, { value: 1986 }, { value: 1980 }, { value: 1992 }, { value: 1968 }] },
    })
    ask(table, [0, guess(1984), 2], [1, guess(1980), 2])
    expect([gain(table, 0), gain(table, 1)]).toEqual([150, 113])
  })

  it('[YEAR-01] a question sets its own tolerance', () => {
    const library = libraryOf(times(5, (i) => year(i, { tolerance: 1 })))
    const table = started({ nicks: ['Ana', 'Bob'], library, settings: only('year') })
    ask(table, [0, guess(1985), 25], [1, guess(1986), 25])
    expect(everyone(table, gain)).toEqual([100, 75])
  })

  it('[YEAR-04] a team scores its best member, and nobody is wrong', () => {
    const library = libraryOf(times(5, (i) => year(i)))
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1, 2] },
      library,
      settings: only('year'),
    })
    for (let n = 0; n < 5; n++) {
      ask(table, [0, guess(1984), 25], [1, guess(2014), 25], [2, guess(1954), 25], [3, guess(2014), 25])
      expect([gain(table, 0), gain(table, 3)]).toEqual([100, 0])
    }
    until(table, 'podium')
    // As for an estimate: neither right nor wrong for the summary of the game.
    const { recap } = table.game.hostView()
    expect(recap!.share).toBeNull()
    expect(recap!.awards.map((award) => award.for)).not.toContain('accurate')
  })
})

describe('what happens next', () => {
  /** Every question cut and ended there. */
  const scenes = (over: Partial<WitnessQuestion>, nicks = ['Ana']) =>
    started({
      nicks,
      library: libraryOf(times<Question>(6, (i) => witness(i, over))),
      settings: only('witness'),
    })

  it.each([22, 9.5])('[WITNESS-01] the answers open at the cut, after %d s', (length) => {
    const table = scenes({ cut: 12.5 + length, end: 40 }, ['Ana', 'Bob', 'Cleo'])
    for (const i of [0, 1, 2]) setScore(table, i, 100)
    until(table, 'reading')
    const { openAt } = table.state.current!
    expect(openAt - Date.now()).toBeGreaterThan(length * 1000 - 1000)
    pass(table, length - 2)
    expect(phase(table)).toBe('reading')
    give(table, 0, right, 0)
    expect(view(table, 0).answer).toBeNull()
    until(table, 'question')
    expect(Date.now() - openAt).toBeLessThan(250)
    for (const bad of [
      { mode: 'typed', text: 'Red' },
      { mode: 'two', choice: 0 },
    ] as const) {
      give(table, 0, () => bad, 0)
      expect(view(table, 0).answer).toBeNull()
    }
    ask(table, [0, right, 2], [1, wrong, 2], [2, right, 20])
    expect(everyone(table, gain)).toEqual([150, -25, 100])
    const { choices } = table.game.hostView().spread!
    expect(choices.find(({ right }) => right)).toEqual({ label: 'Red', count: 2, right: true })

    // To the millisecond.
    table.playsMusic = false
    until(table, 'loading')
    const { id } = table.state.current!
    table.game.markReady(table.ids[0]!, id)
    pass(table, 5)
    table.game.markTrack(id, true)
    for (const player of table.ids) table.game.markReady(player, id)
    expect(phase(table)).toBe('reading')
    expect(table.state.current!.openAt).toBe(Date.now() + length * 1000)
  })

  it('[WITNESS-01] a phone that left during the excerpt may still have an answer to send', () => {
    for (const [seconds, waited] of [[10, 'holding'], [-10, 'sequel']] as const) {
      const table = playing('witness', ['Ana', 'Bob'])
      if (seconds < 0) {
        // Gone since the question before.
        ask(table, [0, right, 2], [1, right, 2])
        table.away.add(1)
      }
      until(table, 'reading')
      if (seconds > 0) {
        pass(table, seconds)
        table.away.add(1)
      }
      until(table, 'question')
      give(table, 0, right, 0)
      while (phase(table) === 'question') pass(table, 0.25)
      expect(phase(table)).toBe(waited)
      table.game.dispose()
    }
  })

  it('[WITNESS-02] no view says which choice is right before the reveal', () => {
    const table = playing('witness', ['Ana'], 5)
    const places = new Set<number>()
    for (let i = 0; i < 400 && phase(table) !== 'podium'; i++) {
      if (phase(table) !== 'reveal') {
        const phone = view(table, 0)
        const main = table.game.hostView()
        expect(JSON.stringify([phone, table.events.prepare.mock.lastCall])).not.toMatch(
          /youtube|witness\d|"track"|"wrong"|"right":/,
        )
        expect([phone.solution, main.solution, main.spread, phone.result]).toEqual([null, null, null, null])
        for (const { question } of [phone, main]) {
          if (!question) continue
          const known = ['id', 'kind', 'theme', 'text', 'limit', 'choices']
          expect(Object.keys(question).toSorted()).toEqual(known.toSorted())
          expect(question.choices!.toSorted()).toEqual(['Blue', 'Green', 'Red', 'White'])
        }
        if (table.state.current) {
          const { youtube } = running(table) as WitnessQuestion
          expect(main.track).toMatchObject({ from: 'youtube', ref: youtube, start: 12.5, length: 15, sequel: 10 })
        }
      }
      pass(table, 1)
    }
    // Its place says nothing either.
    for (let i = 0; i < 40; i++) {
      const { state, game } = playing('witness')
      places.add(state.current!.deal!.choices.indexOf('Red'))
      game.dispose()
    }
    expect(places.size).toBe(4)
  })

  it('[WITNESS-05] *Next* during the excerpt opens the answers', () => {
    const table = playing('witness')
    until(table, 'reading')
    pass(table, 4)
    table.game.admin({ do: 'next' })
    expect(phase(table)).toBe('question')
    expect(table.state.current!.openAt).toBe(Date.now())
    pass(table, 2)
    give(table, 0, right, 2)
    until(table, 'reveal')
    expect(gain(table, 0)).toBe(150)
  })

  it('[WITNESS-06] the sequel is played before the answer', () => {
    const table = scenes({ end: 38.5 }, ['Ana', 'Bob'])
    for (const i of [0, 1]) setScore(table, i, 100)
    until(table, 'question')
    pass(table, 2)
    give(table, 0, right, 2)
    expect(phase(table)).toBe('question')
    give(table, 1, wrong, 2)
    expect(phase(table)).toBe('sequel')
    const begun = Date.now()
    expect(table.game.hostView().endsAt).toBe(begun + 13_000)
    while (phase(table) === 'sequel') {
      const main = table.game.hostView()
      const phones = [0, 1].map((i) => view(table, i))
      expect(JSON.stringify(phones)).not.toMatch(/youtube|"track"|"wrong"|"right":/)
      for (const { solution, question } of [main, ...phones]) {
        expect(solution).toBeNull()
        expect(question!.choices).toHaveLength(4)
      }
      expect([main.spread, ...phones.map(({ result }) => result)]).toEqual([null, null, null])
      expect(everyone(table, score)).toEqual([100, 100])
      pass(table, 0.25)
    }
    expect(Date.now() - begun).toBe(13_000)
    expect(phase(table)).toBe('reveal')
    expect(everyone(table, gain)).toEqual([150, -25])
    // The break that the other questions have too.
    const after = table.game.hostView().endsAt! - Date.now()
    const film = playing('film')
    until(film, 'reveal')
    expect(after).toBe(film.game.hostView().endsAt! - Date.now())
  })

  it('[WITNESS-06] an answer given during the sequel is refused', () => {
    const table = scenes({}, ['Ana', 'Bob'])
    until(table, 'question')
    give(table, 0, right, 2)
    until(table, 'sequel')
    pass(table, 1)
    // Settled: the phone does not send it again.
    expect(give(table, 1, right, 2)).toBe(true)
    expect(view(table, 1).answer).toBeNull()
    until(table, 'reveal')
    expect(gain(table, 1)).toBe(0)
  })

  const sequel = () => {
    const table = scenes({}, ['Ana', 'Bob'])
    until(table, 'question')
    for (const i of [0, 1]) give(table, i, right, 2)
    expect(phase(table)).toBe('sequel')
    pass(table, 3)
    return table
  }

  it('[WITNESS-07] *Next* and a video that cannot be played go to the reveal', () => {
    const skipping = sequel()
    skipping.game.admin({ do: 'next' })
    expect(phase(skipping)).toBe('reveal')
    expect(everyone(skipping, gain)).toEqual([150, 150])
    const failing = sequel()
    const { id } = failing.state.current!
    failing.game.markTrack(id, true)
    failing.game.markTrack(id - 1, false)
    expect(phase(failing)).toBe('sequel')
    failing.game.markTrack(id, false)
    expect(phase(failing)).toBe('reveal')
    expect(failing.state.paused).toBeNull()
    expect(everyone(failing, gain)).toEqual([150, 150])
  })

  it('[WITNESS-07] *Skip* cancels the question', () => {
    const table = sequel()
    const { id } = table.state.current!
    table.game.admin({ do: 'skip' })
    until(table, 'question')
    expect(table.state.current!.id).not.toBe(id)
    expect(table.state.history).toHaveLength(0)
    expect(everyone(table, score)).toEqual([0, 0])
  })

  it('[WITNESS-07] a pause keeps the time left', () => {
    const table = sequel()
    const left = table.state.endsAt! - Date.now()
    table.game.admin({ do: 'pause' })
    pass(table, 30)
    expect(phase(table)).toBe('sequel')
    table.game.admin({ do: 'resume' })
    expect(table.state.paused).toBeNull()
    expect(table.state.endsAt! - Date.now()).toBe(left)
    until(table, 'reveal')
  })

  it('[WITNESS-07] a restart cancels the question and pauses', () => {
    const first = sequel()
    first.game.dispose()
    const state = JSON.parse(JSON.stringify(first.state)) as Table['state']
    const game = new Game(state, libraryOf(times<Question>(6, witness)), defaultRules, first.events)
    game.restore()
    const table = { ...first, state, game }
    expect(state.paused).not.toBeNull()
    expect(state.history).toHaveLength(0)
    expect(everyone(table, score)).toEqual([0, 0])
    game.admin({ do: 'resume' })
    until(table, 'question')
  })
})

describe('clips among the rest of a game', () => {
  const next = ({ game }: Table) => game.admin({ do: 'next' })
  const track = ({ game }: Table) => game.hostView().track
  const rightIn = (kind: (typeof clipKinds)[number]) => (kind === 'year' ? guess(1984) : right)

  /** Two rounds of three clips, with a mini-game between them. */
  const withMini = (kind: (typeof clipKinds)[number]) => {
    const table = started({
      nicks: ['Ana', 'Bob'],
      library: libraryOf(times<Question>(8, make[kind])),
      rules: mergeRules({ kinds: { [kind]: { questions: 3 } } }),
      settings: only(kind, { rounds: 2, games: true }),
    })
    table.state.interludes = [{ kind: 'mini', game: 'sums', keys: [miniKey('sums', 'normal', 1)], round: 1 }]
    for (let n = 0; n < 3; n++) ask(table, [0, rightIn(kind), 2])
    next(table)
    expect(phase(table)).toBe('ranking')
    return table
  }

  it.each(clipKinds)('[CLIP-15] a mini-game between two rounds of %s: no video under it, then the wait', (kind) => {
    const table = withMini(kind)
    next(table)
    const seen = new Set<string>()
    while (table.state.interlude) {
      expect(table.game.hostView().interlude?.game).toBe('sums')
      expect(track(table)).toBeNull()
      // What the main screen says of the video that is over changes nothing.
      if (table.state.current) table.game.markTrack(table.state.current.id, false)
      expect(table.state.paused).toBeNull()
      seen.add(phase(table))
      pass(table, 0.25)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['intro', 'reading', 'question', 'reveal']))
    // The next one can be loaded, and is found out of order, at the intro of the round.
    const before = track(table)!
    expect(before).toMatchObject({ from: 'youtube', id: table.state.current!.id })
    table.playsMusic = false
    table.game.markTrack(before.id, false)
    expect(phase(table)).toBe('intro')
    const scores = everyone(table, score)
    next(table)
    expect(phase(table)).toBe('loading')
    const after = track(table)!
    expect(after.ref).not.toBe(before.ref)
    expect(running(table).type).toBe(typeOf[kind])
    pass(table, 44)
    expect([phase(table), table.state.paused]).toEqual(['loading', null])
    pass(table, 1.5)
    expect(table.state.paused).toMatchObject({ auto: true, music: true })
    table.game.markTrack(after.id, true)
    until(table, 'question')
    expect(table.game.hostView().progress).toMatchObject({ index: 0 })
    expect(everyone(table, score)).toEqual(scores)
  })

  it.each(clipKinds)('[CLIP-15] three failures in a round of %s after a mini-game end it', (kind) => {
    const table = withMini(kind)
    next(table)
    until(table, 'reveal')
    table.playsMusic = false
    next(table)
    expect([phase(table), table.state.roundIndex]).toEqual(['intro', 1])
    next(table)
    for (let n = 0; n < 3; n++) {
      expect(phase(table)).toBe('loading')
      table.game.markTrack(table.state.current!.id, false)
    }
    // It was the last round.
    expect(phase(table)).toBe('podium')
  })

  it.each(clipKinds)('[CLIP-15] a duel, then a mini-game, before a round of %s', (kind) => {
    const library = testLibrary()
    const table = started({
      nicks: ['Ana', 'Bob'],
      library,
      rules: mergeRules({ kinds: { [kind]: { questions: 2 } } }),
      settings: { kinds: [kind], rounds: 2, duels: true, games: true },
    })
    table.state.interludes = [{ kind: 'mini', game: 'sums', keys: [miniKey('sums', 'normal', 1)], round: 1 }]
    until(table, 'ranking')
    // Nobody has scored: the last one is whoever comes second.
    const last = everyone(table, (own, i) => view(own, i).rivals !== null).indexOf(true)
    expect(last).toBeGreaterThanOrEqual(0)
    expect(table.game.challenge(table.ids[last]!, table.ids[1 - last]!)).toBeNull()
    const steps: string[] = []
    while (steps.length < 3) {
      next(table)
      while (phase(table) !== 'reveal') {
        expect(phase(table)).not.toBe('podium')
        const { interlude } = table.state
        if (interlude) expect(track(table)).toBeNull()
        if (phase(table) === 'question') {
          const { question } = table.game.hostView()
          steps.push(question!.kind)
          // A duel is never on a clip.
          if (interlude?.kind === 'duel') expect(running(table)).toMatchObject({ type: 'choice' })
          next(table)
        } else pass(table, 0.25)
      }
    }
    expect(steps).toEqual(['duel', 'mini', kind])
    expect(track(table)).toMatchObject({ from: 'youtube' })
  })

  it('[CLIP-16] bonus tokens: the gains are multiplied, the losses are not', () => {
    for (const kind of clipKinds) {
      const table = started({
        nicks: ['Ana', 'Bob', 'Cleo'],
        library: libraryOf(times<Question>(8, make[kind])),
        rules: mergeRules({ kinds: { [kind]: { questions: 2 } } }),
        settings: only(kind, { rounds: 2, tokens: true, lastDouble: true }),
      })
      while (table.state.roundIndex < 1) pass(table, 1)
      for (const i of [0, 1, 2]) setScore(table, i, 100)
      for (const i of [0, 1]) expect(table.game.placeToken(table.ids[i]!, true)).toBeNull()
      const bad = kind === 'year' ? guess(1900) : wrong
      ask(table, [0, rightIn(kind), 2], [1, bad, 2], [2, rightIn(kind), 2])
      // In the last round, doubled: 150, twice, and half as much again.
      expect(everyone(table, gain), kind).toEqual([450, kind === 'year' ? 0 : -50, 300])
      expect(table.game.hostView().tokens.map(({ name }) => name).toSorted()).toEqual(['Ana', 'Bob'])
    }
  })

  it('[CLIP-16] a token comes back when the videos cannot be played', () => {
    const table = started({ library: libraryOf(times(8, (i) => clip(i))), settings: only('film', { tokens: true, rounds: 2 }) })
    table.playsMusic = false
    expect(table.game.placeToken(table.ids[0]!, true)).toBeNull()
    expect(view(table, 0).token!.left).toBe(2)
    until(table, 'loading')
    for (let n = 0; n < 3; n++) table.game.markTrack(table.state.current!.id, false)
    expect(phase(table)).toBe('ranking')
    expect(view(table, 0).token!.left).toBe(3)
  })

  it('[CLIP-17] teams: every member answers alone, nobody votes', () => {
    const teams = { Reds: [0, 1, 2], Blues: [3, 4] }
    const nicks = ['Ana', 'Abe', 'Amy', 'Bob', 'Bea']
    for (const kind of clipKinds) {
      const table = started({ nicks, teams, library: libraryOf(times<Question>(8, make[kind])), settings: only(kind) })
      for (const i of [0, 3]) setScore(table, i, 100)
      const bad = kind === 'year' ? guess(1900) : wrong
      // Two wrong answers against a right one: a vote would lose.
      ask(table, [0, bad, 1], [1, bad, 1], [2, rightIn(kind), 2], [3, bad, 1], [4, bad, 1])
      expect([gain(table, 0), gain(table, 3)], kind).toEqual(kind === 'year' ? [150, 0] : [75, -25])
      expect(table.game.hostView().decided, kind).toEqual([])
      for (const i of [0, 3]) expect(view(table, i).result).not.toHaveProperty('decided')
      expect(table.state.history.at(-1)).not.toHaveProperty('finals')
    }
  })

  it('[CLIP-17] actions apply to a clip as to any question', () => {
    for (const kind of clipKinds) {
      const table = started({
        nicks: ['Ana', 'Bob', 'Cleo'],
        library: libraryOf(times<Question>(8, make[kind])),
        settings: only(kind, { actions: true }),
      })
      ask(table)
      ;[500, 400, 300].forEach((points, i) => setScore(table, i, points))
      const buy = (i: number, what: 'double' | 'steal') => {
        const { price } = view(table, i).offer!
        const target = table.ids[0]!
        const purchase = what === 'steal' ? { do: what, target, price } : { do: what, price }
        expect(table.game.buy(table.ids[i]!, purchase)).toBeNull()
        return price
      }
      const [double, steal] = [buy(0, 'double'), buy(1, 'steal')]
      const pick = rightIn(kind)
      ask(table, [0, pick, 2], [1, pick, 2], [2, pick, 2])
      // 150 each: doubled for the first one, half of which goes to the second one.
      expect(everyone(table, gain), kind).toEqual([300 - 150 - double, 150 + 150 - steal, 150])
    }
  })

  it('[CLIP-18] whole games, short and long, with everything on', { timeout: 60_000 }, () => {
    const kinds = offeredKinds.filter((kind) => kind !== 'ladder')
    for (const length of ['short', 'long'] as const) {
      const questions = sizesFor(defaultRules, length)
      const played = new Map<string, number[]>()
      for (let n = 0; n < 6; n++) {
        const table = lobby({
          nicks: ['Ana', 'Bob', 'Cleo'],
          library: testLibrary(),
          settings: {
            ...{ kinds, rounds: kinds.length, questions, lastDouble: true, adaptive: true, mixed: n % 2 === 0 },
            ...{ games: true, duels: true, tokens: true, pot: true, star: true },
          },
        })
        const videos: string[] = []
        const order: Settings['kinds'] = []
        browse(table, () => {
          const { game, state } = table
          const { round, question, interlude, duel } = game.hostView()
          if (phase(table) === 'intro' && !interlude && !duel) {
            order.push(round!.kind)
            if (isClip(round!.kind)) {
              played.set(round!.kind, [...(played.get(round!.kind) ?? []), state.round!.keys.length])
              expect(round!.pot).toBe(false)
            }
          }
          if (interlude && phase(table) !== 'reveal') expect(track(table)).toBeNull()
          if (phase(table) === 'question' && isClip(question!.kind)) videos.push(track(table)!.ref!)
        })
        expect(order).toHaveLength(kinds.length)
        expect(order.filter((kind, i) => isClip(kind) && isClip(order[i - 1]))).toEqual([])
        expect(new Set(videos).size).toBe(videos.length)
        expect(videos).toHaveLength(clipKinds.reduce((sum, kind) => sum + questions[kind]!, 0))
      }
      for (const kind of clipKinds) expect(played.get(kind), kind).toEqual(times(6, () => questions[kind]))
    }
  })

  it('[CLIP-19] a sub-theme that is off gives neither a clip nor a wrong choice', () => {
    const names = times(20, (i) => `Saga ${i + 1}`)
    const saga = names.map((answer, i) => clip(0, { key: `t/saga-${i}`, answer, subtheme: 'Saga', youtube: videoOf(`s${i}`) }))
    const library = new Library(
      [{ id: 'screen', fr: 'E', en: 'S', subthemes: [{ id: 'saga', fr: 'Saga', en: 'Saga', from: ['Saga'] }] }],
      [{ name: 't', title: 'T', author: 'A', licence: '0BSD', questions: { fr: [...times(8, (i) => clip(i)), ...saga] } }],
    )
    for (const [without, offered] of [['screen/saga', films], ['screen/rest', names]] as const) {
      const table = lobby({ library, settings: only('film', { without: [without] }) })
      browse(table, () => {
        if (phase(table) !== 'question') return
        expect(offered).toEqual(expect.arrayContaining(table.state.current!.deal!.choices))
      })
      expect(table.state.history).toHaveLength(6)
    }
  })
})

describe('a pack of clips', () => {
  type Fields = Record<string, unknown>
  /** Loads a pack that holds these questions, and says which are left. */
  function load(questions: Question[], change: (entry: Fields) => Fields[]) {
    const folder = mkdtempSync(join(tmpdir(), 'clips-'))
    mkdirSync(join(folder, 'mine'))
    const write = (path: string, content: unknown) =>
      writeFileSync(join(folder, path), JSON.stringify(content))
    write('themes.json', [{ id: 'screen', fr: 'E', en: 'S' }])
    write('mine/pack.json', { title: 'T', author: 'A', licence: '0BSD' })
    const entries = questions.map(({ key, ...entry }) => ({ ...entry, id: key.slice(2), status: 'unverified' }))
    write('mine/questions.fr.json', { questions: [...entries, ...change(entries[0]!)] })
    const { library, problems } = loadLibrary([folder])
    return { library, problems, keys: library.packs[0]!.questions['fr']!.map(({ key }) => key) }
  }
  const settings = (kind: keyof typeof make) => only(kind, { packs: ['mine'] })

  it.each(clipKinds)('[CLIP-11] leaves out a wrong video, in a round of %s', (kind) => {
    const { library, problems, keys } = load(times<Question>(4, make[kind]), (entry) => [
      { ...entry, id: 'short', youtube: 'abcdefghij' },
      { ...entry, id: 'long', youtube: 'abcdefghijkl' },
      { ...entry, id: 'address', youtube: 'a/../b?c=d&' },
      { ...entry, id: 'none', youtube: undefined },
    ])
    expect(keys).toEqual(times(4, (i) => `mine/${kind}-${i}`))
    expect(problems).toHaveLength(4)
    for (const [i, problem] of problems.entries()) {
      expect(problem).toContain(`mine/questions.fr.json[${4 + i}]`)
      expect(problem).toContain('youtube')
    }
    const table = started({ library, settings: settings(kind) })
    expect(table.state.round!.keys).toHaveLength(4)
  })

  it('[WITNESS-04] leaves out a question without its instants, or without three wrong choices', () => {
    const { library, problems, keys } = load(times(2, (i) => witness(i)), (entry) => [
      ...['start', 'cut', 'end'].map((field) => ({ ...entry, id: field, [field]: undefined })),
      ...[[7.9, 10], [45.1, 10], [15, 1.9], [15, 30.1]].map(([scene, sequel], i) => ({
        ...entry,
        id: `length-${i}`,
        cut: 12.5 + scene!,
        end: 12.5 + scene! + sequel!,
      })),
      { ...entry, id: 'least', start: 12, cut: 20, end: 22 },
      { ...entry, id: 'most', start: 12, cut: 57, end: 87 },
      { ...entry, id: 'none', wrong: undefined },
      { ...entry, id: 'two', wrong: ['Blue', 'Green'] },
    ])
    expect(keys).toEqual(['mine/witness-0', 'mine/witness-1', 'mine/least', 'mine/most'])
    expect(problems).toHaveLength(9)
    for (const [i, field] of ['start', 'cut', 'end', 'cut', 'cut', 'end', 'end'].entries()) expect(problems[i]).toContain(field)
    const table = started({ library, settings: settings('witness') })
    ask(table, [0, right, 2])
    expect(gain(table, 0)).toBe(150)
    ask(table, [0, nothing, 2])
    until(table, 'podium')
  })
})
