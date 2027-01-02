import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Kind, Settings } from '../shared/types.ts'
import { browse, lobby, pass, phase, setScore, started, until, view, type Table } from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'
import { timeline } from './told.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

/** Short rounds: the ladder aside, a single question, or two with choices. */
const rules = mergeRules({
  kinds: {
    ...{ truefalse: { questions: 1 }, hints: { questions: 1 }, estimate: { questions: 1 }, timeline: { questions: 1 } },
    ...{ flags: { questions: 1 }, letters: { questions: 1 }, risk: { questions: 2 }, ladder: { questions: 5 } },
  },
})
const trio = ['Ana', 'Bob', 'Cleo']

interface Given {
  nicks?: string[]
  teams?: Record<string, number[]>
  settings?: Partial<Settings>
  library?: ReturnType<typeof testLibrary>
  pot?: number
}
/** The four hints have a single theme. */
const narrow = withQuestions(testLibrary(), (all) => all.filter(({ type, theme }) => type !== 'hints' || theme === 'one'))

/** A game of these rounds, the first one of *true or false*, at the ranking of the first: Ana is last. */
function table(plan: Kind[], { nicks = trio, settings = {}, library = narrow, pot, teams }: Given = {}): Table {
  const own = started({
    ...{ nicks, rules, library },
    ...(teams && { teams }),
    settings: { kinds: ['truefalse'], rounds: plan.length, duels: true, mixed: false, ...settings },
  })
  own.state.settings.kinds = [...new Set(plan)]
  own.state.plan = [...plan]
  if (pot !== undefined) own.state.pot = pot
  toRanking(own)
  return own
}
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
function toRanking(own: Table) {
  while (phase(own) !== 'ranking') {
    until(own, 'reveal')
    own.ids.forEach((_, i) => setScore(own, i, 100 * (i + 1)))
    pass(own, 0.25)
    next(own)
  }
}
const offered = (own: Table) => host(own).roundChoice?.options ?? null
const choose = (own: Table, i: number, kind: Kind) => own.game.chooseRound(own.ids[i]!, kind)
/** The next round of the game, whatever comes before it. */
function toNext(own: Table) {
  const { roundIndex } = own.state
  while (own.state.roundIndex === roundIndex) next(own)
  return own.state.round!
}
const lines = (own: Table, event: string) =>
  own.events.log.mock.calls.filter(([name]) => name === event).map(([, fields]) => fields)
const planned = (own: Table) => host(own).plan!.map(({ kind }) => kind)

/** What a restart finds on the disk. */
function restart(own: Table, change: (state: GameState) => void = () => {}): Table {
  own.game['events'].save()
  const state = JSON.parse(JSON.stringify(own.state)) as GameState
  change(state)
  own.game.dispose()
  const game = new Game(state, narrow, rules, own.events)
  game.restore()
  game.admin({ do: 'resume' })
  const again = { ...own, state, game }
  pass(again, 0.25)
  return again
}

it.each(['flags', 'letters', 'hints'] as const)('[FLOW-22] the last side chooses the round in the place of %s', (kind) => {
  const plan: Kind[] = ['truefalse', kind, 'risk', 'estimate', 'timeline', 'truefalse']
  const own = table(plan)
  const options = offered(own)!
  expect(options).toHaveLength(3)
  expect(options[0]).toBe(kind)
  for (const one of options.slice(1)) expect(['risk', 'estimate', 'timeline']).toContain(one)
  expect(host(own)).toMatchObject({ nextKind: kind, themeChoice: null, roundChoice: { chooser: own.ids[0], chosen: null } })

  const other = options[1]!
  choose(own, 1, other)
  choose(own, 0, 'ladder')
  choose(own, 0, 'truefalse')
  expect(own.state.plan).toEqual(plan)
  own.events.save.mockClear()
  choose(own, 0, other)
  expect(own.events.save).toHaveBeenCalled()
  const at = plan.indexOf(other)
  const after = plan.with(1, other).with(at, kind)
  expect(own.state.plan).toEqual(after)
  expect(planned(own)).toEqual(after)
  expect(host(own)).toMatchObject({ nextKind: other, roundChoice: { chosen: other } })

  const { themeChoice } = view(own, 0)
  expect(themeChoice).toMatchObject({ chooser: own.ids[0], chosen: null })
  expect(themeChoice!.options.length).toBeGreaterThan(1)
  choose(own, 0, options[2]!)
  expect(own.state.plan).toEqual(after)
  own.game.chooseTheme(own.ids[0]!, themeChoice!.options[1]!)
  expect(toNext(own)).toMatchObject({ kind: other, theme: themeChoice!.options[1] })
  // The next ranking begins again from the new order.
  expect(own.state.roundChoice).toBeNull()
})

it('[FLOW-22] any member of the last team chooses, the first tap decides', () => {
  const plan: Kind[] = ['truefalse', 'flags', 'risk', 'hints', 'truefalse']
  const own = table(plan, { nicks: ['Ana', 'Abe', 'Bob', 'Bea'], teams: { Reds: [0, 1], Blues: [2, 3] } })
  expect(host(own).roundChoice!.options.toSorted()).toEqual(['flags', 'hints', 'risk'])
  choose(own, 2, 'hints')
  expect(own.state.roundChoice!.chosen).toBeNull()
  choose(own, 1, 'hints')
  choose(own, 0, 'risk')
  expect(own.state.plan).toEqual(['truefalse', 'hints', 'risk', 'flags', 'truefalse'])
  // A single theme: nothing more to choose.
  expect(host(own).themeChoice).toMatchObject({ options: ['one'], chosen: 'one' })
  expect(toNext(own)).toMatchObject({ kind: 'hints', theme: 'one' })
})

it('[FLOW-22] not when the next round has themes, nor when rounds draw from every theme', () => {
  const own = table(['truefalse', 'risk', 'flags', 'estimate'])
  expect(offered(own)).toBeNull()
  expect(own.state.themeChoice!.chosen).toBeNull()
  expect(offered(table(['truefalse', 'flags', 'risk', 'estimate'], { settings: { mixed: true } }))).toBeNull()
})

it('[FLOW-23] a game keeps its rounds, its ladder, its last round and its mini-games', () => {
  const kinds: Kind[] = ['truefalse', 'risk', 'hints', 'flags', 'letters', 'estimate', 'timeline', 'ladder']
  const library = withQuestions(testLibrary(40), (all) => all.filter(({ type, theme }) => type !== 'hints' || theme === 'one'))
  const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]!
  const repeats = (plan: Kind[]) => plan.filter((kind, i) => kind === plan[i - 1]).length
  let moved = 0
  for (let n = 0; n < 15; n++) {
    const own = lobby({
      ...{ nicks: trio, rules, library },
      settings: { kinds, rounds: 12, duels: true, games: true, mixed: false, lastDouble: true },
    })
    let plan: Kind[] | null = null
    const played: string[] = []
    browse(own, ({ state, game }) => {
      if (state.phase === 'lobby') return
      plan ??= state.plan
      if (state.phase === 'intro' && !state.interlude) played[state.roundIndex] = state.round!.kind
      own.ids.forEach((id) => game.seen(id))
      if (state.phase !== 'ranking') return
      const { roundChoice, rivals, me } = view(own, own.ids.findIndex((id) => id === state.last))
      if (rivals && Math.random() < 0.5) game.challenge(me.id, pick(rivals).id)
      const choice = state.roundChoice
      if (!roundChoice || !choice || choice.chosen) return
      expect(choice.options.map(({ kind }) => kind)).toEqual(expect.arrayContaining([host(own).nextKind]))
      const { kind, round } = pick(choice.options)
      if (round > state.roundIndex + 1) moved++
      game.chooseRound(me.id, kind)
      expect(host(own).nextKind).toBe(kind)
    })
    const { state } = own
    expect(state.plan.toSorted()).toEqual(plan!.toSorted())
    expect(played).toEqual(state.plan)
    expect(repeats(state.plan)).toBeLessThanOrEqual(repeats(plan!))
    expect(state.plan.indexOf('ladder')).toBe(plan!.indexOf('ladder'))
    expect(state.plan.at(-1)).toBe(plan!.at(-1))
    const games = lines(own, 'interlude').filter((one) => one!['kind'] === 'mini')
    expect(games.map((one) => one!['round'])).toEqual(state.games!.map(({ round }) => round + 1))
    own.game.dispose()
  }
  expect(moved).toBeGreaterThan(5)
})

it.each<[string, Kind[], Kind[] | null, Partial<Settings>?]>([
  ['the other would follow its kind now', ['truefalse', 'flags', 'estimate', 'truefalse'], ['flags', 'estimate']],
  ['the one after the next has its kind', ['truefalse', 'flags', 'risk', 'estimate', 'risk'], ['flags', 'risk', 'estimate']],
  ['only further on', ['truefalse', 'flags', 'estimate', 'hints', 'estimate'], ['flags', 'estimate', 'hints']],
  ['the next one would follow its kind there', ['truefalse', 'flags', 'estimate', 'flags'], null],
  ['it would come before its kind there', ['truefalse', 'flags', 'risk', 'estimate', 'flags'], ['flags', 'risk']],
  ['the ladder does not move', ['truefalse', 'flags', 'ladder'], null],
  ['nor gives its place', ['truefalse', 'ladder', 'risk', 'estimate'], null],
  ['nor does the last one, doubled', ['truefalse', 'flags', 'estimate'], null, { lastDouble: true }],
  ['it does when it is not', ['truefalse', 'flags', 'estimate'], ['flags', 'estimate']],
  ['the plan already repeats', ['truefalse', 'flags', 'flags', 'estimate', 'hints'], ['flags', 'hints']],
  ['a kind alone', ['truefalse', 'flags', 'flags'], null],
  ['it would be followed by its kind', ['truefalse', 'flags', 'risk', 'flags', 'hints', 'risk'], null],
])('[FLOW-23] %s: %j', (_, plan, options, settings = {}) => {
  // More than two others: two of them are drawn.
  const own = table(plan, { settings })
  expect(offered(own)?.toSorted() ?? null).toEqual(options?.toSorted() ?? null)
})

it('[FLOW-23] the kind just played does not come again at once', () => {
  const own = started({ nicks: trio, rules, library: narrow, settings: { kinds: ['flags'], rounds: 5, mixed: false } })
  own.state.plan = ['flags', 'letters', 'estimate', 'flags', 'risk']
  own.state.settings.kinds = [...new Set(own.state.plan)]
  toRanking(own)
  expect(offered(own)!.toSorted()).toEqual(['estimate', 'letters', 'risk'])

  // No hints left: the first round was one of *true or false*, whatever the programme said.
  const library = withQuestions(narrow, (all) => all.filter(({ type }) => type !== 'hints'))
  expect(offered(table(['hints', 'flags', 'truefalse', 'estimate'], { library }))).toEqual(['flags', 'estimate'])
})

it('[FLOW-24] the shared pot goes with its round', () => {
  for (const [pot, after] of [[1, 2], [2, 1], [3, 3]] as const) {
    const own = table(['truefalse', 'hints', 'risk', 'truefalse', 'flags'], { settings: { pot: true }, pot })
    // Nothing tells one place from another.
    const seen = [1, 2, 3].map((at) => {
      own.state.pot = at
      return JSON.stringify([host(own), view(own, 0)])
    })
    expect(new Set(seen).size).toBe(1)
    own.state.pot = pot
    choose(own, 0, 'risk')
    expect(own.state.pot).toBe(after)
    expect(!!toNext(own).pot).toBe(after === 1)
  }
})

it('[FLOW-25] a duel and a round that needs its questions', () => {
  const choices = (count: number, theme = 'one') =>
    withQuestions(narrow, (all) => {
      let kept = 0
      return all.filter((one) => one.type !== 'choice' || (one.theme === theme && kept++ < count))
    })
  const asked = (own: Table) => own.game.challenge(own.ids[0]!, own.ids[2]!)
  const plan: Kind[] = ['truefalse', 'flags', 'risk', 'estimate', 'truefalse']

  const first = table(plan, { library: choices(2) })
  expect(offered(first)!.toSorted()).toEqual(['estimate', 'flags', 'risk'])
  expect(asked(first)).toBeNull()
  expect(offered(first)).toEqual(['flags', 'estimate'])
  choose(first, 0, 'risk')
  expect(first.state.roundChoice!.chosen).toBeNull()
  // With one more question, both are possible.
  const both = table(plan, { library: choices(3) })
  expect(asked(both)).toBeNull()
  expect(offered(both)).toHaveLength(3)
  choose(both, 0, 'risk')
  expect(toNext(both).keys).toHaveLength(2)
  expect(lines(both, 'duel-theme')).toHaveLength(1)

  const only = table(['truefalse', 'flags', 'risk'], { library: choices(2) })
  expect(offered(only)).toEqual(['flags', 'risk'])
  expect(asked(only)).toBeNull()
  expect(offered(only)).toBeNull()
  expect(toNext(only).kind).toBe('flags')

  const round = table(plan, { library: choices(2) })
  expect(view(round, 0).rivals).toHaveLength(2)
  choose(round, 0, 'risk')
  expect(view(round, 0).rivals).toBeNull()
  expect(asked(round)).toBe('duel-refused')

  const freed = table(['truefalse', 'risk', 'flags', 'estimate', 'truefalse'], { library: choices(2) })
  expect(view(freed, 0).rivals).toBeNull()
  expect(host(freed).last!.can).toEqual(['round'])
  choose(freed, 0, 'flags')
  expect(view(freed, 0).rivals).toHaveLength(2)
  expect(asked(freed)).toBeNull()

  for (const [count, options] of [[6, ['estimate', 'flags']], [7, ['estimate', 'flags', 'risk']]] as const) {
    const ladder = table(['truefalse', 'flags', 'ladder', 'risk', 'estimate'], { library: choices(count) })
    expect(offered(ladder)!.toSorted()).toEqual(options)
  }
})

it('[FLOW-26] without a choice, the planned round comes', () => {
  const plan: Kind[] = ['truefalse', 'flags', 'risk', 'estimate', 'truefalse']
  const ends: ((own: Table) => void)[] = [
    (own) => until(own, 'intro'),
    next,
    (own) => own.ids.forEach((id) => own.game.setReady(id, host(own).ready!.page, true)),
  ]
  for (const end of ends) {
    const own = table(plan)
    pass(own, 12)
    expect(own.state.roundChoice!.chosen).toBeNull()
    end(own)
    expect(phase(own)).toBe('intro')
    expect(own.state.round!.kind).toBe('flags')
    expect(own.state.plan).toEqual(plan)
    expect(lines(own, 'next-round')).toMatchObject([{ round: 2, kind: 'flags', drawn: true }])

    const half = table(plan)
    choose(half, 0, 'risk')
    const { options } = half.state.themeChoice!
    end(half)
    expect(half.state.round).toMatchObject({ kind: 'risk', theme: expect.any(String) })
    expect(options).toContain(half.state.round!.theme)
  }
})

it('[FLOW-26] nobody is last, or a player is alone', () => {
  const plan: Kind[] = ['truefalse', 'flags', 'risk', 'estimate']
  const own = started({ nicks: trio, rules, settings: { kinds: ['truefalse'], rounds: 4, duels: true, mixed: false } })
  own.state.settings.kinds = [...new Set(plan)]
  own.state.plan = plan
  own.away.add(0).add(1)
  pass(own, 6)
  toRanking(own)
  expect(host(own)).toMatchObject({ roundChoice: null, last: null })
  expect(toNext(own).kind).toBe('flags')

  const alone = table(plan, { nicks: ['Ana'] })
  expect(host(alone)).toMatchObject({ roundChoice: { chooser: alone.ids[0] }, last: null })
  choose(alone, 0, 'risk')
  expect(view(alone, 0).rivals).toBeNull()
  expect(view(alone, 0).duelAhead).toBe(false)
  expect(toNext(alone).kind).toBe('risk')
})

it('[FLOW-27] a restart keeps what can be chosen, then what is', () => {
  const plan: Kind[] = ['truefalse', 'flags', 'risk', 'estimate', 'truefalse']
  let own = table(plan, { settings: { games: true } })
  const before = host(own).roundChoice!
  expect(before.options).toHaveLength(3)
  own = restart(own)
  expect(host(own)).toMatchObject({ roundChoice: before, themeChoice: null, last: { can: ['round', 'duel'] } })
  choose(own, 0, 'risk')
  const { options } = own.state.themeChoice!
  own = restart(own)
  expect(host(own)).toMatchObject({ nextKind: 'risk', roundChoice: { chosen: 'risk' }, themeChoice: { options, chosen: null } })
  expect(own.state.plan).toEqual(['truefalse', 'risk', 'flags', 'estimate', 'truefalse'])
  own.game.chooseTheme(own.ids[0]!, options[1]!)
  expect(own.game.challenge(own.ids[0]!, own.ids[1]!)).toBeNull()
  own = restart(own)
  next(own)
  expect(own.state.interlude).toMatchObject({ kind: 'duel' })
  own = restart(own)
  while (own.state.interlude?.kind === 'duel') next(own)
  expect(own.state.interlude).toMatchObject({ kind: 'mini' })
  own = restart(own)
  expect(toNext(own)).toMatchObject({ kind: 'risk', theme: options[1] })
})

it('[FLOW-27] a chosen round without a theme stays after a restart', () => {
  let own = table(['truefalse', 'hints', 'flags', 'estimate', 'truefalse'])
  choose(own, 0, 'flags')
  own = restart(own)
  expect(host(own)).toMatchObject({ nextKind: 'flags', themeChoice: null, roundChoice: { chosen: 'flags' } })
  expect(toNext(own).kind).toBe('flags')
  expect(own.state.plan).toEqual(['truefalse', 'flags', 'hints', 'estimate', 'truefalse'])
})

it('[FLOW-27] a game saved before these choices goes on', () => {
  for (const kind of ['risk', 'flags'] as const) {
    const saved = table(['truefalse', kind, 'estimate', 'truefalse'])
    const own = restart(saved, (state) => {
      delete state.roundChoice
      delete state.last
      if (state.themeChoice) Object.assign(state.themeChoice, { endsAt: Date.now() + 10_000 })
    })
    const { themeChoice } = own.state
    // The duel tells who is last.
    expect(host(own).last!.side.name).toBe('Ana')
    if (kind === 'risk') own.game.chooseTheme(own.ids[0]!, themeChoice!.options[1]!)
    pass(own, 11)
    expect(phase(own)).toBe('ranking')
    expect(toNext(own)).toMatchObject({ kind, theme: kind === 'risk' ? themeChoice!.options[1] : null })
  }
})

it('[FLOW-33] the side that was choosing is removed', () => {
  const remove = (own: Table) => own.game.admin({ do: 'remove', player: own.ids[0]! })
  const round = table(['truefalse', 'flags', 'risk', 'estimate', 'truefalse'])
  expect(offered(round)).toHaveLength(3)
  remove(round)
  expect(host(round)).toMatchObject({ nextKind: 'flags', roundChoice: { chosen: 'flags' }, themeChoice: null, last: null })
  expect(toNext(round).kind).toBe('flags')

  // Where the round that is planned has a theme, drawn too.
  const both = table(['truefalse', 'hints', 'risk', 'estimate', 'truefalse'])
  remove(both)
  expect(host(both)).toMatchObject({ roundChoice: { chosen: 'hints' }, themeChoice: { chosen: 'one' } })

  const theme = table(['truefalse', 'risk', 'truefalse'])
  expect(host(theme).themeChoice!.chosen).toBeNull()
  remove(theme)
  const { chosen } = host(theme).themeChoice!
  expect(chosen).not.toBeNull()
  expect(toNext(theme)).toMatchObject({ kind: 'risk', theme: chosen })
  // Somebody else: the choice goes on.
  const other = table(['truefalse', 'risk', 'truefalse'])
  other.game.admin({ do: 'remove', player: other.ids[2]! })
  expect(host(other).themeChoice!.chosen).toBeNull()
})

it('[FLOW-34] who is last, at each ranking', () => {
  const own = table(['truefalse', 'estimate', 'timeline', 'truefalse'], { settings: { mixed: true } })
  const named = () => [host(own).last?.side.name, view(own, 2).last?.side.name]
  expect(named()).toEqual(['Ana', 'Ana'])
  const again = (away: number[] = []) => {
    next(own)
    until(own, 'reveal')
    ;[900, 100, 200].forEach((points, i) => setScore(own, i, points))
    for (const i of away) own.away.add(i)
    pass(own, away.length > 0 ? 6 : 0.25)
    for (let i = 0; i < 99 && phase(own) !== 'ranking'; i++) next(own)
  }
  again()
  expect(named()).toEqual(['Bob', 'Bob'])
  again([0, 1, 2])
  expect(named()).toEqual([undefined, undefined])
})

it('[FLOW-28] what has run out is neither offered nor announced', () => {
  const library = withQuestions(testLibrary(), (all) =>
    all.filter(({ type, theme }) => type === 'truefalse' || (type === 'estimate' && theme === 'one')),
  )
  const own = table(['truefalse', 'hints', 'flags', 'risk', 'estimate', 'truefalse'], { library })
  // Estimate takes the place of the hints.
  expect(host(own).nextKind).toBe('estimate')
  expect(offered(own)).toEqual(['estimate', 'flags'])
  choose(own, 0, 'flags')
  expect(own.state.plan).toEqual(['truefalse', 'flags', 'hints', 'risk', 'estimate', 'truefalse'])
  expect(toNext(own).kind).toBe('flags')
})

it('[LOG-15] who could choose, and what became of the plan', () => {
  const own = table(['truefalse', 'hints', 'risk', 'truefalse', 'flags', 'estimate'], { settings: { pot: true }, pot: 2 })
  const rounds = offered(own)!
  if (!rounds.includes('risk')) own.state.roundChoice!.options[1] = { round: 2, kind: 'risk' }
  choose(own, 0, 'risk')
  toNext(own)
  toRanking(own)
  expect(offered(own)![0]).toBe('hints')
  toNext(own)
  expect(lines(own, 'ranking')).toMatchObject([{ chooser: 'Ana', rounds }, { chooser: 'Ana', rounds: expect.any(Array) }])
  expect(lines(own, 'next-round')).toMatchObject([
    { player: 'Ana', round: 2, kind: 'risk', planned: 3, drawn: false, pot: 2 },
    { round: 3, kind: 'hints', planned: 3, drawn: true },
  ])
  const { told } = timeline(own)
  expect(told).toContain(`round for Ana among ${rounds.join(', ')}`)
  expect(told).toMatch(/Ana +chooses risk for round 2, in exchange with round 3/)
  expect(told).toContain('rounds: truefalse, risk, hints, truefalse, flags, estimate')
  expect(told).toContain('shared pot: round 2')
  expect(told).toMatch(/game +keeps round 3 as planned: hints/)
})
