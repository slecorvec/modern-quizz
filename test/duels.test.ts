import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { miniKey, readMini } from '../shared/minigames.ts'
import { mergeRules } from '../shared/rules.ts'
import { offeredKinds, type Action, type Kind, type Question, type Settings } from '../shared/types.ts'
import {
  ask,
  bool,
  everyone,
  four,
  gain,
  give,
  nothing,
  pass,
  phase,
  score,
  setScore,
  started,
  teamId,
  two,
  typed,
  until,
  view,
  type Choose,
  type Table,
} from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const right = four('Danube')
const wrong = four('Rhin')
const rules = mergeRules({ kinds: { truefalse: { questions: 2 } } })
type Options = NonNullable<Parameters<typeof started>[0]>
type Given = Parameters<typeof ask>[1]

/** Rounds of two questions of true or false, with duels. */
function table(options: Options = {}): Table {
  const { settings, ...others } = options
  const own = started({
    nicks: ['Ana', 'Bob', 'Cleo'],
    rules,
    settings: { kinds: ['truefalse'], duels: true, rounds: 3, ...settings },
    ...others,
  })
  // Every phone is there.
  pass(own, 0.25)
  return own
}
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
const rivals = (own: Table, i: number) => view(own, i).rivals?.map(({ name }) => name) ?? null
const sideId = (own: Table, i: number) => view(own, i).me.side
const challenge = (own: Table, i: number, target: number) =>
  own.game.challenge(own.ids[i]!, sideId(own, target))
const playing = (own: Table) => own.state.interlude?.kind === 'duel'

/** The ranking of the running round, with these scores: Ana is the last one by default. */
function toRanking(own: Table, scores: number[] = [100, 200, 300]) {
  const { roundIndex } = own.state
  const over = () => phase(own) === 'reveal' && !playing(own) && own.game['nextRound']() !== roundIndex
  while (!over()) next(own)
  scores.forEach((points, i) => setScore(own, i, points))
  pass(own, 0.25)
  next(own)
  expect(phase(own)).toBe('ranking')
}
/** The intro of a duel of Ana, the last one, against Bob. */
function toDuel(own: Table, scores?: number[], target = 1) {
  toRanking(own, scores)
  expect(challenge(own, 0, target)).toBeNull()
  next(own)
  expect(playing(own)).toBe(true)
  expect(phase(own)).toBe('intro')
}
/** The same, up to the question. */
function toQuestion(own: Table, scores?: number[]) {
  toDuel(own, scores)
  until(own, 'question')
}
/** An action of a player, against the side of another one. */
function use(own: Table, i: number, act: Action, target?: number) {
  return own.game.buy(own.ids[i]!, act === 'double' ? { do: act } : { do: act, target: sideId(own, target!) })
}
/** At the reveal of a duel: whose next gain it doubles. */
const doubled = (own: Table) => host(own).duel!.doubled!.map(({ name }) => name)
/** What the actions, and the duels, did at this reveal. */
const played = (own: Table) =>
  host(own).actions!.map(({ do: act, team, duel, points }) => [team.name, act, duel ? 'duel' : 'action', points])
const options = (own: Table) => host(own).duel!.options
const choose = (own: Table, i: number, theme = options(own)[0]!) =>
  own.game.chooseDuelTheme(own.ids[i]!, theme)
function reopen(own: Table, library = testLibrary()): Table {
  own.game.dispose()
  const state = JSON.parse(JSON.stringify(own.state)) as GameState
  const game = new Game(state, library, own.game['rules'], own.events)
  game.restore()
  return { ...own, state, game }
}
const lines = (own: Table, event: string) =>
  own.events.log.mock.calls.filter(([name]) => name === event).map(([, fields]) => fields!)

// --- Who, and when -------------------------------------------------------------------------

it('[DUEL-01] the last one of the ranking, against somebody ahead, once', () => {
  const own = table()
  ask(own)
  ;[100, 200, 300].forEach((points, i) => setScore(own, i, points))
  expect(everyone(own, rivals)).toEqual([null, null, null])
  expect(challenge(own, 0, 1)).toBe('duel-refused')
  toRanking(own)
  const { endsAt } = own.state
  expect(everyone(own, rivals)).toEqual([['Cleo', 'Bob'], null, null])
  expect(host(own).duel).toBeNull()
  expect(challenge(own, 1, 2)).toBe('duel-refused')
  expect(challenge(own, 0, 0)).toBe('duel-refused')
  expect(own.game.challenge(own.ids[0]!, 'nobody')).toBe('duel-refused')
  expect(own.state.duel!.opponent).toBeNull()

  expect(challenge(own, 0, 2)).toBeNull()
  challenge(own, 0, 1)
  for (const screen of [host(own), view(own, 0), view(own, 1), view(own, 2)]) {
    expect(screen.duel).toMatchObject({ challenger: { name: 'Ana' }, opponent: { name: 'Cleo' } })
  }
  expect(rivals(own, 0)).toBeNull()
  expect(own.state.endsAt).toBe(endsAt)
  expect(endsAt! - Date.now()).toBeGreaterThan(14_000)
  pass(own, 14)
  expect(phase(own)).toBe('ranking')
  pass(own, 1.5)
  expect(host(own)).toMatchObject({ phase: 'intro', duel: { opponent: { name: 'Cleo' } } })
})

it('[DUEL-29] the break after a duel is the long one, and names the next round', () => {
  const own = table({ settings: { breaks: { reveal: 20, ranking: 90 } } })
  const left = () => (own.state.endsAt! - Date.now()) / 1000
  until(own, 'reveal')
  expect(left()).toBe(20)
  toQuestion(own)
  until(own, 'reveal')
  expect(playing(own)).toBe(true)
  expect(left()).toBe(90)
  for (const screen of [host(own), view(own, 0)]) expect(screen.nextKind).toBe('truefalse')
})

it('[DUEL-02] no duel', () => {
  for (const duels of [false, undefined]) {
    const off = table({ settings: { duels } })
    toRanking(off)
    expect(rivals(off, 0)).toBeNull()
    expect(challenge(off, 0, 1)).toBe('duel-refused')
  }
  const alone = table({ nicks: ['Ana'] })
  toRanking(alone, [100])
  expect(rivals(alone, 0)).toBeNull()

  const absent = table()
  ask(absent)
  absent.away.add(1).add(2)
  pass(absent, 8)
  toRanking(absent)
  expect(rivals(absent, 0)).toBeNull()
  expect(challenge(absent, 0, 1)).toBe('duel-refused')

  // Nobody asks for one: three rounds, two rankings, then the podium.
  const none = table()
  let rankings = 0
  while (phase(none) !== 'podium') {
    expect(playing(none)).toBe(false)
    if (phase(none) === 'ranking') rankings++
    next(none)
  }
  expect(rankings).toBe(2)
  expect(challenge(none, 0, 1)).toBe('duel-refused')
  expect(none.state.history).toHaveLength(6)
})

it('[DUEL-03] the choice of the next theme is kept', () => {
  for (const duelFirst of [true, false]) {
    const own = table()
    toRanking(own)
    const theme = view(own, 0).themeChoice!.options[1]!
    if (duelFirst) challenge(own, 0, 1)
    own.game.chooseTheme(own.ids[0]!, theme)
    if (!duelFirst) challenge(own, 0, 1)
    pass(own, 15.5)
    expect(playing(own)).toBe(true)
    expect(own.state.themeChoice!.chosen).toBe(theme)
    until(own, 'question')
    ask(own)
    next(own)
    expect(host(own)).toMatchObject({ phase: 'intro', duel: null, round: { index: 1, theme } })
  }
})

it('[DUEL-04] the one who asked for it chooses the theme, for ten seconds', () => {
  const left = (own: Table) => (own.state.endsAt! - Date.now()) / 1000
  for (const [at, ends] of [[2, 8], [9, 12]] as const) {
    const own = table()
    toDuel(own)
    expect(left(own)).toBeCloseTo(10)
    expect(options(own)).toHaveLength(own.state.themeChoice ? 2 : 3)
    expect(options(own)).not.toContain(own.state.themeChoice?.chosen)
    expect(own.state.current).toBeNull()
    pass(own, at)
    const theme = options(own)[1]!
    choose(own, 1, theme)
    choose(own, 2, theme)
    choose(own, 0, 'small')
    expect(host(own).duel!.theme).toBeNull()
    choose(own, 0, theme)
    choose(own, 0, options(own)[0])
    expect(host(own).duel!.theme).toBe(theme)
    expect(left(own)).toBeCloseTo(ends - at)
    until(own, 'question')
    expect(host(own).question).toMatchObject({ kind: 'duel', theme, limit: 25 })
    // Nobody had it before the theme was known.
    expect(own.events.prepare.mock.calls.at(-1)![0]).toMatchObject({ kind: 'duel', theme })
  }

  const late = table()
  toDuel(late)
  pass(late, 9.5)
  expect(host(late).duel!.theme).toBeNull()
  pass(late, 1)
  expect(options(late)).toContain(host(late).duel!.theme)
  expect(phase(late)).toBe('intro')
  pass(late, 2)
  expect(phase(late)).toBe('intro')
  pass(late, 1)
  expect(phase(late)).not.toBe('intro')

  const one = table({ settings: { themes: ['one'] } })
  toDuel(one)
  expect(host(one).duel).toMatchObject({ options: ['one'], theme: 'one' })
  expect(left(one)).toBeCloseTo(8)

  // Four themes, one of which is that of the next round.
  const names = ['one', 'two', 'three', 'four']
  for (let i = 0; i < 20; i++) {
    const many = table({ library: testLibrary(12, names), settings: { themes: names } })
    toRanking(many)
    const chosen = many.state.themeChoice!.options[0]!
    many.game.chooseTheme(many.ids[0]!, chosen)
    challenge(many, 0, 1)
    next(many)
    expect([...options(many)].sort()).toEqual(names.filter((name) => name !== chosen).sort())
  }
})

// --- Points --------------------------------------------------------------------------------

it('[DUEL-05] the first of the two who is right wins, and only the one who asked has points', () => {
  const cases: [Choose, number, Choose, number, 'challenger' | 'opponent' | null][] = [
    [right, 3, right, 4, 'challenger'],
    [right, 4, right, 3, 'opponent'],
    [right, 3, right, 3, 'challenger'],
    [wrong, 1, right, 9, 'opponent'],
    [right, 25, wrong, 1, 'challenger'],
    [wrong, 1, wrong, 2, null],
    [nothing, 1, nothing, 2, null],
  ]
  for (const [mine, at, theirs, after, winner] of cases) {
    const own = table()
    toQuestion(own)
    ask(own, [0, mine, at], [1, theirs, after])
    const won = winner === 'challenger' ? 200 : 0
    expect([gain(own, 0), gain(own, 1)]).toEqual([won, 0])
    expect([score(own, 0), score(own, 1)]).toEqual([100 + won, 200])
    expect(host(own).duel!.winner).toBe(winner)
    expect(view(own, 0).result!.bonus).toBe(0)
  }

  // Bob's answer took 3 s, and arrives after the one of Ana, who took 4 s.
  const own = table()
  toQuestion(own)
  const { id, openAt } = own.state.current!
  pass(own, (openAt - Date.now()) / 1000 + 4)
  own.game.answer(own.ids[0]!, id, right(own), 4)
  pass(own, 1)
  own.game.answer(own.ids[1]!, id, right(own), 3)
  until(own, 'reveal')
  expect([gain(own, 0), gain(own, 1)]).toEqual([0, 0])
  expect(host(own).duel!.winner).toBe('opponent')

  // Neither with a score of zero.
  const poor = table()
  toRanking(poor, [0, 0, 300])
  expect(challenge(poor, 1, 0)).toBeNull()
  next(poor)
  ask(poor, [0, wrong, 1], [1, wrong, 1])
  expect([score(poor, 0), score(poor, 1)]).toEqual([0, 0])
})

it('[DUEL-06] the others win nothing, but have their next gain doubled when right', () => {
  const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay']
  const own = table({ nicks, teams: { Reds: [4, 5] }, settings: { teams: true } })
  const scores = [100, 700, 600, 500, 400]
  toQuestion(own, scores)
  ask(own, [0, wrong, 1], [1, wrong, 1], [2, right, 2], [3, right, 25], [4, right, 2], [5, wrong, 3])
  expect(everyone(own, gain)).toEqual([0, 0, 0, 0, 0, 0])
  expect(everyone(own, score)).toEqual([100, 700, 600, 500, 400, 400])
  expect(doubled(own)).toEqual(['Reds', 'Cleo', 'Dan'])
  const notice = { back: false, later: false }
  expect(everyone(own, (_, i) => view(own, i).doubled)).toEqual([null, null, ...Array(4).fill(notice)])

  const lost = table({ nicks, teams: { Reds: [4, 5] }, settings: { teams: true } })
  toQuestion(lost, scores)
  ask(lost, [2, wrong, 2], [4, right, 3], [5, wrong, 2])
  expect(everyone(lost, gain)).toEqual([0, 0, 0, 0, 0, 0])
  expect(everyone(lost, score)).toEqual([100, 700, 600, 500, 400, 400])
  expect(doubled(lost)).toEqual([])
  expect(everyone(lost, (_, i) => view(lost, i).doubled)).toEqual(Array(6).fill(null))

  const all = table({ nicks, teams: { Reds: [4, 5] }, settings: { teams: true } })
  toQuestion(all, scores)
  ask(all, [0, right, 2], [1, right, 2], [4, wrong, 3], [5, wrong, 2])
  // Neither for the two sides of the duel, right or not.
  expect(doubled(all)).toEqual([])
})

it('[DUEL-07] the whole team plays the duel', () => {
  const nicks = ['Ana', 'Abe', 'Alf', 'Bob', 'Bea']
  const own = table({ nicks, teams: { Reds: [0, 1, 2], Blues: [3, 4] }, settings: { teams: true } })
  toRanking(own, [100, 100, 100, 200])
  expect([0, 1, 2, 3, 4].map((i) => rivals(own, i))).toEqual([['Blues'], ['Blues'], ['Blues'], null, null])
  expect(own.game.challenge(own.ids[1]!, teamId(own, 'Blues'))).toBeNull()
  expect(own.game.challenge(own.ids[0]!, teamId(own, 'Blues'))).toBeNull()
  expect(lines(own, 'duel')).toMatchObject([{ player: 'Abe', target: 'Blues' }])
  next(own)
  const [first, second] = options(own)
  choose(own, 3, first)
  expect(host(own).duel!.theme).toBeNull()
  choose(own, 2, second)
  choose(own, 0, first)
  expect(host(own).duel!.theme).toBe(second)

  until(own, 'question')
  const { openAt } = own.state.current!
  const at = (i: number, pick: Choose, seconds: number) => {
    pass(own, (openAt - Date.now()) / 1000 + seconds)
    own.game.answer(own.ids[i]!, own.state.current!.id, pick(own), seconds)
  }
  expect(host(own).duel!.answered).toEqual({ challenger: false, opponent: false })
  at(0, wrong, 1)
  at(2, right, 3)
  expect(host(own).duel!.answered).toEqual({ challenger: false, opponent: false })
  at(3, right, 4)
  at(1, right, 5)
  // Bea has not answered yet.
  expect(host(own).duel!.answered).toEqual({ challenger: true, opponent: false })
  expect(view(own, 0).duel!.answered).toBeUndefined()
  at(4, nothing, 6)
  until(own, 'reveal')
  expect(everyone(own, gain)).toEqual([200, 200, 200, 0, 0])
  expect(own.state.history.at(-1)!.gains[teamId(own, 'Reds')]!.seconds).toBe(3)

  // The time is that of the first vote for the answer of the team, not of its first vote.
  const slow = table({ nicks, teams: { Reds: [0, 1, 2], Blues: [3, 4] }, settings: { teams: true } })
  toRanking(slow, [100, 100, 100, 200])
  expect(slow.game.challenge(slow.ids[0]!, teamId(slow, 'Blues'))).toBeNull()
  next(slow)
  ask(slow, [0, wrong, 1], [1, right, 5], [2, right, 6], [3, right, 4], [4, nothing, 2])
  expect(everyone(slow, gain)).toEqual([0, 0, 0, 0, 0])
  expect(host(slow).duel!.winner).toBe('opponent')
  expect(slow.state.history.at(-1)!.gains[teamId(slow, 'Reds')]!.seconds).toBe(5)
})

it('[DUEL-27] a team gives one answer: spreading over the choices does not win', () => {
  const nicks = ['Ana', 'Abe', 'Alf', 'Amy', 'Bob', 'Cleo', 'Cid', 'Cat', 'Coco']
  /** Reds, the last ones, against Bob, who says nothing. Greens are not in the duel. */
  const duel = (...given: Parameters<typeof ask>[1][]) => {
    const teams = { Reds: [0, 1, 2, 3], Greens: [5, 6, 7, 8] }
    const own = table({ nicks, teams, settings: { teams: true } })
    toRanking(own, [100, 100, 100, 100, 300, 200])
    expect(own.game.challenge(own.ids[0]!, own.ids[4]!)).toBeNull()
    next(own)
    ask(own, ...given)
    return own
  }
  const others = ['Rhin', 'Elbe', 'Oder']
  const wins = [0, 1, 2, 3].map((place) => {
    const labels = others.toSpliced(place, 0, 'Danube')
    const own = duel(...labels.map((label, i) => [i, four(label), i + 1] as [number, Choose, number]))
    const decided = view(own, 0).result!.decided
    expect(decided).toEqual({ mode: 'four', choice: host(own).question!.choices!.indexOf(labels[0]!) })
    expect(view(own, 0).result!.verdict).toBe(place === 0 ? 'right' : 'wrong')
    expect(score(own, 0)).toBe(place === 0 ? 300 : 100)
    return host(own).duel!.winner
  })
  expect(wins).toEqual(['challenger', null, null, null])

  const agreed = duel([0, right, 1], [1, wrong, 2], [2, wrong, 3])
  expect([gain(agreed, 0), host(agreed).duel!.winner]).toEqual([0, null])
  const blank = duel([0, nothing, 1], [1, nothing, 1], [2, right, 9], [3, nothing, 1])
  expect([gain(blank, 0), host(blank).duel!.winner]).toEqual([200, 'challenger'])
  const silent = duel([0, nothing, 1], [1, nothing, 1], [2, nothing, 9], [3, nothing, 1])
  expect([gain(silent, 0), host(silent).duel!.winner]).toEqual([0, null])
  expect(view(silent, 0).result).toMatchObject({ verdict: 'none', decided: null })

  const gone = table({ nicks, teams: { Reds: [0, 1, 2, 3] }, settings: { teams: true } })
  toRanking(gone, [100, 100, 100, 100, 300, 200, 200, 200, 200])
  expect(gone.game.challenge(gone.ids[0]!, gone.ids[4]!)).toBeNull()
  next(gone)
  until(gone, 'question')
  pass(gone, (gone.state.current!.openAt - Date.now()) / 1000 + 2)
  give(gone, 0, right, 1)
  give(gone, 1, wrong, 2)
  gone.game.admin({ do: 'remove', player: gone.ids[0]! })
  until(gone, 'reveal')
  expect(host(gone).duel!.winner).toBeNull()

  // The team that is not in the duel gives one answer too.
  const late = duel([5, right, 25], [6, wrong, 1])
  expect(doubled(late)).toEqual([])
  expect(view(late, 5).result).toMatchObject({ verdict: 'wrong', decided: { mode: 'four' } })
  expect(doubled(duel([5, right, 1], [6, wrong, 2]))).toEqual(['Greens'])
})

it('[DUEL-08] actions are for the question after the duel', () => {
  for (const cancelled of [false, true]) {
    const own = table({ nicks: ['Ana', 'Bob', 'Cleo', 'Dan'], settings: { actions: true } })
    const everybody = (pick: Choose): Given[] => [0, 1, 2, 3].map((i) => [i, pick, pick === right ? i + 2 : 10])
    ask(own)
    // In the middle of a round, no duel can come.
    expect(view(own, 1)).toMatchObject({ duelAhead: false })
    while (phase(own) !== 'reveal' || own.game['nextRound']() === 0) next(own)
    ;[600, 500, 300, 150].forEach((points, i) => setScore(own, i, points))
    pass(own, 0.25)
    expect(view(own, 1)).toMatchObject({ duelAhead: true })
    expect(use(own, 1, 'double')).toBeNull()
    expect(use(own, 2, 'block', 0)).toBeNull()
    next(own)
    expect(view(own, 3).freeAction).toBe(true)
    challenge(own, 3, 0)
    next(own)
    expect(view(own, 1)).toMatchObject({ duelAhead: true, bought: { do: 'double' } })
    expect(view(own, 2)).toMatchObject({ duelAhead: true, bought: { do: 'block' } })
    until(own, 'question')
    if (cancelled) {
      own.game.admin({ do: 'skip' })
      expect(view(own, 1).bought).toMatchObject({ do: 'double' })
      expect(view(own, 2).bought).toMatchObject({ do: 'block' })
    } else {
      // Ana, the quickest, wins nothing.
      ask(own, ...everybody(right))
      expect(everyone(own, gain)).toEqual([0, 0, 0, 0])
      expect(host(own).actions).toEqual([])
      expect(view(own, 2)).toMatchObject({ duelAhead: false, bought: { do: 'block' }, offer: null })
      expect(everyone(own, (_, i) => view(own, i).offer !== null)).toEqual([true, true, false, true])
      expect(use(own, 3, 'double')).toBeNull()
      next(own)
    }
    const before = everyone(own, score)
    ask(own, ...everybody(bool(true)))
    // Cleo too was right in the duel, and blocks Ana all the same.
    const gains = [0, 100, ...(cancelled ? [50, 50] : [100, 100])]
    expect(everyone(own, gain)).toEqual(gains)
    expect(everyone(own, score)).toEqual(before.map((points, i) => points + gains[i]!))
    // The double of Bob is an action only when the duel has been cancelled.
    const told = host(own).actions!.map(({ do: act, team, duel }) => [team.name, act, !!duel])
    expect(new Set(told)).toEqual(new Set([
      ['Bob', 'double', !cancelled],
      ['Cleo', 'block', false],
      ...(cancelled ? [] : [['Cleo', 'double', true], ['Dan', 'double', false]]),
    ]))
  }
})

it('[SCORE-07] the time of a duel separates nobody', () => {
  const own = table()
  ask(own, [0, bool(true), 5], [1, bool(true), 1], [2, bool(true), 4])
  toDuel(own)
  until(own, 'question')
  ask(own, [0, wrong, 3], [1, right, 25], [2, right, 25])
  for (const i of [0, 1, 2]) setScore(own, i, 300)
  expect(host(own).duel!.winner).not.toBeNull()
  expect([0, 1, 2].map((i) => view(own, i).me.rank)).toEqual([3, 1, 2])
})

// --- The double of the other sides ----------------------------------------------------------

/** Four players, a round of *choose your risk* after the duel; each gives the same answer at the limit: 100 points. */
const four4 = ['Ana', 'Bob', 'Cleo', 'Dan']
function risky(options: Options = {}) {
  const { settings, ...others } = options
  return table({
    nicks: four4,
    rules: mergeRules({ kinds: { risk: { questions: 2 }, truefalse: { questions: 2 } } }),
    settings: { kinds: ['risk'], actions: true, ...settings },
    ...others,
  })
}
const scores = [100, 400, 300, 200]
/** The reveal of a duel of Ana against Bob that Ana wins, these other players being right. */
function duelWon(own: Table, ...others: number[]) {
  if (!playing(own)) toDuel(own, scores)
  ask(own, [0, right, 1], ...others.map((i): Given => [i, right, 2]))
}
const all = (pick: Choose = right, seconds = 25) => [0, 1, 2, 3].map((i): Given => [i, pick, seconds])
const perfect: Choose = ({ state }) => ({ mode: 'mini', play: readMini(state.current!.key)!.right.flat() })

it('[DUEL-30] the next gain of the others who are right is doubled, once', () => {
  for (const actions of [false, true]) {
    const won = [[2, right, 2], [3, right, 25], [4, wrong, 25]] as Given[]
    const lost = [[2, wrong, 2]] as Given[]
    for (const [given, cleo, greens] of [[won, 300, 150], [lost, -25, 0]] as const) {
      const own = risky({ nicks: [...four4, 'Eve'], teams: { Greens: [3, 4] }, settings: { actions, teams: true } })
      toDuel(own, scores)
      ask(own, [0, right, 1], [2, right, 2], [3, right, 2], [4, right, 3])
      expect(doubled(own).sort()).toEqual(['Cleo', 'Greens'])
      expect(view(own, 0).doubled).toBeNull()
      next(own)
      until(own, 'question')
      for (const i of [2, 3, 4]) expect(view(own, i).doubled).toEqual({ back: false, later: false })
      const before = [score(own, 2), score(own, 3)]
      ask(own, ...given)
      expect([gain(own, 2), gain(own, 3)]).toEqual([cleo, greens])
      expect([score(own, 2), score(own, 3)]).toEqual([before[0]! + cleo, before[1]! + greens])
      expect(played(own).sort()).toEqual([
        ['Cleo', 'double', 'duel', Math.max(0, cleo / 2)],
        ['Greens', 'double', 'duel', greens / 2],
      ])
      expect(view(own, 2).doubled).toBeNull()
      ask(own, [2, right, 2])
      expect(gain(own, 2)).toBe(150)
      expect(host(own).actions).toEqual([])
    }
  }
})

it('[DUEL-31] the next gain, whatever comes next', () => {
  const mini = table({ nicks: four4 })
  mini.state.interludes = [{ kind: 'mini', game: 'sums', keys: [miniKey('sums', 'normal', 1)], round: 1 }]
  duelWon(mini, 2)
  ask(mini, [2, perfect, 1])
  expect(host(mini).interlude).not.toBeNull()
  expect(gain(mini, 2)).toBe(300)
  ask(mini, [2, bool(true), 10])
  expect(gain(mini, 2)).toBe(50)

  const climbing = () => {
    const own = table({ nicks: four4, settings: { actions: true } })
    own.state.plan = ['truefalse', 'ladder', 'truefalse']
    return own
  }
  const plain = climbing()
  duelWon(plain)
  const usual = score(plain, 2)
  ask(plain, [2, right, 2])
  ask(plain, [2, nothing, 2])
  const climbed = score(plain, 2) - usual
  expect(climbed).toBeGreaterThan(0)

  const ladder = climbing()
  duelWon(ladder, 2)
  expect(doubled(ladder)).toEqual(['Cleo'])
  const later = { back: false, later: true }
  expect(view(ladder, 2).doubled).toEqual(later)
  const from = score(ladder, 2)
  ask(ladder, [2, right, 2])
  expect(host(ladder).actions ?? []).toEqual([])
  expect(view(ladder, 2).doubled).toEqual(later)
  ask(ladder, [2, nothing, 2])
  expect(view(ladder, 2).doubled).toEqual({ back: false, later: false })
  expect(score(ladder, 2) - from).toBe(climbed)
  ask(ladder, [2, bool(true), 10])
  expect(gain(ladder, 2)).toBe(100)

  // A second duel before the question that the first one doubles.
  for (const pick of [wrong, right]) {
    const twice = climbing()
    duelWon(twice, 2)
    ask(twice, [2, nothing, 2])
    toRanking(twice, scores)
    expect(challenge(twice, 0, 1)).toBeNull()
    next(twice)
    ask(twice, [0, right, 1], [2, pick, 2])
    expect(doubled(twice)).toEqual(['Cleo'])
    ask(twice, [2, bool(true), 10])
    expect(gain(twice, 2)).toBe(100)
    expect(played(twice)).toEqual([['Cleo', 'double', 'duel', 50]])
  }

  const end = table({ nicks: four4, settings: { rounds: 2 } })
  end.state.plan = ['truefalse', 'ladder']
  toDuel(end, scores)
  expect(host(end).duel!.doubles).toBe(false)
  duelWon(end, 2)
  expect(doubled(end)).toEqual([])
  for (; phase(end) !== 'podium'; next(end)) expect(view(end, 2).doubled).toBeNull()

  const last = table({ nicks: four4, settings: { rounds: 2, lastDouble: true } })
  toDuel(last, scores)
  expect(host(last).duel!.doubles).toBe(true)
  duelWon(last, 2)
  ask(last, [2, bool(true), 10])
  expect(gain(last, 2)).toBe(200)

  // Nobody else plays: nothing to promise.
  const two = table({ nicks: ['Ana', 'Bob'] })
  toDuel(two, [100, 200])
  expect(host(two).duel!.doubles).toBe(false)
})

it('[DUEL-32] never adds to the action, which is given back', () => {
  const own = risky()
  while (phase(own) !== 'reveal' || own.game['nextRound']() === 0) next(own)
  scores.forEach((points, i) => setScore(own, i, points))
  expect(use(own, 2, 'double')).toBeNull()
  expect(use(own, 3, 'steal', 2)).toBeNull()
  next(own)
  challenge(own, 0, 1)
  next(own)
  expect(view(own, 2)).toMatchObject({ bought: { do: 'double' }, doubled: null })
  duelWon(own, 2, 3)
  expect(view(own, 2)).toMatchObject({ bought: null, doubled: { back: true, later: false } })
  expect(view(own, 3)).toMatchObject({ bought: { do: 'steal' }, doubled: { back: false } })
  expect(view(own, 2).offer!.actions.double.why).toBe('duel')
  expect(use(own, 2, 'double')).toBe('action-refused')
  expect(use(own, 2, 'steal', 1)).toBeNull()
  ask(own, ...all())
  // Cleo: 200, of which Dan takes half, and half of Bob's 100. Dan: 200 and 100.
  expect(everyone(own, gain)).toEqual([100, 50, 150, 300])
  expect(view(own, 2).offer!.actions).toMatchObject({ double: { why: null, left: 1 }, steal: { why: 'used' } })
  expect(use(own, 2, 'double')).toBeNull()
  ask(own, ...all())
  expect(gain(own, 2)).toBe(200)

  const other = risky()
  duelWon(other, 2)
  expect(view(other, 2).doubled).toEqual({ back: false, later: false })
  expect(use(other, 2, 'double')).toBe('action-refused')
})

it('[DUEL-33] the doubled gain can be stolen or blocked', () => {
  const gains = (act: Action, who: number, target: number) => {
    const own = risky()
    duelWon(own, 2)
    setScore(own, 0, 100)
    expect(use(own, who, act, target)).toBeNull()
    ask(own, ...all())
    return everyone(own, gain)
  }
  expect(gains('steal', 3, 2)).toEqual([100, 100, 100, 200])
  expect(gains('block', 3, 2)).toEqual([100, 100, 0, 100])
  expect(gains('steal', 2, 1)).toEqual([100, 50, 250, 100])
})

it('[DUEL-34] a cancelled question gives the double back, a cancelled duel takes it back', () => {
  const before = risky()
  duelWon(before, 2)
  next(before)
  until(before, 'question')
  before.game.admin({ do: 'skip' })
  expect(view(before, 2).doubled).toEqual({ back: false, later: false })
  ask(before, ...all())
  expect(gain(before, 2)).toBe(200)

  const after = risky({ rules: mergeRules({ kinds: { risk: { questions: 4 } } }) })
  duelWon(after, 2)
  ask(after, ...all())
  const from = score(after, 2)
  expect(use(after, 2, 'double')).toBeNull()
  after.game.admin({ do: 'skip' })
  expect(score(after, 2)).toBe(from - 200)
  expect(view(after, 2)).toMatchObject({ bought: null, doubled: { back: true, later: false } })
  ask(after, ...all())
  expect(gain(after, 2)).toBe(200)
  expect(played(after)).toEqual([['Cleo', 'double', 'duel', 100]])
  expect(use(after, 2, 'double')).toBeNull()

  for (const acts of [false, true]) {
    const own = risky()
    while (phase(own) !== 'reveal' || own.game['nextRound']() === 0) next(own)
    scores.forEach((points, i) => setScore(own, i, points))
    expect(use(own, 2, 'double')).toBeNull()
    next(own)
    challenge(own, 0, 1)
    next(own)
    duelWon(own, 2)
    if (acts) expect(use(own, 2, 'block', 1)).toBeNull()
    own.game.admin({ do: 'skip' })
    expect(view(own, 2)).toMatchObject({ doubled: null, bought: { do: acts ? 'block' : 'double' } })
    ask(own, ...all())
    expect([gain(own, 1), gain(own, 2)]).toEqual(acts ? [0, 100] : [100, 200])
    expect(played(own)).toEqual([['Cleo', acts ? 'block' : 'double', 'action', 100]])
    const { double, block } = view(own, 2).offer!.actions
    expect([double.why, block.why]).toEqual(acts ? [null, 'used'] : ['used', null])
  }
})

it('[DUEL-34] a double of the last side, given back then used again by a cancelled duel', () => {
  const own = risky()
  // Cleo is the last one of the first round, where no duel is asked for.
  toRanking(own, [200, 400, 100, 300])
  expect(view(own, 2).freeAction).toBe(true)
  next(own)
  while (phase(own) !== 'reveal' || own.game['nextRound']() === 1) next(own)
  scores.forEach((points, i) => setScore(own, i, points))
  expect(use(own, 2, 'double')).toBeNull()
  next(own)
  challenge(own, 0, 1)
  next(own)
  duelWon(own, 2)
  expect(view(own, 2).doubled).toMatchObject({ back: true })
  own.game.admin({ do: 'skip' })
  expect(view(own, 2).bought).toMatchObject({ do: 'double' })
  ask(own, ...all())
  expect(gain(own, 2)).toBe(200)
  expect(view(own, 2).offer!.actions.double).toEqual({ left: 1, why: null })
})

it('[DUEL-35] survives a restart, and the end of its side', () => {
  const again = (own: Table) => {
    const back = reopen(own)
    back.game.admin({ do: 'resume' })
    return back
  }
  const notice = { back: false, later: false }
  let own = risky()
  duelWon(own, 2)
  own = again(own)
  expect(doubled(own)).toEqual(['Cleo'])
  expect(view(own, 2).doubled).toEqual(notice)
  next(own)
  until(own, 'question')
  // That one is cancelled.
  own = again(own)
  expect(view(own, 2).doubled).toEqual(notice)
  ask(own, ...all())
  expect(gain(own, 2)).toBe(200)

  let ladder = table({ nicks: four4 })
  ladder.state.plan = ['truefalse', 'ladder', 'truefalse']
  duelWon(ladder, 2)
  ask(ladder, [2, nothing, 2])
  until(ladder, 'ranking')
  ladder = again(ladder)
  expect(view(ladder, 2).doubled).toEqual(notice)
  ask(ladder, [2, bool(true), 10])
  expect(gain(ladder, 2)).toBe(100)

  const gone = risky()
  duelWon(gone, 2, 3)
  gone.game.admin({ do: 'remove', player: gone.ids[2]! })
  expect(doubled(gone)).toEqual(['Dan'])
  expect(gone.state.doubled).toHaveLength(1)
  ask(gone, [3, right, 25])
  expect(played(gone)).toEqual([['Dan', 'double', 'duel', 100]])
  while (phase(gone) !== 'podium') next(gone)

  // As the version before wrote it: Cleo won points, and nothing was doubled.
  let old = risky()
  duelWon(old, 2)
  const last = old.state.history.at(-1)!
  delete old.state.doubled
  delete last.duel!.doubled
  delete last.duel!.returned
  old = again(old)
  expect(doubled(old)).toEqual([])
  expect(view(old, 2)).toMatchObject({ doubled: null, result: { verdict: 'right' } })
  ask(old, ...all())
  expect(gain(old, 2)).toBe(100)
  old = reopen(old)
  while (phase(old) !== 'podium') next(old)
})

// --- Its place in the game ------------------------------------------------------------------

it('[DUEL-09] before a mini-game, and before a ladder', () => {
  const own = table()
  own.state.interludes = [{ kind: 'mini', game: 'sums', keys: [miniKey('sums', 'normal', 1)], round: 1 }]
  toRanking(own)
  challenge(own, 0, 1)
  const steps: string[] = []
  while (own.state.roundIndex === 0) {
    const { phase: now, duel, interlude, nextInterlude } = host(own)
    if (now === 'intro') steps.push(duel ? 'duel' : interlude!.game)
    if (now !== 'intro' ? now === 'reveal' && duel : duel) expect(nextInterlude).toMatchObject({ game: 'sums' })
    next(own)
  }
  expect(steps).toEqual(['duel', 'sums'])
  expect(host(own)).toMatchObject({ phase: 'intro', interlude: null, duel: null, round: { index: 1 } })

  const ladder = table()
  ladder.state.plan[1] = 'ladder'
  toDuel(ladder)
  expect(host(ladder).ladder).toBeNull()
  until(ladder, 'question')
  ask(ladder, [0, right, 3])
  expect(gain(ladder, 0)).toBe(200)
  next(ladder)
  expect(host(ladder)).toMatchObject({ phase: 'intro', round: { kind: 'ladder', index: 1 } })
  expect(host(ladder).ladder!.climbing).toBe(3)
  expect(ladder.state.round!.keys).toHaveLength(15)
})

it('[DUEL-10] neither doubled nor counted among the rounds and the questions', () => {
  const own = table({ settings: { rounds: 2, lastDouble: true } })
  ask(own, [0, bool(false), 1])
  toDuel(own)
  for (const screen of [host(own), view(own, 0)]) {
    expect(screen).toMatchObject({ progress: null, interlude: null, round: { index: 0, double: false } })
  }
  until(own, 'question')
  ask(own, [0, right, 3], [2, right, 25])
  expect([gain(own, 0), gain(own, 2)]).toEqual([200, 0])
  expect(own.state.history.at(-1)).toMatchObject({ kind: 'duel', round: 1, double: false })
  next(own)
  expect(host(own)).toMatchObject({ progress: { index: 0, total: 2 }, round: { index: 1, double: true } })
  ask(own, [0, bool(true), 10])
  expect(gain(own, 0)).toBe(100)
  while (phase(own) !== 'podium') next(own)
  expect(own.state.rankings!.map(({ round }) => round)).toEqual([0, 1])
  // 100 at the ranking, then the duel and one doubled question.
  expect(view(own, 0).recap!.rounds.map(({ points }) => points)).toEqual([100, 300])
})

it('[DUEL-11] whole games, whatever the admin does', { timeout: 60_000 }, () => {
  const small = mergeRules({
    kinds: Object.fromEntries(offeredKinds.filter((kind) => kind !== 'ladder').map((kind) => [kind, { questions: 3 }])),
  })
  const random = (n: number) => Math.floor(Math.random() * n)
  let duels = 0
  for (let i = 0; i < 60; i++) {
    const difficulty = (['easy', 'normal', 'hard'] as const)[i % 3]!
    const own = started({
      nicks: ['Ana', 'Bob', 'Cleo'],
      rules: small,
      // At level 3, enough for a hard game too.
      library: testLibrary(i % 5 === 0 ? 6 : 14),
      settings: {
        ...{ kinds: [...offeredKinds], rounds: 10, games: true, duels: true, actions: true, difficulty },
        ...{ mixed: i % 2 === 0, adaptive: i % 4 < 2 },
      },
    })
    for (let step = 0; step < 3000 && phase(own) !== 'podium'; step++) {
      if (own.state.current) own.game.markTrack(own.state.current.id, true)
      if (phase(own) === 'ranking') {
        const last = own.ids.findIndex((id) => id === own.state.duel?.challenger)
        const [rival] = last < 0 ? [] : (view(own, last).rivals ?? [])
        if (rival) expect(own.game.challenge(own.ids[last]!, rival.id)).toBeNull()
      }
      const { duel } = own.state.interlude?.kind === 'duel' ? host(own) : { duel: null }
      if (duel && phase(own) === 'intro' && !duel.theme && random(2)) {
        own.game.chooseDuelTheme(duel.challenger.id, duel.options[0]!)
      }
      if (duel && phase(own) === 'question') {
        duels++
        const { key } = own.state.current!
        const { difficulty: level } = own.game['find'](key) as { difficulty: number }
        expect(host(own).question!.theme).toBe(duel.theme)
        expect(own.game['levels']()).toContain(level)
      }
      if (phase(own) === 'question' && own.state.current!.deal?.choices.includes('Danube')) {
        own.ids.forEach((id, n) => {
          if (random(2)) own.game.answer(id, own.state.current!.id, n ? right(own) : wrong(own), 1)
        })
      }
      own.game.admin({ do: random(10) === 0 ? 'skip' : 'next' })
    }
    expect(phase(own)).toBe('podium')
    const asked = lines(own, 'question').map(({ key }) => key)
    expect(asked.filter((key, n) => asked.indexOf(key) !== n)).toEqual([])
  }
  expect(duels).toBeGreaterThan(100)
})

it('[DUEL-12] never a question that the rounds to come need', () => {
  /** That many questions with choices left at the ranking, the next round being of that kind. */
  const left = (count: number, kind: Kind, then: Kind = 'truefalse', keep = count) => {
    let choices = 0
    const library = withQuestions(testLibrary(20, ['one']), (all) =>
      all.filter(({ type }) => type !== 'choice' || ++choices <= keep),
    )
    const own = table({ library, rules: mergeRules({ kinds: { truefalse: { questions: 2 }, ladder: { questions: 5 } } }) })
    own.state.plan = ['truefalse', kind, then]
    toRanking(own)
    return own
  }
  expect(rivals(left(0, 'truefalse'), 0)).toBeNull()
  expect(rivals(left(1, 'truefalse'), 0)).toHaveLength(2)
  expect(rivals(left(8, 'risk'), 0)).toBeNull()
  expect(rivals(left(5, 'ladder'), 0)).toBeNull()
  // The round of choose your risk before the ladder takes eight.
  expect(rivals(left(13, 'risk', 'ladder'), 0)).toBeNull()
  const more = left(14, 'risk', 'ladder')
  challenge(more, 0, 1)
  while (phase(more) !== 'podium' && more.state.round!.kind !== 'ladder') next(more)
  expect(more.state.round!.keys).toHaveLength(5)
  for (const [count, kind, size] of [[9, 'risk', 8], [6, 'ladder', 5]] as const) {
    const own = left(count, kind)
    challenge(own, 0, 1)
    while (own.state.roundIndex === 0) next(own)
    expect(own.state.round).toMatchObject({ kind })
    expect(own.state.round!.keys).toHaveLength(size)
  }
})

it('[DUEL-12] the next round keeps its kind, its theme and its questions', () => {
  const choice = testLibrary().get('fr', 't/one-c0')!
  const bools = testLibrary().get('fr', 't/one-b0')!
  // Near the level, theme one has just a round; far from it, theme two has just another one.
  const questions = [
    ...Array.from({ length: 4 }, (_, i) => ({ ...choice, key: `t/a${i}`, theme: 'one', difficulty: 2 })),
    ...Array.from({ length: 4 }, (_, i) => ({ ...choice, key: `t/b${i}`, theme: 'two', difficulty: 5 })),
    ...Array.from({ length: 20 }, (_, i) => ({ ...bools, key: `t/v${i}`, theme: i % 2 ? 'two' : 'three', difficulty: 2 })),
  ] as Question[]
  const themes = ['one', 'two', 'three'].map((id) => ({ id, fr: id, en: id }))
  const library = new Library(themes, [{ ...testLibrary().packs[0]!, questions: { fr: questions } }])
  // Every pick is random: more than once, to meet each of them.
  for (let i = 0; i < 10; i++) {
    const own = table({
      library,
      rules: mergeRules({ kinds: { risk: { questions: 4 }, truefalse: { questions: 2 } } }),
      settings: { kinds: ['truefalse'], themes: ['one', 'two', 'three'], mixed: false, adaptive: true, rounds: 4 },
    })
    // Risk has already been planned: from then on, it only comes with a full round.
    own.state.settings.kinds = ['risk', 'truefalse']
    own.state.plan = ['risk', 'risk', 'truefalse', 'truefalse']
    toRanking(own)
    expect(host(own).nextKind).toBe('risk')
    own.state.themeChoice!.options = ['one']
    own.state.themeChoice!.chosen = 'one'
    challenge(own, 0, 1)
    while (own.state.roundIndex === 0) next(own)
    expect(lines(own, 'duel-theme')).toMatchObject([{ theme: 'two' }])
    expect(own.state.round).toMatchObject({ kind: 'risk', theme: 'one' })
    expect(own.state.round!.keys).toHaveLength(4)
    own.game.dispose()
  }
})

it('[DUEL-13] says nothing of the level of the players', () => {
  for (const [level, wanted] of [[1, 1], [3, 3]] as const) {
    for (const pick of [right, wrong]) {
      const own = table({ settings: { adaptive: true } })
      toRanking(own)
      own.state.level = level
      challenge(own, 0, 1)
      next(own)
      until(own, 'question')
      const question = own.game['find'](own.state.current!.key)
      expect(question).toMatchObject({ type: 'choice', difficulty: wanted })
      ask(own, [0, pick, 1], [1, pick, 1], [2, pick, 1])
      expect(own.state.level).toBe(level)
      expect(host(own).shift).toBeNull()
    }
  }
})

// --- Edge cases -----------------------------------------------------------------------------

it('[DUEL-14] a side is away', () => {
  const own = table()
  toRanking(own)
  challenge(own, 0, 1)
  own.away.add(0)
  pass(own, 15.5)
  expect(playing(own)).toBe(true)
  pass(own, 10.5)
  expect(host(own).duel!.theme).not.toBeNull()
  ask(own, [1, right, 3], [2, nothing, 3])
  expect(host(own).duel!.winner).toBe('opponent')

  const left = table()
  toQuestion(left)
  left.away.add(1)
  const { openAt } = left.state.current!
  ask(left, [0, right, 2], [2, nothing, 2])
  expect(gain(left, 0)).toBe(200)
  // The absent phone is missed after 5 s, and 3 s of grace.
  expect((Date.now() - openAt) / 1000).toBeLessThan(10)
})

it('[DUEL-15] a side is removed', () => {
  for (const removed of [0, 1]) {
    const gone = (own: Table) => own.game.admin({ do: 'remove', player: own.ids[removed]! })
    const others = [0, 1, 2].filter((i) => i !== removed)

    const ranked = table()
    toRanking(ranked)
    challenge(ranked, 0, 1)
    gone(ranked)
    expect(host(ranked).duel).toBeNull()
    if (removed === 1) {
      expect(rivals(ranked, 0)).toEqual(['Cleo'])
      expect(challenge(ranked, 0, 2)).toBeNull()
    }
    next(ranked)
    expect(playing(ranked)).toBe(removed === 1)

    for (const when of ['intro', 'question', 'paused'] as const) {
      const own = table()
      toDuel(own)
      if (when !== 'intro') {
        until(own, 'question')
        own.game.answer(own.ids[others[0]!]!, own.state.current!.id, right(own), 1)
      }
      if (when === 'paused') own.game.admin({ do: 'pause' })
      pass(own, 1)
      gone(own)
      expect(host(own), when).toMatchObject({ phase: 'intro', duel: null, round: { index: 1 } })
      expect(host(own).paused !== null).toBe(when === 'paused')
      if (when === 'paused') {
        pass(own, 20)
        expect(phase(own)).toBe('intro')
        own.game.admin({ do: 'resume' })
      }
      // Its intro lasts as long as any other.
      expect(own.state.endsAt! - Date.now()).toBe(8000)
      for (const i of others) expect(score(own, i)).toBe([100, 200, 300][i])
      expect(own.state.history.some(({ duel }) => duel)).toBe(false)
      expect(lines(own, 'duel-cancelled')).toHaveLength(1)
    }

    const told = table()
    toQuestion(told)
    ask(told, [0, right, 3], [1, wrong, 3], [2, right, 25])
    gone(told)
    expect(phase(told)).toBe('reveal')
    expect(view(told, 2).doubled).toEqual({ back: false, later: false })
    if (removed) expect(score(told, 0)).toBe(300)
    next(told)
    expect(host(told)).toMatchObject({ phase: 'intro', round: { index: 1 } })
  }
})

it('[DUEL-16] cancelled, stopped, or hurried by the admin', () => {
  for (const when of ['reading', 'question', 'reveal'] as const) {
    const own = table()
    toDuel(own)
    until(own, when === 'reveal' ? 'question' : when)
    if (when === 'reveal') {
      ask(own, [0, right, 3], [1, right, 5], [2, right, 3])
      expect(score(own, 0)).toBe(300)
    }
    own.game.admin({ do: 'skip' })
    expect(everyone(own, score)).toEqual([100, 200, 300])
    expect(host(own)).toMatchObject({ phase: 'intro', duel: null, round: { index: 1 } })
    // Cleo was right: her next gain is not doubled any more.
    expect(everyone(own, (_, i) => view(own, i).doubled)).toEqual([null, null, null])
    // The right time of a cancelled answer does not separate equal scores either.
    expect(own.state.players.map(({ rightCount }) => rightCount)).toEqual([0, 0, 0])
    while (phase(own) !== 'ranking') {
      expect(playing(own)).toBe(false)
      next(own)
    }
  }
  const stopped = table()
  toQuestion(stopped)
  stopped.game.answer(stopped.ids[0]!, stopped.state.current!.id, right(stopped), 1)
  stopped.game.admin({ do: 'stop' })
  expect(phase(stopped)).toBe('podium')
  expect(everyone(stopped, score)).toEqual([100, 200, 300])
  expect(host(stopped).duel).toBeNull()
  const after = table()
  toQuestion(after)
  ask(after, [2, right, 2])
  next(after)
  until(after, 'question')
  expect(view(after, 2).doubled).not.toBeNull()
  after.game.admin({ do: 'stop' })
  expect(view(after, 2).doubled).toBeNull()

  const hurried = table()
  toDuel(hurried)
  next(hurried)
  expect(phase(hurried)).toBe('loading')
  expect(options(hurried)).toContain(host(hurried).duel!.theme)
})

it('[DUEL-17] the server restarts', () => {
  const wait = (own: Table) => {
    expect(host(own).paused).not.toBeNull()
    pass(own, 1)
    own.game.admin({ do: 'resume' })
  }
  let before = table()
  toRanking(before)
  before = reopen(before)
  wait(before)
  expect(rivals(before, 0)).toEqual(['Cleo', 'Bob'])
  expect(challenge(before, 0, 1)).toBeNull()
  before = reopen(before)
  wait(before)
  expect(host(before).duel).toMatchObject({ opponent: { name: 'Bob' } })
  next(before)
  expect(playing(before)).toBe(true)

  for (const when of ['choice', 'intro', 'reading', 'question', 'reveal'] as const) {
    let own = table()
    toRanking(own)
    const theme = view(own, 0).themeChoice!.options[1]!
    own.game.chooseTheme(own.ids[0]!, theme)
    challenge(own, 0, 1)
    next(own)
    const offered = options(own)
    if (when !== 'choice') choose(own, 0)
    if (when === 'reading' || when === 'question') until(own, when)
    if (when === 'reveal') ask(own, [0, right, 3])
    own = reopen(own)
    const shown = ['choice', 'intro', 'reveal'].includes(when)
    expect(host(own).duel !== null, when).toBe(shown)
    expect(everyone(own, score)).toEqual([when === 'reveal' ? 300 : 100, 200, 300])
    wait(own)
    if (when === 'choice') {
      expect(options(own)).toEqual(offered)
      choose(own, 0, offered[0])
      expect(host(own).duel!.theme).toBe(offered[0])
    }
    if (when === 'choice' || when === 'intro') {
      ask(own, [1, right, 3])
      expect(host(own).duel!.winner).toBe('opponent')
      next(own)
    }
    if (when === 'reveal') next(own)
    expect(host(own), when).toMatchObject({ phase: 'intro', duel: null, round: { index: 1, theme } })
  }

  // An action used before the duel waits for the question after it.
  for (const when of ['reading', 'question']) {
    let own = table({ settings: { actions: true } })
    ask(own)
    next(own)
    ask(own)
    ;[100, 200, 300].forEach((points, i) => setScore(own, i, points))
    expect(own.game.buy(own.ids[1]!, { do: 'double' })).toBeNull()
    next(own)
    expect(challenge(own, 0, 1)).toBeNull()
    next(own)
    until(own, when)
    own = reopen(own)
    wait(own)
    expect(host(own).duel).toBeNull()
    expect(view(own, 1).bought, when).toMatchObject({ do: 'double' })
    ask(own, [1, bool(true), 10])
    expect(score(own, 1)).toBe(200 + 100)
  }

  // The questions of the duel have left the packs meanwhile.
  let empty = table()
  toDuel(empty)
  empty = reopen(empty, withQuestions(testLibrary(), (all) => all.filter(({ type }) => type !== 'choice')))
  expect(host(empty)).toMatchObject({ phase: 'intro', duel: null, round: { index: 1 } })
})

it('[DUEL-18] who is last', () => {
  const equal = table()
  // Ana and Bob are right once each, Bob quicker.
  ask(equal, [0, bool(true), 5], [1, bool(true), 2])
  toRanking(equal, [100, 100, 300])
  expect(everyone(equal, rivals)).toEqual([['Cleo', 'Bob'], null, null])

  const zero = table()
  toRanking(zero, [0, 0, 0])
  expect(everyone(zero, rivals)).toEqual([null, null, ['Ana', 'Bob']])
  expect(challenge(zero, 2, 0)).toBeNull()

  const late = table()
  const dan = late.game.join('Dan')
  if (typeof dan === 'string') throw new Error(dan)
  late.ids.push(dan.id)
  toRanking(late, [100, 200, 300, 0])
  expect(everyone(late, rivals)).toEqual([['Cleo', 'Bob'], null, null, null])

  const absent = table({ settings: { actions: true } })
  ask(absent)
  absent.away.add(0)
  pass(absent, 8)
  toRanking(absent)
  expect(everyone(absent, rivals)).toEqual([null, ['Cleo'], null])
  expect(view(absent, 1).freeAction).toBe(true)
})

it('[DUEL-19] twelve opponents at most, just ahead', () => {
  const nicks = Array.from({ length: 15 }, (_, i) => `P${i}`)
  const own = table({ nicks })
  ask(own)
  own.away.add(3)
  pass(own, 8)
  toRanking(own, nicks.map((_, i) => 100 * (i + 1)))
  expect(rivals(own, 0)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 2, 1].map((i) => `P${i}`))
  expect(challenge(own, 0, 14)).toBe('duel-refused')
  expect(challenge(own, 0, 3)).toBe('duel-refused')
  expect(challenge(own, 0, 13)).toBeNull()
})

it('[DUEL-21] in the summary', () => {
  const [full, plain] = [true, false].map((duels) => {
    const one = table({ settings: { rounds: 5, duels } })
    const turns: [number, ...[number, Choose, number][]][] = [
      [1, [0, right, 3], [1, right, 4], [2, wrong, 1]],
      [2, [0, wrong, 1], [2, right, 4]],
      [1, [0, wrong, 1], [1, wrong, 1], [2, right, 2]],
      [1, [0, right, 1]],
    ]
    while (phase(one) !== 'podium') {
      if (phase(one) === 'question' && !playing(one)) ask(one, [0, bool(false), 1], [1, bool(true), 2], [2, bool(true), 3])
      if (phase(one) === 'ranking' && duels) {
        const [target, ...given] = turns.shift()!
        ;[0, 500, 900].forEach((points, i) => setScore(one, i, points))
        expect(challenge(one, 0, target)).toBeNull()
        next(one)
        until(one, 'question')
        ask(one, ...given)
        if (turns.length === 0) {
          one.game.admin({ do: 'skip' })
          continue
        }
      }
      next(one)
    }
    return one
  }) as [Table, Table]
  const { duels, questions, answers, share, hardest, easiest } = host(full).recap!
  const same = host(plain).recap!
  expect(duels).toBe(3)
  expect(same.duels).toBe(0)
  expect({ questions, answers, share }).toEqual({ questions: 10, answers: same.answers, share: same.share })
  expect([hardest?.found, easiest?.found]).toEqual([same.hardest?.found, same.easiest?.found])
  expect([0, 1, 2].map((i) => view(full, i).recap!.duels)).toEqual([
    { won: 1, lost: 1, nobody: 1 },
    { won: 0, lost: 1, nobody: 1 },
    { won: 1, lost: 0, nobody: 0 },
  ])
  expect(view(plain, 0).recap!.duels).toBeNull()
  for (const i of [0, 1, 2]) {
    const { right: found, missed, silent, average, streak, rounds } = view(full, i).recap!
    expect(view(plain, i).recap).toMatchObject({ right: found, missed, silent, average, streak })
    expect(rounds.reduce((sum, { points }) => sum + points, 0)).toBe(score(full, i))
  }
})

it('[DUEL-22] four choices only', () => {
  const own = table()
  toQuestion(own)
  pass(own, (own.state.current!.openAt - Date.now()) / 1000 + 1)
  for (const pick of [two('Danube'), typed('Danube')]) {
    give(own, 0, pick, 1)
    expect(view(own, 0).answer).toBeNull()
  }
  expect(view(own, 0).question!.two).toBeUndefined()
  give(own, 0, right, 1)
  expect(view(own, 0).answer).toMatchObject({ mode: 'four' })
})

it('[DUEL-26] other values in the rules file', () => {
  const own = table({
    rules: mergeRules({ kinds: { truefalse: { questions: 2 } }, duel: { points: 300, choice: 5 } }),
  })
  toDuel(own)
  pass(own, 4.5)
  expect(host(own).duel!.theme).toBeNull()
  pass(own, 1)
  expect(host(own).duel!.theme).not.toBeNull()
  ask(own, [0, right, 3])
  expect(gain(own, 0)).toBe(300)
})

/** Settings of an older game: the type says that they may be absent. */
it('[DUEL-02] a game saved before the duels', () => {
  let own = table()
  toRanking(own)
  delete own.state.duel
  delete (own.state.settings as Partial<Settings>).duels
  own = reopen(own)
  own.game.admin({ do: 'resume' })
  while (phase(own) !== 'podium') {
    expect(playing(own)).toBe(false)
    next(own)
  }
})
