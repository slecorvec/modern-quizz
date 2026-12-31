import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { miniKey } from '../shared/minigames.ts'
import { potKinds } from '../shared/pot.ts'
import { mergeRules } from '../shared/rules.ts'
import { offeredKinds, type Kind } from '../shared/types.ts'
import {
  ask,
  bool,
  everyone,
  four,
  gain,
  give,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  started,
  two,
  typed,
  until,
  view,
  type Table,
} from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'
import { timeline } from './told.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const right = bool(true)
const wrong = bool(false)
const kinds = { truefalse: { questions: 2 }, risk: { questions: 2 }, hints: { questions: 2 } }
const names = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay', 'Gus']
type Options = NonNullable<Parameters<typeof started>[0]>

/** A game whose only round is a pot, unless there are more. */
function table({ settings, ...others }: Options = {}): Table {
  const own = started({
    nicks: names.slice(0, 3),
    rules: mergeRules({ kinds }),
    settings: { kinds: ['truefalse'], pot: true, rounds: 1, ...settings },
    ...others,
  })
  pass(own, 0.25)
  return own
}
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
const gains = (own: Table) => everyone(own, gain)
/** The rounds that turn out to be pots, going through the whole game. */
function potsOf(own: Table) {
  const pots = new Map<number, Kind>()
  for (let i = 0; i < 3000 && phase(own) !== 'podium'; i++) {
    if (own.state.round?.pot) pots.set(own.state.roundIndex, own.state.round.kind as Kind)
    if (own.state.current) own.game.markTrack(own.state.current.id, true)
    next(own)
  }
  expect(phase(own)).toBe('podium')
  return [...pots]
}
function reopen(own: Table, state = JSON.parse(JSON.stringify(own.state)) as GameState): Table {
  own.game.dispose()
  const game = new Game(state, testLibrary(), own.game['rules'], own.events)
  game.restore()
  game.admin({ do: 'resume' })
  return { ...own, state, game }
}
const lines = (own: Table, event: string) =>
  own.events.log.mock.calls.filter(([name]) => name === event).map(([, fields]) => fields!)

it('[POT-01] one pot round at most, of a kind that can share its points', () => {
  const every = offeredKinds.filter((kind) => kind !== 'ladder')
  const seen = new Set<string>()
  const library = testLibrary(40)
  for (let i = 0; i < 25; i++) {
    const own = table({ library, settings: { kinds: every, rounds: 8, lastDouble: true } })
    // More kinds than rounds: now and then, none that can be a pot is drawn, or only for the doubled round.
    const possible = own.state.plan.slice(0, -1).some((kind) => potKinds.includes(kind))
    const pots = potsOf(own)
    expect(pots).toHaveLength(possible ? 1 : 0)
    if (!possible) continue
    expect(potKinds).toContain(pots[0]![1])
    seen.add(String(pots[0]![0]))
  }
  expect(seen.size).toBeGreaterThan(2)
  for (const own of [
    table({ nicks: ['Ana', 'Bob'], settings: { rounds: 3 } }),
    table({ settings: { rounds: 3, pot: false } }),
    table({ settings: { rounds: 3, pot: undefined } }),
    table({ settings: { rounds: 3, kinds: ['estimate'] } }),
  ]) {
    expect(potsOf(own)).toEqual([])
  }
  for (const lastDouble of [true, false]) {
    const rounds = new Set<number>()
    for (let i = 0; i < 40; i++) {
      for (const [round] of potsOf(table({ settings: { rounds: 2, lastDouble } }))) rounds.add(round)
    }
    expect([...rounds].sort()).toEqual(lastDouble ? [0] : [0, 1])
  }
  expect(potsOf(table({ settings: { rounds: 1, lastDouble: true } }))).toEqual([[0, 'truefalse']])
})

it('[POT-02] the points are shared between those who are right, whatever the time', () => {
  const rules = mergeRules({ kinds: { truefalse: { questions: 8 } } })
  const own = table({ nicks: names, rules })
  names.forEach((_, i) => setScore(own, i, 300))
  ;[150, 150, 100, 75, 60, 50, 43].forEach((share, n) => {
    ask(own, ...names.map((_, i) => [i, i <= n ? right : wrong, i % 2 ? 10 : 0.5] as [number, typeof right, number]))
    expect(gains(own)).toEqual(names.map((_, i) => (i <= n ? share : -25)))
    expect(view(own, 0).result!.bonus).toBe(0)
  })
  ask(own, [0, nothing, 1], [1, wrong, 1], [2, right, 1])
  expect(gains(own).slice(0, 4)).toEqual([0, -25, 150, 0])
})

it('[POT-03] four choices at once, and no falling points in four hints', () => {
  const own = table({ settings: { kinds: ['risk'] } })
  until(own, 'question')
  for (const question of [view(own, 0).question!, host(own).question!]) {
    expect(question.choices).toHaveLength(4)
    expect(question).not.toHaveProperty('two')
    expect(question).not.toHaveProperty('typed')
  }
  for (const refused of [two('Danube'), typed('Danube')]) {
    give(own, 0, refused, 0)
    expect(view(own, 0).answer).toBeNull()
  }
  ask(own, [0, four('Danube'), 1], [1, four('Rhin'), 1])
  expect(gains(own)).toEqual([150, 0, 0])
  expect(own.state.history[0]!.gains[own.ids[1]!]!.points).toBe(-25)

  const hints = table({ settings: { kinds: ['hints'] } })
  setScore(hints, 2, 100)
  ask(hints, [0, typed('Napoléon'), 1], [1, typed('Napoléan'), 30], [2, typed('Nelson'), 1])
  expect(view(hints, 1).result!.verdict).toBe('close')
  expect(gains(hints)).toEqual([150, 150, 0])
  const close = table({ settings: { kinds: ['hints'] } })
  ask(close, [0, typed('Napoléon'), 1], [1, typed('Napoléan'), 30], [2, typed('Napoléon'), 5])
  expect(gains(close)).toEqual([100, 100, 100])
})

it('[POT-04] a team has one share', () => {
  const teams = { Reds: [0, 1, 2] }
  const nicks = names.slice(0, 5)
  const own = table({ nicks, teams })
  setScore(own, 0, 100)
  ask(own, [0, wrong, 1], [1, right, 2], [2, right, 3], [3, wrong, 1])
  expect(gain(own, 0)).toBe(150)
  expect(host(own).shared).toEqual({ sides: 1, points: 150 })
  ask(own, [0, right, 1], [1, wrong, 2], [2, wrong, 3], [3, right, 1])
  expect([gain(own, 0), gain(own, 3)]).toEqual([-25, 150])
  expect(host(own).shared).toEqual({ sides: 1, points: 150 })

  const risk = table({ nicks, teams, settings: { kinds: ['risk'] } })
  const [good, bad] = [four('Danube'), four('Elbe')]
  ask(risk, [0, good, 1], [1, bad, 1], [2, bad, 1], [3, good, 1], [4, bad, 1])
  expect(gains(risk)).toEqual([150, 150, 150, 150, 0])
  expect(host(risk).shared).toEqual({ sides: 2, points: 150 })
})

it('[POT-05] a bonus token multiplies the share, rounded once', () => {
  const own = table({ nicks: names, settings: { tokens: true } })
  expect(own.game.placeToken(own.ids[0]!, true)).toBeNull()
  ask(own, ...names.map((_, i) => [i, right, 1] as [number, typeof right, number]))
  expect(gains(own)).toEqual([64, 43, 43, 43, 43, 43, 43])
  ask(own, [0, right, 1])
  expect(gain(own, 0)).toBe(225)
})

it('[POT-06] actions apply to the share', () => {
  const buy = (deed: 'double' | 'steal' | 'block') => {
    const own = table({ settings: { actions: true } })
    ask(own)
    ;[500, 400, 300].forEach((points, i) => setScore(own, i, points))
    const purchase = deed === 'double' ? { do: deed, price: 500 } : { do: deed, target: own.ids[0]!, price: 500 }
    expect(own.game.buy(own.ids[1]!, purchase)).toBeNull()
    ask(own, [0, right, 1], [1, right, 1], [2, right, 1])
    const { paid } = own.state.history.at(-1)!.actions![0]!
    return [gain(own, 0), gain(own, 1) + paid, gain(own, 2)]
  }
  expect(buy('double')).toEqual([100, 200, 100])
  expect(buy('steal')).toEqual([50, 150, 100])
  expect(buy('block')).toEqual([0, 100, 100])
})

it('[POT-07] another round takes the place of one that cannot be a pot', () => {
  const own = table({ settings: { kinds: ['truefalse', 'estimate'], rounds: 4 } })
  own.state.plan = ['truefalse', 'risk', 'truefalse', 'estimate']
  own.state.pot = 1
  // No question of that kind was asked for: another one takes its place.
  own.state.settings.kinds = ['truefalse', 'estimate']
  const library = withQuestions(testLibrary(), (all) => all.filter(({ type }) => type !== 'choice'))
  own.game['library' as never] = library as never
  delete own.state.round!.pot
  const kindsPlayed: string[] = []
  const pots: number[] = []
  for (let i = 0; i < 300 && phase(own) !== 'podium'; i++) {
    const { round, roundIndex } = own.state
    kindsPlayed[roundIndex] = round!.kind
    if (round!.pot && !pots.includes(roundIndex)) pots.push(roundIndex)
    next(own)
  }
  expect(kindsPlayed[1]).not.toBe('risk')
  expect(pots).toHaveLength(1)
  expect(pots[0]).toBe(potKinds.includes(kindsPlayed[1] as Kind) ? 1 : 2)

  const few = table({ nicks: ['Ana', 'Bob'], settings: { rounds: 4 } })
  few.state.pot = 1
  while (few.state.roundIndex < 1) next(few)
  expect(few.state.round!.pot).toBeUndefined()
  expect(few.state.pot).toBeGreaterThan(1)
  few.game.join('Cleo')
  expect(potsOf(few)).toHaveLength(1)
})

it('[POT-08] skipped, restarted, and absent from an older game', () => {
  let own = table()
  ask(own, [0, right, 1], [1, right, 1])
  expect(everyone(own, score)).toEqual([150, 150, 0])
  own.game.admin({ do: 'skip' })
  expect(everyone(own, score)).toEqual([0, 0, 0])
  until(own, 'question')
  own = reopen(table())
  expect(host(own).round!.pot).toBe(true)
  ask(own, [0, right, 1])
  expect(gain(own, 0)).toBe(150)

  const later = table({ settings: { rounds: 2 } })
  const state = JSON.parse(JSON.stringify(later.state)) as GameState
  delete state.settings.pot
  delete state.pot
  delete state.round!.pot
  const old = reopen(later, state)
  expect(host(old)).toMatchObject({ round: { pot: false }, shared: null })
  expect(potsOf(old)).toEqual([])
})

it('[POT-09] announced at the intro; the number of sides right only at the reveal', () => {
  // The pot is in the first round, since the last one is doubled.
  const own = table({ settings: { games: true, rounds: 2, lastDouble: true, questions: { truefalse: 2 } } })
  own.state.interludes = [
    { kind: 'mini', game: 'odd', keys: [miniKey('odd', 'normal', 1)], round: 1 },
  ]
  const screens = () => [host(own), view(own, 0), view(own, 2)]
  for (const wanted of ['intro', 'reading', 'question']) {
    until(own, wanted)
    if (wanted === 'question') {
      give(own, 0, right, 0)
      give(own, 1, right, 0)
    }
    for (const screen of screens()) expect(screen).toMatchObject({ round: { pot: true }, shared: null })
  }
  ask(own, [2, wrong, 1])
  for (const screen of screens()) expect(screen.shared).toEqual({ sides: 2, points: 150 })
  ask(own)
  for (const screen of screens()) expect(screen.shared).toEqual({ sides: 0, points: 0 })
  next(own)
  next(own)
  expect(host(own).interlude).not.toBeNull()
  until(own, 'question')
  const { right: play } = own.game['question']() as { right: number[][] }
  own.game.answer(own.ids[0]!, own.state.current!.id, { mode: 'mini', play: play.flat() }, 0)
  until(own, 'reveal')
  expect(gain(own, 0)).toBe(150)
  expect(view(own, 0).result!.bonus).toBe(50)
  for (const screen of screens()) expect(screen.shared).toBeNull()
})

it('[POT-10] in the journal, and in the summary', () => {
  let own = table({ settings: { rounds: 3 } })
  // Drawn at random: until it is the second round.
  while (own.state.pot !== 1) own = table({ settings: { rounds: 3 } })
  for (let i = 0; i < 6; i++) ask(own, [0, right, 2], [1, right, 2], [2, right, 2])
  until(own, 'podium')
  expect(lines(own, 'started')[0]).toMatchObject({ pot: 2 })
  expect(lines(own, 'round').map(({ pot }) => pot)).toEqual([undefined, true, undefined])
  const reveals = lines(own, 'reveal') as { pot?: object; players: object[]; sides: object[] }[]
  expect(reveals.map(({ pot }) => pot)).toEqual([
    undefined, undefined, { sides: 3, points: 100 }, { sides: 3, points: 100 }, undefined, undefined,
  ])
  expect(reveals[2]).toMatchObject({ players: [{ points: 100 }, {}, {}], sides: [{ points: 100, change: 100 }, {}, {}] })
  const { rounds } = view(own, 0).recap!
  expect(rounds.map(({ points, pot }) => [points, !!pot])).toEqual([[150, false], [200, true], [150, false]])

  const { printed, told } = timeline(own)
  expect(told).toContain('shared pot: round 2')
  expect(told).toMatch(/ROUND 2: truefalse, theme \w+, shared pot/)
  expect(told).toContain('pot: 3 sides right, 100 points each')
  expect(printed).not.toContain('Ana')
})

it('[POT-11] the numbers of the rules file', () => {
  const own = table({ rules: mergeRules({ kinds, pot: { points: 100, most: 60 } }) })
  ask(own, [0, right, 1])
  expect(gain(own, 0)).toBe(60)
  ask(own, [0, right, 1], [1, right, 1], [2, right, 1])
  expect(gains(own)).toEqual([33, 33, 33])
})

it('[POT-14] the rules speak of a pot only when the game has one', () => {
  const kinds: Kind[] = ['truefalse', 'estimate']
  const seen = new Set<boolean>()
  for (let i = 0; i < 30; i++) {
    const own = lobby({ nicks: names.slice(0, 3), settings: { kinds, pot: true, rounds: 2, lastDouble: true } })
    expect(host(own).options.pot).toBe(true)
    own.game.admin({ do: 'start' })
    const has = own.state.plan[0] === 'truefalse'
    expect([host(own).options.pot, view(own, 0).options.pot]).toEqual([has, has])
    seen.add(has)
    own.game.dispose()

    const pair = lobby({ nicks: names.slice(0, 2), settings: { kinds, pot: true, rounds: 2 + (i % 4), lastDouble: true } })
    pair.game.admin({ do: 'start' })
    expect([host(pair).options.pot, view(pair, 0).options.pot]).toEqual([false, false])
    pair.game.dispose()
  }
  expect(seen.size).toBe(2)
})
