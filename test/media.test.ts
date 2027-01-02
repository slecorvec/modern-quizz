import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { clearKey, plainKey, type Library } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { guestKinds, guestsIn, media, mediumOf, type Medium } from '../shared/media.ts'
import { levelsOf } from '../shared/plan.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import { totalOf } from '../shared/total.ts'
import { kinds, questionless, typeOf, type Kind, type PictureQuestion, type Playable, type Question, type Settings } from '../shared/types.ts'
import { ask, browse, everyone, four, gain, give, guess, lobby, nothing, pass, phase, score, setScore, started, toRound, two, typed, until, view, type Choose, type Table } from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const place = (key: string) => Number(/\d+$/.exec(key)![0])
/** Two questions to ask about a picture, and as many answers as pictures. */
const portrait = (one: PictureQuestion, i = place(one.key)): PictureQuestion => ({
  ...one,
  text: i % 2 ? 'Who is it?' : 'Which painting is it?',
  answer: `${i % 2 ? 'Person' : 'Painting'} ${i} ${one.theme}`,
  accept: [],
})
const rich = (perKind = 24) =>
  withQuestions(testLibrary(perKind), (all) => all.map((one) => (one.type === 'picture' ? portrait(one) : one)))
const library = rich()
const only = (...types: Question['type'][]) =>
  withQuestions(library, (all) => all.filter(({ type }) => types.includes(type)))

const set = (over: Partial<Settings> = {}): Partial<Settings> => ({ kinds: ['risk'], rounds: 1, mixed: true, guests: true, ...over })
const find = ({ game }: Table, key: string) => game['find'](key) as Question
const running = (table: Table) => find(table, table.state.current!.key)
const kindOf = (one: Playable) => (one.type === 'game' && one.shows === 'picture' ? 'clear' : one.type)
const isOwn = (kind: string, one: Question) => one.type === typeOf[kind as Kind]
/** The questions of the running round that come from another one, by place. */
const guestsOf = (table: Table) => {
  const { kind, keys } = table.state.round!
  return keys.flatMap((key, i) => (isOwn(kind, find(table, key)) ? [] : i))
}
/** Never the first one, nor two in a row. */
const wellPlaced = (places: number[]) => places.every((at, i) => at > 0 && (i === 0 || at - places[i - 1]! > 1))
/** Goes to the question of the round that is of that type, whatever comes before. */
function reach(table: Table, type: string) {
  for (let i = 0; i < 40; i++) {
    until(table, 'question')
    if (kindOf(running(table)) === type) return
    table.game.admin({ do: 'next' })
    until(table, 'reveal')
    table.game.admin({ do: 'next' })
  }
  throw new Error(`no ${type}`)
}
/** A game of one round whose only welcomed questions are of that type. */
const sources: Record<string, Question['type']> = { clear: 'picture' }
const withOnly = (type: string, own: Question['type'] = 'choice') =>
  withQuestions(only(own, sources[type] ?? (type as Question['type'])), (all) =>
    // Without an artist: only the title is asked.
    all.map((one) => (one.type === 'audio' ? { ...one, artist: undefined } : one)),
  )

const answerOf = (one: Playable) => String((one as { answer: unknown }).answer)
const right: Choose = (table) => four(answerOf(running(table)))(table)
const title: Choose = (table) => typed(answerOf(running(table)))(table)
const wrong: Choose = (table) => {
  const { choices } = table.state.current!.deal!
  return { mode: 'four', choice: (choices.indexOf(answerOf(running(table))) + 1) % 4 }
}

describe('which questions a round welcomes', () => {
  it('[MEDIA-01] one in four, never the first one nor two in a row', () => {
    const shares = { 1: 0, 2: 0, 3: 1, 4: 1, 6: 2, 8: 2, 10: 3, 20: 5 }
    const sizes: [Kind, number, number][] = [
      ...Object.entries(shares).map(([size, count]): [Kind, number, number] => ['risk', Number(size), count]),
      ['hints', 4, 1],
      ['estimate', 5, 1],
    ]
    for (const [kind, size, count] of sizes) {
      const places = new Set<number>()
      for (let i = 0; i < 25; i++) {
        const table = started({ library, settings: set({ kinds: [kind], questions: { [kind]: size } }) })
        const guests = guestsOf(table)
        expect(table.state.round!.keys, `${kind} ${size}`).toHaveLength(size)
        expect(table.state.round!.kind).toBe(kind)
        expect(guests, `${kind} ${size}`).toHaveLength(count)
        expect(wellPlaced(guests), `${guests}`).toBe(true)
        for (const at of guests) places.add(at)
        table.game.dispose()
      }
      // Not always at the same place.
      if (count > 0 && size > 3) expect(places.size, `${kind} ${size}`).toBeGreaterThan(1)
    }
    expect(() => mergeRules({ guests: { share: 0.6 } })).toThrow('rules.guests.share')
    expect(guestsIn(mergeRules({ guests: { share: 0 } }), 8)).toBe(0)
  })

  it('[MEDIA-02] each round welcomes its own kinds', () => {
    const expected: Partial<Record<Kind, string[]>> = {
      risk: ['audio', 'clear', 'clip', 'game'],
      hints: ['picture'],
      estimate: ['year'],
    }
    const asking = kinds.filter((kind) => !questionless(kind))
    for (const kind of asking) {
      const came = new Set<string>()
      for (let i = 0; i < (expected[kind] ? 25 : 4); i++) {
        const table = started({ library, settings: set({ kinds: [kind] }) })
        for (const at of guestsOf(table)) came.add(kindOf(find(table, table.state.round!.keys[at]!)))
        table.game.dispose()
      }
      expect([...came].sort(), kind).toEqual(expected[kind] ?? [])
    }
  })

  it('[MEDIA-02] neither a shared pot nor a duel does', () => {
    const nicks = ['Ana', 'Bob', 'Cleo']
    let pots = 0
    for (let i = 0; i < 10; i++) {
      const table = lobby({ nicks, library, settings: set({ rounds: 3, kinds: ['risk', 'hints'], pot: true }) })
      const seen = new Set<number>()
      browse(table, ({ state }) => {
        if (phase(table) !== 'intro' || seen.has(state.roundIndex)) return
        seen.add(state.roundIndex)
        expect(guestsOf(table).length > 0).toBe(!state.round!.pot)
        if (state.round!.pot) pots++
      })
      table.game.dispose()
    }
    expect(pots).toBe(10)
  })

  it('[MEDIA-03] a support that is off is in no round', () => {
    const every = kinds.filter((kind) => kind !== 'sudoku')
    const alone: Record<Medium, Kind[]> = { sound: ['music'], picture: ['picture'], video: ['film', 'year', 'witness'] }
    for (const off of [['sound'], ['picture'], ['video'], [...media]] as Medium[][]) {
      const on = media.filter((one) => !off.includes(one))
      const played = new Set<Kind>()
      const seen = new Set<Medium>()
      for (const list of [every, every, ['risk'] as Kind[]]) {
        const table = lobby({ library, settings: set({ kinds: list, rounds: 17, media: on }) })
        browse(table, ({ state }) => {
          played.add(state.round!.kind as Kind)
          for (const key of state.round!.keys) {
            const one = find(table, key)
            const medium = one && 'theme' in one ? mediumOf(one) : null
            if (medium) seen.add(medium)
          }
        })
        table.game.dispose()
      }
      expect([...seen].sort(), `without ${off}`).toEqual([...on].sort())
      for (const medium of off) for (const kind of alone[medium]) expect(played).not.toContain(kind)
      expect(played.has('videogame')).toBe(on.includes('sound') || on.includes('picture'))
      for (const medium of on) expect(alone[medium].some((kind) => played.has(kind))).toBe(true)
    }
  })

  it('[MEDIA-04] in their own rounds only, and a game saved before', () => {
    const own = (table: Table) =>
      browse(table, ({ state }) => expect(state.round!.keys.filter((key) => !isOwn(state.round!.kind, find(table, key)))).toEqual([]))
    own(lobby({ library, settings: set({ kinds: ['risk', 'hints', 'estimate', 'music', 'picture', 'film'], rounds: 6, guests: false }) }))

    const table = started({ library, settings: { kinds: ['risk', 'music'], rounds: 2, mixed: true } })
    until(table, 'question')
    expect(table.state.settings).not.toHaveProperty('guests')
    expect(table.state.settings).not.toHaveProperty('media')
    const saved = JSON.parse(JSON.stringify(table.state)) as Table['state']
    table.game.dispose()
    const game = new Game(saved, library, defaultRules, table.events)
    game.restore()
    const next: Table = { ...table, game, state: saved }
    const played = new Set<string>()
    for (let i = 0; i < 300 && phase(next) !== 'podium'; i++) {
      played.add(saved.round!.kind)
      expect(guestsOf(next)).toEqual([])
      if (saved.current) game.markTrack(saved.current.id, true)
      game.admin({ do: saved.paused ? 'resume' : 'next' })
      pass(next, 0.25)
    }
    expect(phase(next)).toBe('podium')
    expect(played).toEqual(new Set(['risk', 'music']))
  })
})

describe('a welcomed question keeps its rules', () => {
  it.each([['audio', 25], ['clip', 30], ['game', 30], ['clear', 30]] as const)('[MEDIA-05] in choose your risk: %s', (type, limit) => {
    const kind = type === 'audio' ? 'music' : type === 'clip' ? 'film' : 'videogame'
    expect(defaultRules.kinds[kind].limit).toBe(limit)
    const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eva']
    const table = started({ nicks, library: withOnly(type), settings: set() })
    for (const [i] of nicks.entries()) setScore(table, i, 100)
    reach(table, type)
    expect(view(table, 0).question).toMatchObject({ kind, limit })
    // No choice between two, as in the own questions of the round.
    give(table, 0, two(answerOf(running(table))), 0)
    expect(view(table, 0).answer).toBeNull()
    ask(table, [0, right, 2], [1, title, 2], [2, wrong, 2], [3, nothing, 2])
    expect(everyone(table, gain)).toEqual([150, 225, -25, 0, 0])
    expect(table.state.history.at(-1)).toMatchObject({ kind, host: 'risk' })
  })

  it('[MEDIA-05] in four hints and estimate', () => {
    const hidden = started({ library: withOnly('picture', 'hints'), settings: set({ kinds: ['hints'] }) })
    reach(hidden, 'picture')
    expect(view(hidden, 0).question).toMatchObject({ kind: 'picture', limit: 30 })
    ask(hidden, [0, title, 12])
    expect(gain(hidden, 0)).toBe(70)

    const year = started({ library: withOnly('year', 'estimate'), settings: set({ kinds: ['estimate'] }) })
    reach(year, 'year')
    expect(view(year, 0).question).toMatchObject({ kind: 'year', limit: 25 })
    ask(year, [0, guess(1984), 2])
    expect(gain(year, 0)).toBe(150)
  })

  it('[MEDIA-05] in a team', () => {
    const teams = { Reds: [0, 1], Blues: [2, 3] }
    const table = started({ nicks: ['Ana', 'Bob', 'Cleo', 'Dan'], teams, library: withOnly('picture', 'hints'), settings: set({ kinds: ['hints'] }) })
    reach(table, 'picture')
    ask(table, [0, title, 5], [1, typed('Nobody'), 5], [2, typed('Nobody'), 5])
    // Those of the hidden picture: three quarters with a wrong answer, nothing to lose.
    expect([gain(table, 0), gain(table, 2)]).toEqual([75, 0])
  })

  it.each([true, false])('[MEDIA-06] what the screens say, every theme mixed: %s', (mixed) => {
    const table = started({ library: withOnly('audio'), settings: set({ mixed }) })
    reach(table, 'audio')
    const look = () => {
      for (const one of [view(table, 0), table.game.hostView()]) {
        expect(one.round).toMatchObject({ index: 0, kind: 'risk', theme: mixed ? null : expect.any(String) as string })
        expect(one.question).toMatchObject({ kind: 'music', theme: (find(table, key) as Question).theme })
      }
    }
    const { key } = table.state.current!
    look()
    table.game.admin({ do: 'next' })
    until(table, 'reveal')
    look()
  })

  it('[MEDIA-06] the kind of the question that loads', () => {
    const table = started({ library: withOnly('clip'), settings: set() })
    table.playsMusic = false
    const at = guestsOf(table)[0]!
    for (let i = 0; i < 200 && table.state.round!.index < at; i++) {
      expect(view(table, 0).loads).toBe(phase(table) === 'loading' ? 'risk' : null)
      table.game.admin({ do: 'next' })
    }
    until(table, 'loading')
    for (const one of [view(table, 0), table.game.hostView()]) expect(one).toMatchObject({ loads: 'film', question: null, round: { kind: 'risk' } })
  })
})

describe('clear pictures', () => {
  it('[MEDIA-07] nothing tells the answer before the reveal', () => {
    const table = started({ library: withOnly('clear'), settings: set() })
    reach(table, 'clear')
    const { key, url, answer } = running(table) as Question & { url: string; answer: string }
    const { id } = table.state.current!
    const main = table.game.hostView()
    expect(JSON.stringify([view(table, 0), table.events.prepare.mock.lastCall])).not.toMatch(/https:|Ada|clear:|t\/\w+-p\d/)
    expect(view(table, 0).question).toMatchObject({ kind: 'videogame', shows: 'picture', choices: expect.arrayContaining([answer]) as string[] })
    expect(view(table, 0).solution).toBeNull()
    expect(main.picture).toEqual({ id, url, effect: 'none' })
    expect([main.solution, main.spread, main.question!.choices]).toEqual([null, null, undefined])
    expect(JSON.stringify(main)).not.toMatch(/Ada|clear:/)
    expect(JSON.stringify(main)).not.toContain(answer)
    ask(table, [0, right, 2])
    for (const one of [view(table, 0), table.game.hostView()]) {
      expect(one.solution).toMatchObject({ answer, credit: 'Ada, CC BY 4.0' })
      expect(one.question!.choices).toContain(answer)
    }
    expect(table.game.hostView().revealed).toMatchObject({ url })
    expect(JSON.stringify(view(table, 0))).not.toContain(url)
    expect(key).toBe(clearKey(plainKey(key)))
  })

  it('[MEDIA-07] the file of a pack', () => {
    const files = withQuestions(library, (all) =>
      all.flatMap((one) => (one.type === 'choice' ? one : one.type === 'picture' ? { ...one, url: undefined, file: 'a.png', from: 'x' } as Question : [])))
    files.packs[0]!.media = '/packs/t'
    const key = files.packs[0]!.questions['fr']!.find(({ type }) => type === 'picture')!.key
    expect(files.file('fr', key)).toMatch(/a\.png$/)
    expect(files.file('fr', clearKey(key))).toBe(files.file('fr', key))
  })

  it('[MEDIA-08] the wrong choices answer the same question', () => {
    const odd = (i: number, over: object) => ({ type: 'picture', theme: 'one', difficulty: 1, text: 'Who is it?', answer: `Odd ${i}`, url: `https://upload.wikimedia.org/odd${i}.jpg`, credit: 'Ada', key: `t/odd-${i}`, ...over }) as Question
    const mixed = withQuestions(library, (all) => [
      ...all.filter(({ type, theme, key }) => theme === 'one' && (type === 'choice' || (type === 'picture' && place(key) < 12))),
      odd(1, { effect: 'silhouette' }),
      odd(2, { effect: 'brand' }),
      odd(3, { url: undefined, tmdb: 12 }),
      // Three answers only.
      ...[4, 5, 6].map((i) => odd(i, { text: 'Which dish is it?' })),
    ])
    const came = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const table = started({ library: mixed, settings: set({ questions: { risk: 20 }, difficulty: 'easy' }) })
      for (const at of guestsOf(table)) {
        const one = find(table, table.state.round!.keys[at]!) as Question & { answer: string }
        came.add(one.answer)
        table.state.round!.index = at
        table.game['deal']()
        const { choices } = table.state.current!.deal!
        expect(new Set(choices).size).toBe(4)
        expect(choices).toContain(one.answer)
        const like = one.text === 'Who is it?' ? /^(Person|Odd 1)/ : /^Painting/
        for (const choice of choices) expect(choice).toMatch(like)
        if (one.answer === 'Odd 1') expect(table.game['pictureView']()).toMatchObject({ effect: 'none' })
      }
      table.game.dispose()
    }
    expect(came).toContain('Odd 1')
    for (const i of [2, 3, 4, 5, 6]) expect(came).not.toContain(`Odd ${i}`)
  })

  it('[MEDIA-09] no picture, music, clip or game twice', () => {
    // The first pictures are also clues of games.
    const shared = withQuestions(rich(12), (all) =>
      all.map((one) => (one.type === 'game' && one.shows === 'screenshot' ? { ...one, url: `https://upload.wikimedia.org/${one.theme}/${place(one.key)}.jpg` } : one)))
    for (let i = 0; i < 12; i++) {
      const table = lobby({ library: shared, settings: set({ kinds: ['picture', 'videogame', 'risk', 'hints'], rounds: 20 }) })
      const seen: string[] = []
      let last = 0
      let clear = 0
      browse(table, ({ state }) => {
        if (phase(table) !== 'question' || state.current!.id === last) return
        last = state.current!.id
        const one = running(table) as Question & { url?: string; answer: unknown }
        if (kindOf(one) === 'clear') clear++
        if (mediumOf(one)) seen.push(one.url ?? `${one.type} ${String(one.answer)}`)
      })
      expect(new Set(seen).size).toBe(seen.length)
      expect(seen.length).toBeGreaterThan(30)
      expect(clear).toBeGreaterThan(0)
      table.game.dispose()
    }
  })
})

describe('the draw', () => {
  it('[MEDIA-10] the theme, the sub-themes and the levels', () => {
    const levels = { easy: [1, 2], hard: [3, 4, 5] }
    const graded = withQuestions(library, (all) =>
      all.map((one) => ({ ...one, difficulty: (place(one.key + (one.key === 't/small' ? '0' : '')) % 5) + 1 }) as Question))
    for (const difficulty of ['easy', 'hard'] as const) {
      for (let i = 0; i < 10; i++) {
        const table = started({ library: graded, settings: set({ mixed: false, difficulty, themes: ['one', 'two'] }) })
        const { keys, theme } = table.state.round!
        expect(guestsOf(table)).toHaveLength(2)
        for (const key of keys) {
          expect(['one', 'two']).toContain(theme)
          expect(find(table, key).theme).toBe(theme)
          expect(levels[difficulty]).toContain(find(table, key).difficulty)
        }
        table.game.dispose()
      }
    }
  })

  it('[MEDIA-10] a level that moves in the middle of a round', () => {
    const graded = withQuestions(library, (all) => all.map((one, i) => ({ ...one, difficulty: (i % 5) + 1 }) as Question))
    for (let i = 0; i < 6; i++) {
      const table = started({ library: graded, settings: set({ adaptive: true, questions: { risk: 12 } }) })
      const places = guestsOf(table)
      expect(places).toHaveLength(3)
      let redrawn = 0
      for (let at = 0; at < 11; at++) {
        const before = table.state.round!.keys.slice(at + 1).join()
        until(table, 'question')
        const level = table.state.level!
        ask(table, [0, kindOf(running(table)) === 'audio' ? nothing : right, 1])
        if (table.state.level !== level && table.state.round!.keys.slice(at + 1).join() !== before) redrawn++
        expect(guestsOf(table)).toEqual(places)
        expect(table.state.round!.keys).toHaveLength(12)
        expect(new Set(table.state.round!.keys.map(plainKey)).size).toBe(12)
        table.game.admin({ do: 'next' })
      }
      expect(redrawn).toBeGreaterThan(1)
      table.game.dispose()
    }
  })

  it('[MEDIA-10] a quick answer, by the limit of its kind', () => {
    const table = started({ library: withOnly('clip'), settings: set({ adaptive: true }) })
    while (table.state.round!.index < guestsOf(table)[0]!) table.game.admin({ do: 'next' })
    until(table, 'question')
    const level = table.state.level!
    // Half of 30 seconds, and more than half of 25.
    ask(table, [0, right, 14])
    expect(table.state.level).toBe(level + 0.5)
  })

  it('[MEDIA-11] never one that a round to come needs', () => {
    const count = (perTheme: number, over: Partial<Settings> = {}, themes = ['one', 'two', 'three']) => {
      const some = withQuestions(library, (all) =>
        all.filter(({ type, key, theme }) => type === 'hints' || (type === 'picture' && place(key) < perTheme && themes.includes(theme))))
      const table = lobby({ library: some, settings: set({ kinds: ['hints', 'picture'], rounds: 2, questions: { hints: 4, picture: 6 }, ...over }) })
      table.game.admin({ do: 'start' })
      // That round first.
      if (table.state.round!.kind !== 'hints') return { table, first: false, guests: 0 }
      return { table, first: true, guests: guestsOf(table).length }
    }
    const many = (...given: Parameters<typeof count>) => {
      const all = Array.from({ length: 30 }, () => count(...given)).filter(({ first }) => first)
      expect(all.length).toBeGreaterThan(3)
      for (const { table } of all) {
        toRound(table, 1)
        expect(table.state.round).toMatchObject({ kind: 'picture', size: 6 })
        table.game.dispose()
      }
      return new Set(all.map(({ guests }) => guests))
    }
    // Three themes of 2: just the 6 of the round; of 4: twice as many.
    expect(many(2)).toEqual(new Set([0]))
    expect(many(4)).toEqual(new Set([1]))
    // A round of one theme needs all of this one.
    expect(many(6, { mixed: false }, ['one'])).toEqual(new Set([0]))
    expect(many(12, { mixed: false, themes: ['one'] }, ['one'])).toEqual(new Set([1]))
    // Plenty in the other theme change nothing for this one.
    const uneven = withQuestions(library, (all) =>
      all.filter(({ type, key, theme }) => theme !== 'three' && (type === 'hints' || (type === 'picture' && (theme === 'two' || place(key) < 6)))))
    const byTheme = new Map<string, Set<number>>()
    for (let i = 0; i < 40; i++) {
      const table = started({ library: uneven, settings: set({ kinds: ['hints', 'picture'], rounds: 2, mixed: false, questions: { hints: 4, picture: 6 } }) })
      const { kind, theme } = table.state.round!
      if (kind === 'hints') byTheme.set(theme!, (byTheme.get(theme!) ?? new Set()).add(guestsOf(table).length))
      table.game.dispose()
    }
    expect(byTheme).toEqual(new Map([['one', new Set([0])], ['two', new Set([1])]]))
    // Nothing comes after the last round.
    const last = count(2)
    last.table.game.dispose()
    const some = withQuestions(library, (all) => all.filter(({ type, key }) => type === 'hints' || (type === 'picture' && place(key) < 2)))
    const alone = started({ library: some, settings: set({ kinds: ['hints'] }) })
    expect(guestsOf(alone)).toHaveLength(1)
  })

  it('[MEDIA-12] without a fitting one, or with few own questions', () => {
    const ordinary = started({ library: only('choice'), settings: set() })
    expect([ordinary.state.round!.keys.length, guestsOf(ordinary).length]).toEqual([8, 0])
    const few = withQuestions(library, (all) => all.filter((one) => one.type === 'clip' || (one.type === 'choice' && one.theme === 'one' && place(one.key) < 3)))
    const short = started({ library: few, settings: set() })
    expect([short.state.round!.keys.length, guestsOf(short).length]).toEqual([4, 1])
  })

  it('[MEDIA-13] one that cannot be played', () => {
    const table = started({ library: only('choice', 'audio', 'clip'), settings: set() })
    table.playsMusic = false
    const at = guestsOf(table)[0]!
    while (table.state.round!.index < at) table.game.admin({ do: 'next' })
    until(table, 'loading')
    const { type } = running(table)
    const refuse = () => table.game.markTrack(table.state.current!.id, false)
    const keys = new Set([running(table).key])
    for (let i = 0; i < 2; i++) {
      refuse()
      expect(running(table).type).toBe(type)
      keys.add(running(table).key)
    }
    expect(keys.size).toBe(3)
    refuse()
    expect(running(table).type).toBe('choice')
    expect(table.state.round!.keys).toHaveLength(8)
    expect(new Set(table.state.round!.keys).size).toBe(8)
    until(table, 'question')
    expect(table.state.round!.index).toBe(at)
    expect(score(table, 0)).toBe(0)

    // None of that kind is left, and a picture is late.
    const few = withQuestions(library, (all) => all.filter((one) => one.type === 'choice' || (one.type === 'picture' && one.theme === 'one' && one.text === 'Who is it?' && place(one.key) < 8)))
    const late = started({ library: few, settings: set({ questions: { risk: 4 } }) })
    late.playsMusic = false
    while (late.state.round!.index < guestsOf(late)[0]!) late.game.admin({ do: 'next' })
    until(late, 'loading')
    expect(kindOf(running(late))).toBe('clear')
    pass(late, 5)
    expect(phase(late)).toBe('loading')
    late.game.markTrack(late.state.current!.id, true)
    expect(phase(late)).toBe('reading')
  })

  it('[MEDIA-13] an ordinary question at once when none of that kind is left', () => {
    const few = withQuestions(library, (all) => all.filter((one) => one.type === 'choice' || (one.type === 'clip' && one.theme === 'one' && place(one.key) < 4)))
    const table = started({ library: few, settings: set({ questions: { risk: 20 } }) })
    table.playsMusic = false
    expect(guestsOf(table)).toHaveLength(4)
    while (table.state.round!.index < guestsOf(table)[0]!) table.game.admin({ do: 'next' })
    until(table, 'loading')
    table.game.markTrack(table.state.current!.id, false)
    expect(running(table).type).toBe('choice')
    expect(table.state.round!.keys).toHaveLength(20)
  })

  it.each([true, false])('[MEDIA-13] the ordinary question is a new one, when there is one: %s', (left) => {
    const few = withQuestions(library, (all) =>
      all.filter((one) => (one.type === 'choice' && (one.theme === 'two' || (one.theme === 'one' && place(one.key) < (left ? 7 : 6)))) || (one.type === 'clip' && one.theme === 'one')))
    for (let i = 0; i < 8; i++) {
      const table = started({ library: few, settings: set({ mixed: false, themes: ['one'] }) })
      table.playsMusic = false
      const at = guestsOf(table)[0]!
      while (table.state.round!.index < at) table.game.admin({ do: 'next' })
      until(table, 'loading')
      for (let n = 0; n < 3; n++) table.game.markTrack(table.state.current!.id, false)
      expect(table.state.round!.keys).toHaveLength(left ? 8 : 7)
      expect(new Set(table.state.round!.keys).size).toBe(left ? 8 : 7)
      expect(guestsOf(table)).toHaveLength(1)
      expect(table.state.round!.keys.every((key) => find(table, key).theme === 'one')).toBe(true)
      expect(table.state.round!.index).toBe(at)
      expect(['loading', 'reading']).toContain(phase(table))
      table.game.dispose()
    }
  })

  it('[MEDIA-14] the difficulty still rises', () => {
    const graded = withQuestions(library, (all) => all.map((one, i) => ({ ...one, difficulty: (i % 3) + 1 }) as Question))
    let even = 0
    for (let i = 0; i < 40; i++) {
      const table = started({ library: graded, settings: set() })
      const levels = table.state.round!.keys.map((key) => find(table, key).difficulty)
      const guests = guestsOf(table)
      expect(guests).toHaveLength(2)
      const own = levels.filter((_, at) => !guests.includes(at))
      expect(own).toEqual(own.toSorted((a, b) => a - b))
      // Easy ones, that cannot be first nor two in a row, are the only ones to disturb it.
      if (levels.join() === levels.toSorted((a, b) => a - b).join()) even++
      table.game.dispose()
    }
    expect(even).toBeGreaterThan(20)
  })
})

describe('the rest of the game', () => {
  const reopen = (table: Table, from: Library) => {
    const state = JSON.parse(JSON.stringify(table.state)) as Table['state']
    table.game.dispose()
    const game = new Game(state, from, defaultRules, table.events)
    game.restore()
    return { ...table, game, state }
  }

  it('[MEDIA-15] the server restarts, a flag, and the counts', () => {
    const from = withOnly('clear')
    let table = started({ library: from, settings: set() })
    const { keys } = table.state.round!
    expect(guestsOf(table)).toHaveLength(2)
    table = reopen(table, from)
    expect(table.state.round!.keys).toEqual(keys)
    table.game.admin({ do: 'resume' })
    reach(table, 'clear')
    const { key } = table.state.current!
    expect(view(table, 0).question).toMatchObject({ kind: 'videogame', shows: 'picture', limit: 30 })
    expect(give(table, 0, right, 1)).toBe(true)
    until(table, 'reveal')
    expect(table.events.asked).toHaveBeenLastCalledWith(plainKey(key), 1, 1)
    table = reopen(table, from)
    expect(phase(table)).toBe('reveal')
    expect(table.game.hostView().question).toMatchObject({ kind: 'videogame', limit: 30 })
    table.game.flag(table.ids[0]!)
    expect(table.events.flagged.mock.lastCall![0]).toBe(plainKey(key))
    expect(table.events.log.mock.calls.some(([, fields]) => JSON.stringify(fields).includes(key))).toBe(true)
  })

  it('[MEDIA-16] in the summary, under the name of the round', () => {
    const table = started({ library: withOnly('audio'), settings: set() })
    for (let i = 0; i < 8; i++) {
      until(table, 'question')
      const guest = running(table).type === 'audio'
      ask(table, [0, guest ? wrong : (one) => four('Danube')(one), 2])
      table.game.admin({ do: 'next' })
    }
    until(table, 'podium')
    expect(view(table, 0).recap).toMatchObject({ right: 6, missed: 2, bestKind: 'risk' })

    const years = started({ library: withOnly('year', 'estimate'), settings: set({ kinds: ['estimate'], questions: { estimate: 3 } }) })
    for (let i = 0; i < 3; i++) {
      until(years, 'question')
      ask(years, [0, running(years).type === 'year' ? guess(1900) : guess(200), 2])
      years.game.admin({ do: 'next' })
    }
    until(years, 'podium')
    // Three questions of the round are needed for a best kind.
    expect(view(years, 0).recap).toMatchObject({ right: 2, missed: 1, bestKind: 'estimate' })
  })

  it('[MEDIA-17] the folder of the admin', () => {
    const files = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => `Musique/${name.repeat(4)} - Song ${name}.mp3`)
    const written = withQuestions(testLibrary(24, ['music', 'two']), (all) => all.filter(({ type }) => type === 'choice'))
    const own = (over: Partial<Settings>) => lobby({ library: written, settings: set({ themes: ['music', 'two'], ownMusic: true, ...over }) })
    for (const over of [{ media: ['picture', 'video'] as Medium[] }, { guests: false }]) {
      const table = own(over)
      table.game.admin({ do: 'start' })
      expect(phase(table)).toBe('intro')
      expect(guestsOf(table)).toEqual([])
      table.game.dispose()
    }
    // Tracks chosen all the same.
    const silent = own({ media: ['picture', 'video'] })
    silent.game.setTracks(files)
    silent.game.admin({ do: 'start' })
    expect(guestsOf(silent)).toEqual([])
    const table = own({})
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('lobby')
    table.game.setTracks(files)
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('intro')
    expect(guestsOf(table)).toHaveLength(2)
  })

  describe('a duel leaves enough to the rounds to come', () => {
    /** At the first ranking, with so many questions with choices, all at the level of the game. */
    const at = (count: number, plan: Kind[], over: Partial<Settings> = {}, pot?: number) => {
      let kept = 0
      const some = withQuestions(library, (all) => all.filter((one) => one.type === 'clip' || one.type === 'truefalse' || (one.type === 'choice' && kept++ < count)))
      const table = started({ nicks: ['Ana', 'Bob', 'Cleo'], library: some, settings: set({ kinds: ['truefalse'], rounds: plan.length, duels: true, ...over }) })
      table.state.settings.kinds = [...new Set(plan)]
      table.state.plan = plan
      if (pot !== undefined) table.state.pot = pot
      pass(table, 0.25)
      setScore(table, 1, 100)
      setScore(table, 2, 200)
      for (let i = 0; i < 99 && phase(table) !== 'ranking'; i++) {
        pass(table, 0.25)
        table.game.admin({ do: 'next' })
      }
      return table
    }
    const offered = (table: Table) => table.game.hostView().last?.can.includes('duel') ?? false
    /** The duel is played, then the round that had been announced. */
    const played = (table: Table) => {
      const { nextKind } = table.game.hostView()
      expect(table.game.challenge(table.state.last!, table.ids[2]!)).toBeNull()
      for (let i = 0; i < 99 && table.state.roundIndex < 1; i++) table.game.admin({ do: 'next' })
      expect(table.events.log.mock.calls.filter(([name]) => name === 'duel-theme')).toHaveLength(1)
      expect(table.state.round!.kind).toBe(nextKind)
      return table.state.round!.keys
    }

    it('[MEDIA-18] the first round of its kind', () => {
      // Eight questions, of which two are clips.
      expect(offered(at(6, ['truefalse', 'risk']))).toBe(false)
      const more = at(7, ['truefalse', 'risk'])
      expect(offered(more)).toBe(true)
      expect(played(more)).toHaveLength(8)
    })

    it('[MEDIA-18] another round of its kind, a shared pot, a round of one theme', () => {
      // As if the first round had been one.
      const again: Kind[] = ['risk', 'risk']
      expect(at(8, again).game.hostView().nextKind).toBe('risk')
      expect(offered(at(8, again))).toBe(false)
      expect(offered(at(9, again))).toBe(true)
      expect(played(at(9, again))).toHaveLength(8)
      for (const [over, pot] of [[{ pot: true }, 1], [{ mixed: false }, undefined]] as const) {
        for (const count of [7, 8]) expect(offered(at(count, ['truefalse', 'risk'], over, pot)), `${count} ${pot}`).toBe(false)
        expect(offered(at(9, ['truefalse', 'risk'], over, pot))).toBe(true)
      }
    })

    it('[MEDIA-18] a rising ladder after it', () => {
      // Fifteen for the ladder, and six to eight for the round.
      for (const count of [21, 22, 23]) expect(offered(at(count, ['truefalse', 'risk', 'ladder'])), `${count}`).toBe(false)
      expect(offered(at(24, ['truefalse', 'risk', 'ladder']))).toBe(true)
    })
  })

  it('[MEDIA-25] the double of a duel, and an action, on a music', () => {
    const table = started({ nicks: ['Ana', 'Bob'], library: withOnly('audio'), settings: set({ actions: true }) })
    reach(table, 'audio')
    table.state.doubled = [{ side: table.ids[1]! }]
    table.state.bought = [{ team: table.ids[0]!, do: 'steal', target: table.ids[1]!, free: false, by: table.ids[0]!, nick: 'Ana' }]
    const before = everyone(table, score)
    ask(table, [0, right, 1], [1, right, 1])
    expect(everyone(table, gain)).toEqual([150 + 150, 300 - 150])
    expect(everyone(table, score)).toEqual(before.map((points, i) => points + [300, 150][i]!))
  })

  it('[MEDIA-25] a round put in the place of another one', () => {
    const table = started({ nicks: ['Ana', 'Bob'], library, settings: set({ kinds: ['truefalse'], rounds: 4, mixed: false }) })
    table.state.settings.kinds = ['truefalse', 'flags', 'risk']
    table.state.plan = ['truefalse', 'flags', 'risk', 'truefalse']
    pass(table, 0.25)
    setScore(table, 1, 100)
    for (let i = 0; i < 99 && phase(table) !== 'ranking'; i++) {
      pass(table, 0.25)
      table.game.admin({ do: 'next' })
    }
    const last = table.ids[0]!
    table.game.chooseRound(last, 'risk')
    const theme = table.state.themeChoice!.options[1]!
    table.game.chooseTheme(last, theme)
    toRound(table, 1)
    expect(table.state.round).toMatchObject({ kind: 'risk', theme })
    expect(table.state.round!.keys).toHaveLength(8)
    expect(guestsOf(table)).toHaveLength(2)
    for (const key of table.state.round!.keys) expect(find(table, key).theme).toBe(theme)
  })

  it('[MEDIA-24] the kinds whose rules apply', () => {
    expect(guestKinds({ kinds: ['risk'], guests: true })).toEqual(['music', 'film', 'videogame'])
    expect(guestKinds({ kinds: ['risk'], guests: true, media: ['picture'] })).toEqual(['videogame'])
    expect(guestKinds({ kinds: ['hints', 'estimate', 'year'], guests: true })).toEqual(['picture'])
    expect(guestKinds({ kinds: ['risk'] })).toEqual([])
    expect(lobby({ library, settings: set({ kinds: ['risk', 'music'], media: [] }) }).game.options()).toMatchObject({ kinds: ['risk'], guests: [] })
  })
})

describe('the packs of the repository', () => {
  const real = loadLibrary([new URL('../packs', import.meta.url).pathname]).library
  const every = kinds.filter((kind) => kind !== 'sudoku')
  const whole = (over: Partial<Settings>): Settings => ({
    ...{ lang: 'fr', difficulty: 'normal', kinds: every, rounds: 8, adaptive: true, mixed: true, guests: true },
    ...{ lastDouble: false, teams: false, actions: false, pot: false },
    themes: real.themes.map(({ id }) => id),
    packs: real.packs.map(({ name }) => name),
    ...over,
  })
  const stockOf = (settings: Settings) =>
    new Map(
      kinds.map((kind) => {
        const list = questionless(kind) ? [] : real.available(settings, kind, new Set(), levelsOf(defaultRules, settings))
        return [kind, new Map([...Map.groupBy(list, ({ theme }) => theme)].map(([id, { length }]) => [id, length]))]
      }),
    )
  /** Plays it whole; what the invariants say of each of its rounds. */
  function play(settings: Settings) {
    const table = lobby({ library: real, settings })
    const seen: string[] = []
    const rounds: { kind: string; asked: number; guests: number }[] = []
    let last = 0
    browse(table, ({ state }) => {
      const { kind, keys, theme } = state.round!
      if (phase(table) === 'intro' && rounds.length === state.roundIndex) {
        const guests = guestsOf(table)
        rounds.push({ kind, asked: keys.length, guests: questionless(kind as Kind) || kind === 'ladder' ? 0 : guests.length })
        if (['risk', 'hints', 'estimate'].includes(kind)) {
          expect(wellPlaced(guests), `${kind}: ${guests}`).toBe(true)
          expect(guests.length).toBeLessThanOrEqual(guestsIn(defaultRules, keys.length))
          for (const key of keys) if (theme) expect(find(table, key).theme).toBe(theme)
        }
      }
      if (phase(table) !== 'question' || state.current!.id === last) return
      last = state.current!.id
      const one = running(table) as Question & { url?: string; youtube?: string }
      if (!('theme' in one)) return
      const medium = mediumOf(one)
      if (medium) expect(settings.media ?? media).toContain(medium)
      seen.push(one.url ?? plainKey(one.key))
    })
    expect(new Set(seen).size).toBe(seen.length)
    table.game.dispose()
    return rounds
  }

  it('[MEDIA-19] whole games', { timeout: 120_000 }, () => {
    for (const lang of ['fr', 'en'] as const) {
      for (const mixed of [true, false]) {
        for (const rounds of [1, 4, 8, 20]) {
          const played = play(whole({ lang, mixed, rounds }))
          if (rounds < 8 || !mixed || lang === 'en') continue
          for (const { kind, asked, guests } of played) {
            if (['risk', 'hints', 'estimate'].includes(kind)) expect(guests, `${rounds} ${kind}`).toBe(guestsIn(defaultRules, asked))
          }
        }
      }
    }
    for (const off of media) {
      const rounds = play(whole({ media: media.filter((one) => one !== off), rounds: 17 }))
      expect(rounds.length).toBe(17)
    }
    expect(play(whole({ media: [], rounds: 8 })).every(({ guests }) => guests === 0)).toBe(true)
  })

  it('[MEDIA-19] as many questions as announced', () => {
    let exact = 0
    for (const list of [['risk'], ['hints'], ['estimate'], ['risk', 'hints', 'estimate']] as Kind[][]) {
      for (const rounds of [1, 3, 6]) {
        for (const mixed of [true, false]) {
          const settings = whole({ kinds: list, rounds, mixed })
          const total = totalOf(defaultRules, settings, stockOf(settings))
          if (!total.exact) continue
          exact++
          expect(play(settings).reduce((sum, { asked }) => sum + asked, 0), `${list} ${rounds} ${mixed}`).toBe(total.count)
        }
      }
    }
    expect(exact).toBeGreaterThan(10)
  })
})
