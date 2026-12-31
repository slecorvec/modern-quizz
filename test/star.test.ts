import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { StarPictures } from '../server/star.ts'
import { estimateSeconds } from '../shared/plan.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import type { Kind, PictureQuestion, Settings } from '../shared/types.ts'
import { ask, bool, everyone, phase, score, setScore, started, until, view, type Table } from './engine.ts'
import { testLibrary } from './helpers.ts'
import { timeline } from './told.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const commons = 'https://upload.wikimedia.org/x'
const picture = (id: string, over: Partial<PictureQuestion> = {}): PictureQuestion => ({
  type: 'picture',
  key: `s/${id}`,
  theme: 'people',
  difficulty: 1,
  text: 'Qui est-ce ?',
  answer: 'Marie Curie',
  accept: ['Curie'],
  url: `${commons}/${id}.jpg`,
  credit: 'Ada, CC0',
  ...over,
})
/** Questions of the tests, and a pack of pictures. */
function libraryOf(pictures: PictureQuestion[], known = testLibrary()) {
  const pack = { name: 's', title: 'S', author: 'A', licence: 'CC0', media: '/media', questions: { fr: pictures } }
  return new Library(known.themes, [...known.packs, pack])
}
type Options = NonNullable<Parameters<typeof started>[0]>
const names = ['Ana', 'Bob', 'Cleo', 'Dan']
const rules = mergeRules({ kinds: { truefalse: { questions: 1 } } })
function table({ settings, ...others }: Options = {}): Table {
  return started({
    nicks: names,
    rules,
    library: libraryOf([picture('curie')]),
    settings: { kinds: ['truefalse'], packs: ['t', 's'], rounds: 8, star: true, ...settings },
    ...others,
  })
}
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
const propose = (own: Table, i: number, text: string) => own.game.nameStar(own.ids[i]!, text)
/** The next ranking, or that of the round given. */
function toRanking(own: Table) {
  if (phase(own) === 'ranking') next(own)
  until(own, 'ranking')
}
const left = (own: Table) => 12 - host(own).star!.open.length
function reopen(own: Table, state = JSON.parse(JSON.stringify(own.state)) as GameState, library?: Library): Table {
  own.game.dispose()
  const game = new Game(state, library ?? own.game['library'], own.game['rules'], own.events)
  game.restore()
  game.admin({ do: 'resume' })
  return { ...own, state, game }
}
const lines = (own: Table, event: string) =>
  own.events.log.mock.calls.filter(([name]) => name === event).map(([, fields]) => fields!)

it('[STAR-01] a person, a painting or a place, free or in the folder of a pack', () => {
  const { url: _, ...own } = picture('own', { answer: 'Marie Laurencin', accept: [], file: 'own.jpg' })
  const good = [
    picture('person', { answer: 'Un' }),
    picture('painting', { theme: 'general', answer: 'Deux' }),
    picture('place', { theme: 'geography', answer: 'Trois', difficulty: 3 }),
    own as PictureQuestion,
  ]
  const others = [
    picture('hard', { answer: 'Quatre', difficulty: 5 }),
    ...['food', 'science', 'pokemon', 'video-games'].map((theme) => picture(theme, { theme, answer: theme })),
    ...['https://raw.githubusercontent.com/a.png', 'https://shared.akamai.steamstatic.com/a.jpg'].map((url, i) =>
      picture(`away-${i}`, { answer: `Loin ${i}`, url }),
    ),
    { ...picture('film', { answer: 'Rocky' }), url: undefined, tmdb: 12 } as unknown as PictureQuestion,
  ]
  const library = libraryOf([...others, ...good])
  const settings = { rounds: 3 }
  const drawn = new Set<string>()
  for (let i = 0; i < 80; i++) drawn.add(table({ library, settings }).state.star!.key)
  expect([...drawn].toSorted()).toEqual(good.map(({ key }) => key).toSorted())
  // Nothing at the level of the game.
  expect(table({ library: libraryOf(others), settings }).state.star!.key).toBe('s/hard')
  for (const options of [
    { library, settings: { rounds: 2 } },
    { library, settings: { rounds: 3, star: false } },
    { library, settings: { rounds: 3, star: undefined } },
    { library, settings: { rounds: 3, packs: ['t'] } },
    { library: libraryOf(others.slice(1)), settings },
  ]) {
    const without = table(options)
    expect(without.state.star).toBeUndefined()
    expect(host(without)).toMatchObject({ star: null, options: { star: false } })
    toRanking(without)
    expect(propose(without, 0, 'Un')).toBe('star-refused')
  }
})

it.each([
  [3, [7, 2]],
  [5, [9, 7, 4, 2]],
  [8, [10, 9, 7, 6, 4, 3, 2]],
  [12, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 2]],
  [20, null],
])('[STAR-02] tiles leave at each ranking of %i rounds', (rounds, wanted) => {
  let own = table({ library: libraryOf([picture('curie')], testLibrary(20)), settings: { rounds } })
  expect(left(own)).toBe(12)
  const seen: number[] = []
  let gone: number[] = []
  for (let i = 1; i < rounds; i++) {
    toRanking(own)
    seen.push(left(own))
    const { open } = host(own).star!
    expect(open).toEqual(expect.arrayContaining(gone))
    gone = open
    if (i === 2) {
      own = reopen(own)
      expect(host(own).star!.open).toEqual(gone)
    }
  }
  if (wanted) expect(seen).toEqual(wanted)
  expect(seen[0]).toBeLessThan(12)
  expect(seen.at(-1)).toBe(2)
  expect(new Set(gone).size).toBe(10)
})

it('[STAR-02] not always the same tiles first', () => {
  const first = new Set<number>()
  for (let i = 0; i < 40; i++) {
    const own = table({ settings: { rounds: 3 } })
    toRanking(own)
    first.add(host(own).star!.open[0]!)
  }
  expect(first.size).toBeGreaterThan(4)
})

it('[STAR-03] every side that is right at the first ranking that finds it wins the same', () => {
  const own = table()
  toRanking(own)
  own.ids.forEach((_, i) => setScore(own, i, 100))
  expect(host(own).star).toMatchObject({ points: 500, named: 0, result: null })
  expect(propose(own, 0, 'marie curie')).toBeNull()
  expect(propose(own, 1, 'Mari Curie')).toBeNull()
  expect(propose(own, 2, 'Simone Veil')).toBeNull()
  expect(host(own).star!.named).toBe(3)
  // Told to the main screen, which counts them, and to that side.
  expect(own.events.progressed).toHaveBeenCalledWith([own.ids[2]])
  expect(view(own, 0).star!.mine).toEqual({ text: 'marie curie', by: null, wrong: false })
  expect(view(own, 2).star!.mine).toEqual({ text: 'Simone Veil', by: null, wrong: false })
  expect(view(own, 3).star!.mine).toBeNull()
  for (const screen of [host(own), ...everyone(own, view)]) {
    expect(screen.star!.result).toBeNull()
    expect(JSON.stringify(screen)).not.toMatch(/"right"|Marie Curie/)
  }
  expect(everyone(own, score)).toEqual([100, 100, 100, 100])

  const begun = Date.now()
  until(own, 'star')
  // Ten seconds more than another ranking.
  expect(Date.now() - begun).toBeGreaterThan(24_000)
  expect(Date.now() - begun).toBeLessThan(26_000)
  for (const screen of [host(own), view(own, 3)]) {
    expect(screen.star!.result).toMatchObject({ answer: 'Marie Curie', credit: 'Ada, CC0', points: 500 })
    expect(screen.star!.result!.by.map(({ name }) => name)).toEqual(['Ana', 'Bob'])
  }
  expect(everyone(own, score)).toEqual([600, 600, 100, 100])
  until(own, 'intro')
  expect(own.state.roundIndex).toBe(1)

  const seen: string[] = []
  for (let i = 0; i < 200 && phase(own) !== 'podium'; i++) {
    expect(host(own).star).toBeNull()
    seen.push(phase(own))
    if (phase(own) === 'ranking') expect(propose(own, 2, 'Marie Curie')).toBe('star-refused')
    next(own)
  }
  expect(phase(own)).toBe('podium')
  expect(seen).not.toContain('star')
  expect(everyone(own, score)).toEqual([600, 600, 100, 100])
})

it('[STAR-04] one name per ranking, and a wrong one costs nothing', () => {
  const own = table()
  setScore(own, 0, 100)
  expect(propose(own, 0, 'Marie Curie')).toBe('star-refused')
  until(own, 'question')
  expect(propose(own, 0, 'Marie Curie')).toBe('star-refused')
  toRanking(own)
  expect(propose(own, 0, '  ')).toBe('star-refused')
  expect(propose(own, 0, 'Simone Veil')).toBeNull()
  expect(propose(own, 0, 'Marie Curie')).toBe('star-refused')
  expect(view(own, 0).star!.mine).toMatchObject({ text: 'Simone Veil', wrong: false })
  next(own)
  expect(phase(own)).toBe('intro')
  expect(view(own, 0).star!.mine).toEqual({ text: 'Simone Veil', by: null, wrong: true })
  expect(view(own, 1).star!.mine).toBeNull()
  expect(score(own, 0)).toBe(100)
  toRanking(own)
  expect(view(own, 0).star!.mine).toBeNull()
  expect(propose(own, 0, 'Curie')).toBeNull()
  next(own)
  expect(phase(own)).toBe('star')
  expect(score(own, 0)).toBe(550)
})

it('[STAR-05] a team proposes one name and wins once', () => {
  const own = table({ teams: { Reds: [0, 1] } })
  toRanking(own)
  expect(propose(own, 0, 'Marie Curie')).toBeNull()
  expect(propose(own, 1, 'Simone Veil')).toBe('star-refused')
  expect(view(own, 1).star!.mine).toEqual({ text: 'Marie Curie', by: 'Ana', wrong: false })
  expect(propose(own, 2, 'Curie')).toBeNull()
  next(own)
  expect(everyone(own, score)).toEqual([500, 500, 500, 0])
  expect(host(own).star!.result!.by.map(({ name }) => name).toSorted()).toEqual(['Cleo', 'Reds'])
})

it('[STAR-06] neither the picture nor the subject of the star in a question', () => {
  const subjects = ['Ada', 'Bach', 'Cervantes', 'Dante', 'Einstein', 'Freud', 'Gandhi', 'Hugo']
  const pictures = subjects.flatMap((answer, i) => [
    picture(`${answer}-1`, { answer, accept: [`Autre ${answer}`], difficulty: (i % 3) + 1 }),
    picture(`${answer}-2`, { theme: 'science', answer: `Autre ${answer}`, accept: [] }),
    picture(`${answer}-3`, { theme: 'food', answer: `Photo ${answer}`, accept: [], url: `${commons}/${answer}-1.jpg` }),
  ])
  const library = libraryOf(pictures)
  for (let i = 0; i < 25; i++) {
    const themes = ['people', 'science', 'food']
    const settings = { kinds: ['picture'] as Kind[], themes, packs: ['s'], rounds: 4 }
    const own = table({ library, settings })
    const subject = own.state.star!.key.slice(2).split('-')[0]!
    const asked = new Set<string>()
    for (let n = 0; n < 500 && phase(own) !== 'podium'; n++) {
      if (own.state.current) {
        asked.add(own.state.current.key)
        own.game.markTrack(own.state.current.id, true)
      }
      next(own)
    }
    expect(phase(own)).toBe('podium')
    expect(asked.size).toBeGreaterThan(10)
    for (const key of asked) expect(key).not.toContain(subject)
  }
})

it('[STAR-07] found by nobody, it is shown before the podium', () => {
  const own = table({ settings: { rounds: 3 } })
  for (let i = 0; i < 2; i++) toRanking(own)
  until(own, 'star')
  expect(own.state.roundIndex).toBe(2)
  const { result } = host(own).star!
  expect(result).toEqual({ answer: 'Marie Curie', credit: 'Ada, CC0', by: [], points: 0 })
  expect(everyone(own, score)).toEqual([0, 0, 0, 0])
  const begun = Date.now()
  until(own, 'podium')
  expect(Math.round((Date.now() - begun) / 1000)).toBe(10)
  expect(host(own).star).toBeNull()
})

it('[STAR-07] Stop goes straight to the podium', () => {
  const right = bool(true)
  const ranked = table()
  ask(ranked, [0, right, 1])
  toRanking(ranked)
  propose(ranked, 1, 'Marie Curie')
  ranked.game.admin({ do: 'stop' })
  expect(phase(ranked)).toBe('podium')
  expect(score(ranked, 1)).toBe(500)
  expect(view(ranked, 1).recap!.star).toEqual({ answer: 'Marie Curie', points: 500 })
  expect(view(ranked, 0).recap!.star).toEqual({ answer: 'Marie Curie', points: 0 })

  const asked = table()
  ask(asked, [0, right, 1])
  toRanking(asked)
  propose(asked, 0, 'Simone Veil')
  until(asked, 'question')
  asked.game.admin({ do: 'stop' })
  expect(phase(asked)).toBe('podium')
  expect(view(asked, 0).recap!.star).toEqual({ answer: 'Marie Curie', points: 0 })
})

it('[STAR-08] nothing gives the star away before it is shown', () => {
  const own = table({ settings: { rounds: 3 } })
  const secret = /Curie|Ada, CC0|upload\.wikimedia|curie|order/
  const screens = () => [host(own), ...everyone(own, view)].map((one) => JSON.stringify(one))
  for (let i = 0; i < 100 && phase(own) !== 'star'; i++) {
    for (const screen of screens()) expect(screen).not.toMatch(secret)
    expect(Object.keys(host(own).star!).toSorted()).toEqual(['id', 'named', 'open', 'points', 'result', 'text'])
    next(own)
  }
  expect(phase(own)).toBe('star')
  for (const screen of screens()) {
    expect(screen).toContain('Marie Curie')
    expect(screen).toContain('Ada, CC0')
    expect(screen).not.toContain('upload.wikimedia')
  }
})

it('[STAR-10] the server asks Commons, once, and nobody else', async () => {
  vi.useRealTimers()
  const reply = (body: BodyInit | null, type = 'image/jpeg', status = 200) =>
    new Response(body, { status, headers: { 'content-type': type } })
  const heavy = new Uint8Array(5 * 1024 * 1024)
  const answers: Record<string, () => Response> = {
    good: () => reply('a photo'),
    page: () => reply('<html>', 'text/html'),
    drawing: () => reply('<svg>', 'image/svg+xml'),
    missing: () => reply('gone', 'image/jpeg', 404),
    limited: () => reply('slow down', 'image/jpeg', 429),
    heavy: () => reply(heavy),
    empty: () => reply(null),
  }
  const asked: [string, RequestInit][] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    asked.push([url, init])
    const answer = answers[url.split('/').at(-1)!]
    if (!answer) throw new TypeError('no answer')
    return answer()
  })
  const pictures = new StarPictures()
  for (let i = 0; i < 2; i++) expect(String(await pictures.get(`${commons}/good`))).toBe('a photo')
  expect(asked).toHaveLength(1)
  // Neither a redirection nor an endless wait.
  expect(asked[0]![1]).toMatchObject({ redirect: 'error', signal: expect.any(AbortSignal) })
  for (const name of ['page', 'drawing', 'missing', 'limited', 'heavy', 'empty', 'silent']) {
    expect(await pictures.get(`${commons}/${name}`), name).toBeNull()
  }
  asked.length = 0
  for (const url of [
    'https://image.tmdb.org/good',
    'http://upload.wikimedia.org/good',
    'https://upload.wikimedia.org.example/good',
    'http://127.0.0.1/good',
  ]) {
    expect(await pictures.get(url)).toBeNull()
  }
  expect(asked).toEqual([])
})

it('[STAR-11] another picture takes the place of one that cannot be had', () => {
  const pictures = ['un', 'deux', 'trois', 'quatre'].map((answer) => picture(answer, { answer, accept: [] }))
  const own = table({ library: libraryOf(pictures) })
  const tried = [own.state.star!.key]
  for (const id of [1, 2]) {
    expect(own.game.starSource(id)).toEqual({ url: expect.stringContaining(tried.at(-1)!.slice(2)) })
    // Late news of an older one, or of one that nobody has asked for.
    own.game.starLost(id - 1)
    own.game.starLost(id + 1)
    expect(own.state.star!.id).toBe(id)
    own.game.starLost(id)
    expect(host(own).star!.id).toBe(id + 1)
    expect(own.game.starSource(id)).toBeNull()
    tried.push(own.state.star!.key)
  }
  expect(new Set(tried).size).toBe(3)
  own.game.starLost(3)
  expect(own.state.star).toBeUndefined()
  expect(host(own).star).toBeNull()
  toRanking(own)
  next(own)
  expect(phase(own)).toBe('intro')

  // Drawn at random: once would not show that the pictures already tried are out.
  for (let game = 0; game < 30; game++) {
    const { game: other, state } = table({ library: libraryOf(pictures.slice(0, 3)) })
    const keys = [1, 2, 3].map((id) => {
      const { key } = state.star!
      other.starLost(id)
      return key
    })
    expect(new Set(keys).size).toBe(3)
    other.dispose()
  }

  // The round has two pictures of the pool: the new star is another subject.
  const pool = ['a', 'b', 'c', 'd', 'e'].flatMap((answer) => [
    picture(answer, { answer, accept: [] }),
    picture(`${answer}2`, { answer, accept: [] }),
  ])
  for (let game = 0; game < 30; game++) {
    const { game: other, state } = table({
      library: libraryOf(pool),
      rules: mergeRules({ kinds: { picture: { questions: 2 } } }),
      settings: { kinds: ['picture'], themes: ['people'], packs: ['s'] },
    })
    other.starLost(1)
    const subject = (key: string) => key[2]
    expect(state.round!.keys).toHaveLength(2)
    expect(state.round!.keys.map(subject)).not.toContain(subject(state.star!.key))
    other.dispose()
  }

  const late = table()
  toRanking(late)
  late.game.starLost(1)
  expect(host(late).star).toMatchObject({ id: 1 })
  propose(late, 0, 'Curie')
  next(late)
  expect(score(late, 0)).toBe(500)
})

it('[STAR-12] restarts, and games without a star', () => {
  let own = table()
  toRanking(own)
  propose(own, 0, 'Curie')
  own = reopen(own)
  expect(phase(own)).toBe('ranking')
  expect(view(own, 0).star!.mine).toMatchObject({ text: 'Curie' })
  expect(propose(own, 0, 'Curie')).toBe('star-refused')
  next(own)
  expect(score(own, 0)).toBe(500)
  own = reopen(own)
  expect(phase(own)).toBe('star')
  expect(host(own).star!.result).toMatchObject({ points: 500, by: [{ name: 'Ana' }] })
  next(own)
  expect([phase(own), own.state.roundIndex, score(own, 0)]).toEqual(['intro', 1, 500])

  const goesOn = (from: Table, library?: Library) => {
    const state = JSON.parse(JSON.stringify(from.state)) as GameState
    if (!library) {
      delete state.star
      delete state.settings.star
    }
    const after = reopen(from, state, library)
    expect(host(after).star).toBeNull()
    for (let i = 0; i < 200 && phase(after) !== 'podium'; i++) {
      next(after)
      expect(phase(after)).not.toBe('star')
    }
    expect(phase(after)).toBe('podium')
  }
  const ranked = table()
  toRanking(ranked)
  goesOn(ranked)
  const empty = testLibrary()
  const other = table()
  toRanking(other)
  goesOn(other, empty)
  const shown = table()
  toRanking(shown)
  propose(shown, 0, 'Curie')
  next(shown)
  goesOn(shown, empty)
})

it('[STAR-13] in the journal, and in the summary', () => {
  const own = table({ settings: { rounds: 3 } })
  const right = bool(true)
  ask(own, [0, right, 2])
  toRanking(own)
  propose(own, 0, 'Simone Veil')
  ask(own, [0, right, 2])
  toRanking(own)
  propose(own, 0, 'Curie')
  propose(own, 1, 'Mari Curie')
  ask(own, [0, right, 2])
  until(own, 'podium')
  expect(lines(own, 'star')).toEqual([{ key: 's/curie', text: 'Qui est-ce ?', answer: 'Marie Curie' }])
  expect(lines(own, 'ranking').map(({ star }) => star)).toEqual([
    { left: 7, points: 350 },
    { left: 2, points: 100 },
  ])
  const [first, second, third] = lines(own, 'star-name')
  expect([first!['right'], second!['right'], third!['right']]).toEqual([false, true, true])
  const { rounds, star } = view(own, 0).recap!
  expect(rounds.map(({ points }) => points)).toEqual([75, 75, 75])
  expect(star).toEqual({ answer: 'Marie Curie', points: 100 })
  expect(view(own, 1).recap!.rounds.map(({ points }) => points)).toEqual([0, 0, 0])
  expect(view(own, 2).recap!.star).toEqual({ answer: 'Marie Curie', points: 0 })
  expect(score(own, 0)).toBe(325)

  const { printed, told } = timeline(own)
  for (const text of [
    'hides the mystery star: Marie Curie (s/curie)',
    'Star: 7 tiles, 350 points',
    'says that the star is "Simone Veil": wrong',
    'says that the star is "Mari Curie": right',
    'STAR found by Ana, Bob: +100',
  ]) {
    expect(told).toContain(text)
  }
  expect(printed).not.toMatch(/Ana|Curie|Simone/)

  const never = table({ settings: { rounds: 3 } })
  until(never, 'podium')
  expect(timeline(never).told).toContain('STAR found by nobody: Marie Curie')
})

it.each([0, 1])('[STAR-13] found after a round where nothing counted: %i', (skipped) => {
  const own = table({ settings: { rounds: 3 } })
  const right = bool(true)
  for (let round = 0; round < 3; round++) {
    if (round === skipped) {
      until(own, 'question')
      own.game.admin({ do: 'skip' })
      until(own, 'ranking')
      expect(own.state.roundIndex).toBe(round)
      propose(own, 0, 'Marie Curie')
    } else ask(own, [0, right, 2])
  }
  until(own, 'podium')
  const { rounds, star } = view(own, 0).recap!
  expect(star!.points).toBeGreaterThan(0)
  expect(rounds.map(({ points }) => points)).toEqual([75, 75])
  expect(score(own, 0)).toBe(150 + star!.points)
})

it('[STAR-20] the star comes before the duel, and hides it', () => {
  const own = table({ settings: { rounds: 4, duels: true } })
  ask(own, [0, bool(true), 2])
  until(own, 'ranking')
  own.game.challenge(own.state.duel!.challenger, own.ids[0]!)
  expect(host(own).duel).not.toBeNull()
  propose(own, 0, 'Marie Curie')
  next(own)
  expect(phase(own)).toBe('star')
  expect([host(own).duel, view(own, 0).duel]).toEqual([null, null])
  next(own)
  expect(phase(own)).toBe('intro')
  expect(host(own).duel).toMatchObject({ opponent: { name: 'Ana' } })
  until(own, 'reveal')
  next(own)
  expect(own.state).toMatchObject({ phase: 'intro', roundIndex: 1 })
  expect(host(own).duel).toBeNull()
})

it('[STAR-14] the numbers of the rules file', () => {
  const kinds = { truefalse: { questions: 1 } }
  const star = { tiles: 6, columns: 3, share: 0.5, points: 10, time: 0, rounds: 4 }
  const own = table({ rules: mergeRules({ kinds, star }), settings: { rounds: 4 } })
  const seen: number[][] = []
  for (let i = 0; i < 3; i++) {
    toRanking(own)
    const { open, points } = host(own).star!
    seen.push([open.length, points])
  }
  expect(seen).toEqual([[1, 50], [2, 40], [3, 30]])
  expect(table({ rules: mergeRules({ kinds, star }), settings: { rounds: 3 } }).state.star).toBeUndefined()
  expect(() => mergeRules({ star: { tiles: 0 } })).toThrow('rules.star.tiles')
  expect(() => mergeRules({ star: { columns: 5 } })).toThrow('rules.star.columns')
  expect(() => mergeRules({ star: { share: 1.1 } })).toThrow('rules.star.share')
})

it('[STAR-15] the duration of a game', () => {
  const longer = (rounds: number) => {
    const plan = Array<Kind>(rounds).fill('truefalse')
    const settings: Partial<Settings> = {}
    return estimateSeconds(defaultRules, plan, { ...settings, star: true }) - estimateSeconds(defaultRules, plan, settings)
  }
  expect(longer(8)).toBe(80)
  expect(longer(2)).toBe(0)
})
