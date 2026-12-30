import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { miniKey } from '../shared/minigames.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Kind } from '../shared/types.ts'
import {
  ask,
  bool,
  chain,
  everyone,
  gain,
  guess,
  nothing,
  pass,
  phase,
  score,
  setScore,
  side,
  song,
  started,
  taps,
  teamId,
  until,
  view,
  words,
  type Table,
} from './engine.ts'
import { links, testLibrary } from './helpers.ts'
import { timeline } from './told.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const right = bool(true)
const wrong = bool(false)
const two = { truefalse: { questions: 2 }, estimate: { questions: 2 }, music: { questions: 2 } }
const rules = mergeRules({ kinds: two })
type Options = NonNullable<Parameters<typeof started>[0]>

/** Rounds of two questions of true or false, with bonus tokens. */
function table({ settings, ...others }: Options = {}): Table {
  const own = started({
    nicks: ['Ana', 'Bob', 'Cleo'],
    rules,
    settings: { kinds: ['truefalse'], tokens: true, rounds: 4, ...settings },
    ...others,
  })
  pass(own, 0.25)
  return own
}
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
const place = (own: Table, i: number, on = true) => own.game.placeToken(own.ids[i]!, on)
const left = (own: Table, i: number) => view(own, i).token!.left
const named = (own: Table) => host(own).tokens.map(({ name }) => name)
/** The intro of the next round of the game. */
function toIntro(own: Table) {
  do next(own)
  while (phase(own) !== 'intro')
}
function reopen(own: Table, state = JSON.parse(JSON.stringify(own.state)) as GameState): Table {
  own.game.dispose()
  const game = new Game(state, testLibrary(), own.game['rules'], own.events)
  game.restore()
  return { ...own, state, game }
}
const lines = (own: Table, event: string) =>
  own.events.log.mock.calls.filter(([name]) => name === event).map(([, fields]) => fields!)

it('[TOKEN-01] a token is placed and taken back during the intro only', () => {
  const own = table()
  expect(view(own, 0).token).toEqual({ left: 3, open: true, by: null, own: false, back: false })
  for (let tap = 0; tap < 2; tap++) {
    expect(place(own, 0)).toBeNull()
    expect(view(own, 0).token).toMatchObject({ left: 2, by: 'Ana', own: true })
  }
  for (let tap = 0; tap < 2; tap++) {
    expect(place(own, 0, false)).toBeNull()
    expect(view(own, 0).token).toMatchObject({ left: 3, by: null, own: false })
  }
  expect(place(own, 0)).toBeNull()
  for (const wanted of ['reading', 'question', 'reveal', 'ranking']) {
    until(own, wanted)
    expect(place(own, 0, false)).toBe('token-refused')
    expect(place(own, 1)).toBe('token-refused')
    expect(everyone(own, left)).toEqual([2, 3, 3])
    expect(view(own, 0).token!.open).toBe(false)
    if (wanted === 'question') ask(own, [0, right, 1])
  }
  for (const tokens of [false, undefined]) {
    const off = table({ settings: { tokens } })
    expect(view(off, 0).token).toBeNull()
    expect(place(off, 0)).toBe('token-refused')
    expect(off.state.tokens).toBeUndefined()
  }
})

it('[TOKEN-02] the gains of the round are multiplied, not its losses', () => {
  const own = table()
  place(own, 0)
  ask(own, [0, right, 2], [1, right, 2])
  expect([gain(own, 0), gain(own, 1)]).toEqual([113, 75])
  expect(view(own, 0).result!.bonus).toBe(38)
  ask(own, [0, wrong, 2], [1, wrong, 2])
  expect([gain(own, 0), gain(own, 1)]).toEqual([-25, -25])
  toIntro(own)
  place(own, 0)
  ask(own)
  expect([gain(own, 0), gain(own, 1)]).toEqual([0, 0])
  toIntro(own)
  ask(own, [0, right, 2], [1, right, 2])
  expect([gain(own, 0), gain(own, 1)]).toEqual([75, 75])

  const near = table({ settings: { kinds: ['estimate'] } })
  place(near, 0)
  ask(near, [0, guess(216), 2], [1, guess(216), 2])
  expect([gain(near, 0), gain(near, 1)]).toEqual([169, 113])
})

it('[TOKEN-03] with the last round doubled, both apply and the result is rounded once', () => {
  const own = table({ settings: { rounds: 2, lastDouble: true } })
  toIntro(own)
  expect(host(own).round!.double).toBe(true)
  place(own, 0)
  ask(own, [0, right, 5])
  expect(gain(own, 0)).toBe(197)
  ask(own, [0, wrong, 5])
  expect(gain(own, 0)).toBe(-50)
})

it('[TOKEN-04] in a team, the first member who taps decides', () => {
  const own = table({ nicks: ['Ana', 'Bob', 'Cleo', 'Dan'], teams: { Reds: [0, 1, 2] } })
  expect(place(own, 0)).toBeNull()
  expect(own.events.told).toHaveBeenLastCalledWith(own.ids.slice(0, 3))
  expect(place(own, 1)).toBeNull()
  for (const i of [0, 1, 2]) expect(view(own, i).token).toMatchObject({ left: 2, by: 'Ana', own: i === 0 })
  expect(place(own, 1, false)).toBe('token-refused')
  expect(view(own, 0).token!.by).toBe('Ana')
  expect(place(own, 0, false)).toBeNull()
  expect(place(own, 1)).toBeNull()
  expect(own.state.tokens).toEqual([
    { side: teamId(own, 'Reds'), round: 0, by: own.ids[1], nick: 'Bob' },
  ])
  own.game.admin({ do: 'remove', player: own.ids[1]! })
  expect(view(own, 2).token).toMatchObject({ by: 'Bob', own: true })
  expect(place(own, 2, false)).toBeNull()
  expect(view(own, 0).token).toMatchObject({ left: 3, by: null })
})

it('[TOKEN-05] never on a mini-game, a duel or a rising ladder', () => {
  const own = table({ settings: { games: true, duels: true } })
  const keys = [miniKey('odd', 'normal', 1)]
  const planned = { kind: 'mini', game: 'odd', keys } as const
  own.state.interludes = [
    { ...planned, round: 0, after: 1 },
    { ...planned, round: 1, after: 0 },
  ]
  place(own, 0)
  ask(own, [0, right, 2])
  expect(gain(own, 0)).toBe(113)
  next(own)
  expect(host(own)).toMatchObject({ phase: 'intro', interlude: { game: 'odd' } })
  expect(place(own, 1)).toBe('token-refused')
  expect(place(own, 0, false)).toBe('token-refused')
  expect(view(own, 0).token).toMatchObject({ open: false, by: null })
  until(own, 'question')
  const { right: play } = own.game['question']() as { right: number[][] }
  own.game.answer(own.ids[0]!, own.state.current!.id, { mode: 'mini', play: play.flat() }, 0)
  until(own, 'reveal')
  expect(gain(own, 0)).toBe(150)
  ask(own, [0, right, 2])
  expect(gain(own, 0)).toBe(113)

  ;[300, 200, 100].forEach((points, i) => setScore(own, i, points))
  next(own)
  expect(own.game.challenge(own.ids[2]!, own.ids[0]!)).toBeNull()
  next(own)
  expect(host(own)).toMatchObject({ phase: 'intro', duel: { challenger: { name: 'Cleo' } } })
  expect(place(own, 0)).toBe('token-refused')
  toIntro(own)
  expect(host(own)).toMatchObject({ phase: 'intro', interlude: { game: 'odd' } })
  expect(place(own, 0)).toBe('token-refused')
  toIntro(own)
  expect(place(own, 0)).toBeNull()

  const ladder = table({ settings: { kinds: ['ladder'], rounds: 1 } })
  expect(phase(ladder)).toBe('intro')
  expect(view(ladder, 0).token!.open).toBe(false)
  expect(place(ladder, 0)).toBe('token-refused')
})

it('[TOKEN-06] three tokens for the whole game', () => {
  const own = table()
  for (const rest of [2, 1, 0]) {
    expect(place(own, 0)).toBeNull()
    expect(left(own, 0)).toBe(rest)
    ask(own, [0, right, 2])
    expect(gain(own, 0)).toBe(113)
    toIntro(own)
  }
  expect(place(own, 0)).toBe('token-refused')
  expect(left(own, 1)).toBe(3)
  ask(own, [0, right, 2])
  expect(gain(own, 0)).toBe(75)
})

it('[TOKEN-07] the main screen names them at the first reveal, not before', () => {
  for (const skipped of [false, true]) {
    const own = table()
    place(own, 0)
    place(own, 1)
    const quiet = () => {
      expect(named(own)).toEqual([])
      expect(JSON.stringify(host(own).tokens)).toBe('[]')
      expect(view(own, 2).token).toMatchObject({ left: 3, by: null })
      expect(JSON.stringify(view(own, 2))).not.toContain('"by":"')
    }
    quiet()
    if (skipped) {
      until(own, 'question')
      quiet()
      own.game.admin({ do: 'skip' })
    }
    until(own, 'question')
    quiet()
    ask(own, [1, right, 2])
    expect(named(own)).toEqual(['Bob', 'Ana'])
    expect(view(own, 2)).not.toHaveProperty('tokens')
    if (!skipped) {
      ask(own, [0, right, 2])
      quiet()
    }
    toIntro(own)
    quiet()
  }
})

it('[TOKEN-07] named at the first reveal of the round, after a mini-game and a duel', () => {
  const own = table({ settings: { duels: true } })
  own.state.interludes = [{ kind: 'mini', game: 'sums', keys: [miniKey('sums', 'normal', 1)], round: 1, after: 0 }]
  until(own, 'reveal')
  setScore(own, 0, 100)
  until(own, 'ranking')
  const { challenger } = own.state.duel!
  own.game.challenge(challenger, own.ids[0]!)
  for (const kind of ['duel', 'mini']) {
    until(own, 'intro')
    expect(own.state.interlude!.kind).toBe(kind)
    until(own, 'reveal')
    next(own)
  }
  expect(own.state.interlude).toBeFalsy()
  expect(phase(own)).toBe('intro')
  place(own, 0)
  ask(own, [1, right, 2])
  expect(named(own)).toEqual(['Ana'])
})

it('[TOKEN-08] given back when the round is cancelled or cut short', () => {
  const ranking = (own: Table) => {
    until(own, 'ranking')
    return view(own, 0).token
  }
  const skip = (own: Table) => {
    until(own, 'question')
    own.game.admin({ do: 'skip' })
  }
  const cancelled = table()
  place(cancelled, 0)
  skip(cancelled)
  ask(cancelled, [0, right, 2])
  cancelled.game.admin({ do: 'skip' })
  expect(ranking(cancelled)).toMatchObject({ left: 3, back: true })

  const half = table()
  place(half, 0)
  skip(half)
  ask(half, [0, right, 2])
  expect(ranking(half)).toMatchObject({ left: 2, back: false })

  const music = table({ settings: { kinds: ['music'] } })
  place(music, 0)
  const { artist, answer } = music.game['question']() as { artist: string; answer: string }
  ask(music, [0, song(artist, answer), 2])
  expect(gain(music, 0)).toBe(338)
  music.playsMusic = false
  until(music, 'loading')
  for (let failed = 0; phase(music) === 'loading' && failed < 5; failed++) {
    music.game.markTrack(music.state.current!.id, false)
  }
  expect(ranking(music)).toMatchObject({ left: 3, back: true })
  expect(score(music, 0)).toBe(338)

  const whole = table()
  place(whole, 0)
  ask(whole, [0, right, 2])
  ask(whole, [0, nothing, 2])
  expect(ranking(whole)).toMatchObject({ left: 2, back: false })
})

it('[TOKEN-09] actions apply to the gain as multiplied', () => {
  for (const thief of [false, true]) {
    const own = table({ settings: { kinds: ['truefalse'], actions: true, rounds: 2 } })
    place(own, 0)
    ask(own)
    ;[500, 400, 300].forEach((points, i) => setScore(own, i, points))
    const buyer = thief ? 1 : 0
    const deed = thief ? { do: 'steal' as const, target: own.ids[0]!, price: 500 } : { do: 'double' as const, price: 500 }
    expect(own.game.buy(own.ids[buyer]!, deed)).toBeNull()
    ask(own, [0, right, 2], [1, right, 2])
    const { points, paid } = own.state.history.at(-1)!.actions![0]!
    expect(points).toBe(thief ? 57 : 113)
    expect(gain(own, 0)).toBe(thief ? 113 - 57 : 226 - paid)
  }
})

it('[TOKEN-10] kept after a restart, and absent from an older game', () => {
  let own = table()
  place(own, 0)
  own = reopen(own)
  own.game.admin({ do: 'resume' })
  expect(view(own, 0).token).toMatchObject({ left: 2, open: true, by: 'Ana', own: true })
  expect(place(own, 0, false)).toBeNull()
  expect(place(own, 0)).toBeNull()
  until(own, 'question')
  own = reopen(own)
  own.game.admin({ do: 'resume' })
  ask(own, [0, right, 2])
  expect(gain(own, 0)).toBe(113)

  const state = JSON.parse(JSON.stringify(own.state)) as GameState
  delete state.settings.tokens
  delete state.tokens
  delete state.round!.size
  for (const asked of state.history) delete asked.tokens
  const old = reopen(own, state)
  old.game.admin({ do: 'resume' })
  expect(view(old, 0).token).toBeNull()
  toIntro(old)
  ask(old, [0, right, 2])
  expect(gain(old, 0)).toBe(75)
})

it('[TOKEN-11] the journal says who placed a token, and on which round', () => {
  const own = table()
  place(own, 0)
  place(own, 0, false)
  place(own, 0)
  ask(own, [0, right, 2], [1, right, 2])
  own.game.admin({ do: 'skip' })
  until(own, 'question')
  own.game.admin({ do: 'skip' })
  expect(lines(own, 'token')).toMatchObject([
    { player: 'Ana', on: true, round: 1 },
    { player: 'Ana', on: false, round: 1 },
    { player: 'Ana', on: true, round: 1 },
  ])
  const [reveal] = lines(own, 'reveal') as { sides: object[]; players: object[] }[]
  expect(reveal!.sides).toMatchObject([{ name: 'Ana', token: true, points: 113 }, { name: 'Bob', points: 75 }, {}])
  expect(reveal!.sides[1]).not.toHaveProperty('token')
  expect(reveal!.players).toMatchObject([{ points: 113 }, { points: 75 }, {}])
  expect(lines(own, 'tokens-back')).toEqual([{ round: 1, sides: ['Ana'], reason: 'cancelled' }])

  const { printed, told } = timeline(own)
  expect(told).toContain('places a bonus token on round 1')
  expect(told).toContain('takes back a bonus token on round 1')
  expect(told).toContain('gives back the bonus token of Ana: round 1 cancelled')
  expect(told).toContain('= Ana: +113 -> 113 points, with a bonus token')
  expect(printed).not.toContain('Ana')
})

it('[TOKEN-12] the summary marks the rounds played with a token', () => {
  const own = table({ settings: { rounds: 3 } })
  for (let round = 0; round < 3; round++) {
    if (round === 1) place(own, 0)
    ask(own, [0, right, 2])
    ask(own, [0, right, 2], [1, right, 3])
    if (round < 2) toIntro(own)
  }
  until(own, 'podium')
  const { rounds } = view(own, 0).recap!
  expect(rounds.map(({ points, token }) => [points, !!token])).toEqual([[150, false], [226, true], [150, false]])
  expect(view(own, 1).recap!.rounds.some(({ token }) => token)).toBe(false)
  expect(rounds.reduce((sum, { points }) => sum + points, 0)).toBe(score(own, 0))
})

it('[TOKEN-16] the numbers of the rules file', () => {
  const own = table({ rules: mergeRules({ tokens: { count: 1, gain: 2 }, kinds: two }) })
  expect(left(own, 0)).toBe(1)
  place(own, 0)
  ask(own, [0, right, 2])
  expect(gain(own, 0)).toBe(150)
  toIntro(own)
  expect(place(own, 0)).toBe('token-refused')
  expect(() => mergeRules({ tokens: { gain: 0.5 } })).toThrow('tokens.gain')
  expect(() => mergeRules({ tokens: { count: 1.5 } })).toThrow('tokens.count')
})

it('[TOKEN-17] the other kinds of rounds are multiplied too', () => {
  const play = (kind: Kind, before?: (own: Table) => void) => {
    const own = started({ nicks: ['Ana', 'Bob'], settings: { kinds: [kind], tokens: true, rounds: 4 } })
    before?.(own)
    place(own, 0)
    return own
  }
  const both = (own: Table) => [gain(own, 0), gain(own, 1)]

  const letters = play('letters', ({ state: { current, round } }) => {
    const key = 'letters/L/animal,city,firstname,object,food'
    round!.keys[round!.keys.indexOf(current!.key)] = key
    current!.key = key
  })
  ask(letters, [0, words('Lion'), 75], [1, words('Loup'), 75])
  expect(both(letters)).toEqual([30, 20])
  expect([0, 1].map((i) => view(letters, i).result!.words![0]!.points)).toEqual([30, 20])

  const list = play('list')
  const five = taps('Ant', 'Bee', 'Cat', 'Dog', 'Elk')
  ask(list, [0, five, 25], [1, five, 25])
  expect(both(list)).toEqual([150, 100])
  setScore(list, 0, 100)
  setScore(list, 1, 100)
  ask(list, [0, taps('Rock'), 25], [1, taps('Rock'), 25])
  expect(both(list)).toEqual([-25, -25])

  for (const [kind, pick] of [['pair', side()], ['chain', chain(...links.slice(0, 6))]] as const) {
    const own = play(kind)
    ask(own, [0, pick, 2], [1, pick, 2])
    const [ana, bob] = both(own)
    expect(bob).toBeGreaterThan(0)
    // Rounded once, not after the bonus for speed.
    expect(Math.abs(ana! - bob! * 1.5)).toBeLessThanOrEqual(1)
  }
})
