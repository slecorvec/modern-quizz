import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import type { PlanStep } from '../shared/messages.ts'
import { teamRule } from '../shared/programme.ts'
import { mergeRules } from '../shared/rules.ts'
import { offeredKinds, type PictureQuestion } from '../shared/types.ts'
import { ask, lobby, pass, phase, score, setScore, started, until, view, type Table } from './engine.ts'
import { testLibrary, withQuestions } from './helpers.ts'
import { Library } from '../server/library.ts'
import { timeline } from './told.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

type Options = NonNullable<Parameters<typeof lobby>[0]>
const rules = mergeRules({ kinds: { truefalse: { questions: 1 } } })
const names = ['Ana', 'Bob', 'Cleo']
/** Rounds of one statement. */
const truths = ({ settings, ...others }: Options = {}): Options => ({
  nicks: names,
  rules,
  settings: { kinds: ['truefalse'], rounds: 3, ...settings },
  ...others,
})
const next = ({ game }: Table) => game.admin({ do: 'next' })
const host = ({ game }: Table) => game.hostView()
const pace = (own: Table, reveal: number, ranking: number) =>
  expect(own.game.admin({ do: 'breaks', reveal, ranking })).toBeNull()

/** At the programme. */
function opened(options: Options = {}): Table {
  const own = lobby({ ...truths(options), plan: true })
  own.game.admin({ do: 'start' })
  return own
}
/** How long the running phase lasts, to a quarter of a second, when nobody touches anything. */
function lasts(own: Table): number {
  const [from, at] = [phase(own), Date.now()]
  while (phase(own) === from) pass(own, 0.25)
  return Math.round((Date.now() - at) / 250) / 4
}
function reopen(own: Table): Table {
  own.game.dispose()
  const saved = JSON.parse(JSON.stringify(own.state)) as Table['state']
  const game = new Game(saved, testLibrary(), rules, own.events)
  game.restore()
  return { ...own, game, state: game.state }
}

// --- Programme

it('[PLAN-02] lasts as long as the break between two games, or not at all', () => {
  const breaks = (ranking: number) => ({ settings: { breaks: { reveal: 10, ranking } } })
  expect(lasts(opened(breaks(15)))).toBe(15)
  const long = opened(breaks(300))
  expect(phase(long)).toBe('plan')
  expect(lasts(long)).toBe(120)
  expect(phase(long)).toBe('intro')
  expect(phase(opened({ rules: mergeRules({ phases: { plan: 0 } }, rules) }))).toBe('intro')
})

const commons = 'https://upload.wikimedia.org/x'
const curie: PictureQuestion = {
  ...{ type: 'picture', key: 's/curie', theme: 'people', difficulty: 1, text: 'Qui est-ce ?' },
  ...{ answer: 'Marie Curie', url: `${commons}/curie.jpg`, credit: 'Ada, CC0' },
}
/** The questions of the tests, and the picture of a star. */
function starry() {
  const known = testLibrary()
  const pack = { name: 's', title: 'S', author: 'A', licence: 'CC0', media: '/media', questions: { fr: [curie] } }
  return new Library(known.themes, [...known.packs, pack])
}
const named = (steps: PlanStep[] | null) => steps!.map(({ round, kind, game }) => `${round} ${kind ?? game}`)

it('[PLAN-03] says every step in order, neither the pot nor the star', () => {
  const own = opened({
    library: starry(),
    rules: mergeRules({ kinds: { truefalse: { questions: 1 }, risk: { questions: 1 } } }),
    settings: {
      ...{ kinds: ['truefalse', 'risk', 'estimate'], packs: ['t', 's'], rounds: 5 },
      ...{ games: true, pot: true, star: true },
    },
  })
  expect(own.state.pot).toBeDefined()
  expect(own.state.star).toBeDefined()
  const steps = host(own).plan
  const said = named(steps)
  expect(view(own, 0).plan).toEqual(steps)
  for (const screen of [host(own), view(own, 0)]) {
    expect(JSON.stringify(screen.plan)).not.toMatch(/pot|star/)
    expect(JSON.stringify(screen)).not.toMatch(/Curie|"pot":(?!true|false)/)
    expect(screen.round).toBeNull()
  }
  const played: string[] = []
  for (let i = 0; i < 200 && phase(own) !== 'podium'; i++) {
    const { round, interlude, roundIndex } = own.state
    if (phase(own) === 'intro') {
      played.push(interlude?.kind === 'mini' ? `${interlude.round} ${interlude.game}` : `${roundIndex} ${round!.kind}`)
    }
    // All along: what is over has not left the list.
    if (phase(own) === 'ranking') {
      expect(named(host(own).plan)).toEqual(said)
      expect(view(own, 0).plan).toBeNull()
    }
    if (own.state.current) own.game.markTrack(own.state.current.id, true)
    next(own)
  }
  expect(played).toEqual(said)
  expect(said).toHaveLength(9)
})

it('[PLAN-04] follows the kinds that take the place of others', () => {
  const library = withQuestions(testLibrary(24, ['one']), (all) => {
    const [first] = all.filter(({ type }) => type === 'truefalse')
    return all.filter((entry) => entry.type !== 'truefalse' || entry === first)
  })
  const own = opened({ library, settings: { rounds: 6, kinds: ['risk', 'truefalse'], themes: ['one'] } })
  const played: string[] = []
  let rankings = 0
  while (phase(own) !== 'podium') {
    if (phase(own) === 'intro') played.push(own.state.round!.kind)
    if (phase(own) === 'question') ask(own, [0, () => ({ mode: 'pass' }), 1], [1, () => ({ mode: 'pass' }), 1], [2, () => ({ mode: 'pass' }), 1])
    if (phase(own) === 'ranking') {
      rankings++
      const { plan, nextKind } = host(own)
      const kinds = plan!.map(({ kind }) => kind)
      expect(kinds.slice(0, played.length)).toEqual(played)
      expect(kinds[played.length]).toBe(nextKind)
    }
    next(own)
  }
  // Something has been replaced.
  expect(played).not.toEqual(own.state.plan)
  expect(rankings).toBeGreaterThan(2)
})

it('[PLAN-05] a pause, a newcomer, a restart and a stop during the programme', () => {
  const own = opened()
  pass(own, 5)
  own.game.admin({ do: 'pause' })
  pass(own, 60)
  expect(phase(own)).toBe('plan')
  own.game.admin({ do: 'resume' })
  const joined = own.game.join('Dan') as { id: string }
  expect(own.state.players.at(-1)).toMatchObject({ id: joined.id, late: true, team: null, score: 0 })
  // 15 s in all, those of the pause aside.
  expect(lasts(own)).toBe(10)

  const again = reopen(opened())
  expect(host(again)).toMatchObject({ phase: 'plan', paused: {} })
  expect(host(again).plan).toHaveLength(3)
  again.game.admin({ do: 'resume' })
  expect(lasts(again)).toBe(15)
  expect(phase(again)).toBe('intro')

  const stopped = opened()
  stopped.game.admin({ do: 'stop' })
  expect(phase(stopped)).toBe('podium')
  expect(host(stopped).plan).toBeNull()
})

it('[PLAN-05] a game saved before the programme goes on', () => {
  const own = started(truths({ settings: { games: true, rounds: 4 } }))
  until(own, 'question')
  delete own.state.games
  delete own.state.rankings
  const old = reopen(own)
  old.game.admin({ do: 'resume' })
  until(old, 'ranking')
  expect(host(old).plan!.filter(({ kind }) => kind)).toHaveLength(4)
  while (phase(old) !== 'podium') next(old)
})

it('[PLAN-07] the rule of the teams, for each kind', () => {
  const by = Object.groupBy([...offeredKinds, 'mini' as const], teamRule)
  expect(by.vote?.toSorted()).toEqual(['ladder', 'pair', 'truefalse'])
  expect(by.words).toEqual(['letters'])
  expect(by.best?.toSorted()).toEqual(['chain', 'estimate', 'mini', 'timeline', 'year'])
  expect(by.lowered?.toSorted()).toEqual(
    ['film', 'flags', 'hints', 'list', 'music', 'picture', 'risk', 'videogame', 'witness'].toSorted(),
  )
})

// --- "I'm ready"

const ready = (own: Table, i: number, on = true, page = host(own).ready?.page ?? -1) =>
  own.game.setReady(own.ids[i]!, page, on)
const counted = (own: Table) => {
  const { count, total } = host(own).ready!
  return [count, total]
}

it('[READY-01] the game goes on once all are ready, on every page between two questions', () => {
  const own = opened({ settings: { games: true, duels: true, rounds: 4 } })
  pass(own, 0.25)
  const seen = new Set<string>()
  let ended = 0
  while (phase(own) !== 'podium') {
    const at = phase(own)
    if (!['plan', 'reveal', 'ranking'].includes(at)) {
      expect(host(own).ready).toBeNull()
      next(own)
      continue
    }
    const { kind } = own.state.round ?? {}
    seen.add(kind === 'mini' || kind === 'duel' ? `${at} ${kind}` : at)
    if (at === 'ranking' && own.state.duel) {
      expect(own.game.challenge(own.ids[2]!, own.ids[0]!)).toBeNull()
    }
    if (at === 'reveal') [300, 200, 100].forEach((points, i) => setScore(own, i, points))
    const { page } = host(own).ready!
    expect(counted(own)).toEqual([0, 3])
    ready(own, 0)
    ready(own, 2)
    pass(own, 1)
    expect([phase(own), host(own).ready!.page]).toEqual([at, page])
    expect(counted(own)).toEqual([2, 3])
    expect(host(own).people.map((one) => one.ready)).toEqual([true, false, true])
    expect([0, 1, 2].map((i) => view(own, i).isReady)).toEqual([true, false, true])
    ready(own, 1)
    ended++
    expect(host(own).ready?.page).not.toBe(page)
    expect(host(own).people.some((one) => one.ready)).toBe(false)
  }
  expect([...seen].toSorted()).toEqual(['plan', 'ranking', 'reveal', 'reveal duel', 'reveal mini'])
  const { told } = timeline(own)
  expect(told.match(/all ready \(3\): the game goes on/g)).toHaveLength(ended)
})

it('[READY-02] who is not there is not waited for; with nobody, the break lasts', () => {
  const own = opened()
  pass(own, 1)
  own.away.add(2)
  ready(own, 0)
  ready(own, 1)
  pass(own, 4)
  expect(phase(own)).toBe('plan')
  pass(own, 1.5)
  expect(phase(own)).toBe('intro')

  const empty = opened()
  ready(empty, 0)
  for (const i of [0, 1, 2]) empty.away.add(i)
  pass(empty, 14)
  expect(counted(empty)).toEqual([0, 0])
  expect(phase(empty)).toBe('plan')
  pass(empty, 1)
  expect(phase(empty)).toBe('intro')
})

it('[READY-03] taken back, late, or out of place', () => {
  const own = opened()
  pass(own, 0.25)
  ready(own, 0)
  ready(own, 0, false)
  ready(own, 1)
  ready(own, 2)
  pass(own, 1)
  expect(counted(own)).toEqual([2, 3])
  const old = host(own).ready!.page
  ready(own, 0)
  expect(phase(own)).toBe('intro')
  for (const at of ['intro', 'question']) {
    until(own, at)
    for (const i of [0, 1, 2]) ready(own, i, true, own.game['page'])
    pass(own, 0.5)
    expect(phase(own)).toBe(at)
  }
  until(own, 'reveal')
  ready(own, 0, true, old)
  expect(counted(own)).toEqual([0, 3])

  ready(own, 0)
  ready(own, 1)
  own.game.admin({ do: 'pause' })
  ready(own, 2)
  ready(own, 0, false)
  expect(counted(own)).toEqual([2, 3])
  // The only one missing leaves: the game stays paused.
  own.away.add(2)
  pass(own, 8)
  expect(phase(own)).toBe('reveal')
  own.game.admin({ do: 'resume' })
  pass(own, 1)
  expect(phase(own)).not.toBe('reveal')
})

it('[READY-04] what was still to choose is settled as by Next', () => {
  const own = lobby(
    truths({
      library: starry(),
      settings: { packs: ['t', 's'], rounds: 4, star: true, duels: true, mixed: false },
    }),
  )
  own.game.admin({ do: 'start' })
  until(own, 'reveal')
  ;[300, 200, 100].forEach((points, i) => setScore(own, i, points))
  next(own)
  expect(host(own)).toMatchObject({ phase: 'ranking', themeChoice: { chosen: null } })
  expect(view(own, 2).rivals).toHaveLength(2)
  expect(own.game.nameStar(own.ids[1]!, 'Marie Curie')).toBeNull()
  for (const i of [0, 1, 2]) ready(own, i)
  expect(phase(own)).toBe('star')
  expect(score(own, 1)).toBeGreaterThan(200)
  const { options } = own.state.themeChoice!
  until(own, 'intro')
  expect(own.state.interlude).toBeFalsy()
  expect(options).toContain(own.state.round!.theme)
})

it('[READY-07] in a crowd, a tap is told to its phone and to the main screen only', () => {
  const crowd = (n: number) => {
    const own = opened({ nicks: Array.from({ length: n }, (_, i) => `P${i}`) })
    own.events.changed.mockClear()
    own.events.progressed.mockClear()
    ready(own, 3)
    return [own.events.changed.mock.calls.length, own.events.progressed.mock.calls.flat()]
  }
  expect(crowd(50)).toEqual([1, []])
  expect(crowd(51)).toEqual([0, [[expect.any(String)]]])
})

// --- Pace

it('[PACE-01] the running break and the next ones follow', () => {
  const early = opened({ settings: { breaks: { reveal: 60, ranking: 120 } } })
  pass(early, 20)
  pace(early, 60, 60)
  expect(phase(early)).toBe('plan')
  expect(lasts(early)).toBe(40)
  expect(timeline(early).told).toMatch(/breaks.*60/)

  const own = started(truths({ settings: { breaks: { reveal: 60, ranking: 120 } } }))
  until(own, 'reveal')
  pass(own, 20)
  pace(own, 90, 120)
  expect(lasts(own)).toBe(70)
  until(own, 'reveal')
  pass(own, 20)
  pace(own, 10, 120)
  pass(own, 0.25)
  expect(phase(own)).toBe('ranking')

  const starred = started(
    truths({
      library: starry(),
      settings: { packs: ['t', 's'], star: true, breaks: { reveal: 60, ranking: 120 } },
    }),
  )
  until(starred, 'ranking')
  pass(starred, 30)
  pace(starred, 15, 60)
  expect(lasts(starred)).toBe(40)
  until(starred, 'reveal')
  expect(lasts(starred)).toBe(15)
  expect(lasts(starred)).toBe(70)
})

it('[PACE-02] during a pause, a question, and after a restart', () => {
  const own = started(truths({ settings: { breaks: { reveal: 60, ranking: 120 } } }))
  until(own, 'question')
  const { endsAt } = own.state
  pace(own, 40, 50)
  expect(own.state.endsAt).toBe(endsAt)
  until(own, 'reveal')
  pass(own, 10)
  own.game.admin({ do: 'pause' })
  pass(own, 100)
  pace(own, 30, 45)
  pass(own, 100)
  expect(phase(own)).toBe('reveal')
  own.game.admin({ do: 'resume' })
  expect(lasts(own)).toBe(20)
  expect(lasts(own)).toBe(45)
  until(own, 'reveal')
  // Shorter than what is spent already: not before the end of the pause.
  pass(own, 20)
  own.game.admin({ do: 'pause' })
  pace(own, 5, 45)
  pass(own, 10)
  expect(phase(own)).toBe('reveal')
  own.game.admin({ do: 'resume' })
  pass(own, 0.25)
  expect(phase(own)).toBe('ranking')

  const again = reopen(own)
  expect(host(again).settings.breaks).toEqual({ reveal: 5, ranking: 45 })
  again.game.admin({ do: 'resume' })
  expect(lasts(again)).toBe(45)
})
