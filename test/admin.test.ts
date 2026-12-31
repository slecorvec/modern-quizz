import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import type { Library } from '../server/library.ts'
import { Store } from '../server/store.ts'
import { defaultRules as rules } from '../shared/rules.ts'
import {
  ask,
  everyone,
  four,
  give,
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
import { testLibrary, withQuestions } from './helpers.ts'

const duo = ['Ana', 'Bob']
const trio = [...duo, 'Cleo']
const library = testLibrary()
const good = four('Danube')
const bad = four('Rhin')

const admin = (table: Table, action: 'pause' | 'resume' | 'next' | 'skip' | 'flag') =>
  table.game.admin({ do: action })
const lastAnswer = (table: Table, i: number) => table.state.history.at(-1)!.outcomes[table.ids[i]!]
const ranking = (table: Table) =>
  table.game.hostView().standings.map(({ name, score }) => [name, score])

/** The same game in a new server, from a saved state. */
function reopen(table: Table, saved: GameState = table.state, from: Library = library): Table {
  table.game.dispose()
  const state = JSON.parse(JSON.stringify(saved)) as GameState
  return { ...table, state, game: new Game(state, from, rules, table.events) }
}

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

describe('admin', () => {
  it('[ADMIN-02] a pause is not counted, and the answers already given are kept', () => {
    const table = started({ nicks: trio })
    until(table, 'question')
    pass(table, 5)
    give(table, 0, good, 5)
    pass(table, 5)
    admin(table, 'pause')
    pass(table, 60)
    expect(phase(table)).toBe('question')
    admin(table, 'resume')
    expect(table.state.paused!.resumeAt).toBe(Date.now() + 3000)
    pass(table, 3)
    expect(table.state.paused).toBeNull()
    give(table, 0, bad, 10)
    pass(table, 2)
    give(table, 1, good, 12)
    pass(table, 12.75)
    expect(phase(table)).toBe('question')
    until(table, 'reveal')
    expect(lastAnswer(table, 0)).toMatchObject({ verdict: 'right', seconds: 5 })
    expect(lastAnswer(table, 1)!.seconds).toBe(12)
    expect(score(table, 1)).toBe(128)
  })

  it('survives a pause during the countdown', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    pass(table, 5)
    const left = table.state.endsAt! - Date.now()
    admin(table, 'pause')
    pass(table, 10)
    admin(table, 'resume')
    pass(table, 1)
    admin(table, 'pause')
    pass(table, 10)
    admin(table, 'resume')
    pass(table, 3)
    expect(table.state.paused).toBeNull()
    expect(table.state.endsAt! - Date.now()).toBe(left)
  })

  it('keeps an answer that was on its way when the pause came', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    pass(table, 5)
    admin(table, 'pause')
    pass(table, 1)
    give(table, 0, good, 4.8)
    expect(table.state.current!.answers[table.ids[0]!]!.seconds).toBe(4.8)
  })

  it('[ADMIN-03] a pause keeps the reveal on screen', () => {
    const table = started({ nicks: duo })
    ask(table, [0, good, 1], [1, nothing, 1])
    pass(table, 4)
    admin(table, 'pause')
    pass(table, 30)
    expect(phase(table)).toBe('reveal')
    expect(table.game.hostView().solution).toMatchObject({ answer: 'Danube' })
    admin(table, 'resume')
    pass(table, 5.75)
    expect(phase(table)).toBe('reveal')
    pass(table, 0.25)
    expect(phase(table)).toBe('loading')
    expect(table.state.round!.index).toBe(1)
  })

  it('skips a running question without points', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    const { key } = table.state.current!
    give(table, 0, good, 0)
    admin(table, 'skip')
    expect(table.state.current!.key).not.toBe(key)
    expect(score(table, 0)).toBe(0)
  })

  it('[ADMIN-13] skipping a revealed question takes its points back', () => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1] },
    })
    ask(table, [0, good, 3], [2, good, 9])
    ;[40, 40, 100, 10].forEach((points, i) => setScore(table, i, points))
    const before = ranking(table)
    ask(table, [0, good, 1], [1, bad, 1], [2, bad, 1], [3, bad, 1])
    expect(everyone(table, score)).toEqual([153, 153, 75, 0])
    const { key } = table.state.history.at(-1)!
    admin(table, 'skip')
    expect(everyone(table, score)).toEqual([40, 40, 100, 10])
    expect(ranking(table)).toEqual(before)
    expect(table.state.round!.index).toBe(2)
    until(table, 'question')
    expect(table.state.current!.key).not.toBe(key)
  })

  it('[CLAIM-02] flags the last revealed question, a reason is not needed', () => {
    const table = started({ nicks: duo })
    admin(table, 'flag')
    until(table, 'question')
    admin(table, 'flag')
    expect(table.events.flagged).not.toHaveBeenCalled()
    expect(table.game.hostView().flag).toBeNull()
    for (let i = 0; i < 3; i++) ask(table, [0, good, 1], [1, nothing, 1])
    admin(table, 'flag')
    expect(phase(table)).toBe('reveal')
    const { history } = table.state
    expect(history).toHaveLength(3)
    expect(table.events.flagged.mock.calls).toEqual([[history[2]!.key, undefined, undefined]])
    expect(history.map(({ flagged }) => flagged)).toEqual([false, false, true])
    expect(table.game.hostView().flag!.done).toBe(true)
  })

  it('[CLAIM-16] one flag per person and question, each with its own reason', () => {
    let table = started({ nicks: duo })
    /** What the server had written, in a new one. */
    let saved: GameState
    table.events.save.mockImplementation(() => (saved = structuredClone(table.state)))
    const [ana, bob] = table.ids as [string, string]
    const file = new Store(':memory:')
    table.events.flagged.mockImplementation((key, reason, row) => file.flag(key, reason, row))
    const reasons = () => file.review().flags.map(({ reason }) => reason)
    until(table, 'question')
    table.game.flag(ana)
    expect(reasons()).toEqual([])

    ask(table, [0, good, 1], [1, nothing, 1])
    const { key } = table.state.history[0]!
    const flagged = () => [0, 1].map((i) => view(table, i).result!.flagged)
    expect(flagged()).toEqual([false, false])
    table.game.flag(ana)
    expect(flagged()).toEqual([true, false])
    expect(table.game.hostView().flag!.done).toBe(false)
    admin(table, 'flag')
    table.game.flag(bob)
    expect(reasons()).toEqual([null, null, null])
    table.game.flag(ana, 'wrong')
    table.game.flag(ana, 'hard')
    table.game.flag(ana)
    expect(reasons()).toEqual(['hard', null, null])

    table = reopen(table, saved!)
    expect(flagged()).toEqual([true, true])
    table.game.flag(bob, 'wording')
    expect(reasons()).toEqual(['hard', null, 'wording'])

    admin(table, 'skip')
    until(table, 'question')
    table.game.flag(bob, 'other')
    expect(file.review().flags.map(({ question }) => question)).toEqual([key, key, key])
    expect(reasons()).toEqual(['hard', null, 'wording'])
  })

  it('flags the previous question during the next one, once', () => {
    const table = started({ nicks: duo })
    ask(table, [0, good, 1], [1, nothing, 1])
    const { key } = table.state.history[0]!
    until(table, 'question')
    admin(table, 'flag')
    admin(table, 'flag')
    expect(table.events.flagged.mock.calls).toEqual([[key, undefined, undefined]])
  })

  it('adjusts, renames and removes a player', () => {
    const table = lobby({ nicks: duo })
    const [ana, bob] = table.ids as [string, string]
    table.game.admin({ do: 'adjust', id: ana, by: 40 })
    table.game.admin({ do: 'adjust', id: bob, by: -40 })
    expect(everyone(table, score)).toEqual([40, 0])
    expect(table.game.admin({ do: 'rename', id: bob, name: 'ANA' })).toBe('nick-taken')
    expect(table.game.admin({ do: 'rename', id: bob, name: 'Bobby' })).toBeNull()
    table.game.admin({ do: 'remove', player: ana })
    expect(table.game.playerView(ana)).toBeNull()
    expect(table.state.players.map(({ nick }) => nick)).toEqual(['Bobby'])
  })
})

describe('"I was right"', () => {
  it('[CLAIM-04] only a refused typed answer can be claimed', () => {
    const table = started({ nicks: ['A', 'B', 'C', 'D', 'E', 'F'] })
    ask(
      table,
      [0, good, 1],
      [1, typed('Danube'), 1],
      [2, typed('Danub'), 1],
      [3, bad, 1],
      [4, typed('Volga'), 1],
      [5, nothing, 1],
    )
    const results = everyone(table, view).map(({ result }) => [result!.verdict, result!.claim])
    expect(results).toEqual([
      ['right', null],
      ['right', null],
      ['close', null],
      ['wrong', null],
      ['wrong', 'possible'],
      ['none', null],
    ])
    for (const id of table.ids) table.game.claim(id)
    expect(table.events.claimed.mock.calls).toEqual([[expect.any(String), 'Volga']])
  })

  it('[CLAIM-12] leaves one trace per player, and changes no score', () => {
    const table = started({ nicks: ['A', 'B', 'C', 'D'] })
    until(table, 'question')
    table.ids.forEach((_, i) => setScore(table, i, 100))
    const { key } = table.state.current!
    ask(
      table,
      [0, typed('Istros'), 1],
      [1, typed('istros'), 1],
      [2, typed('Volga'), 1],
      [3, typed('Danube'), 1],
    )
    const before = everyone(table, score)
    table.game.claim(table.ids[0]!)
    for (const id of table.ids) table.game.claim(id)
    const traces = [
      [key, 'Istros'],
      [key, 'istros'],
      [key, 'Volga'],
    ]
    expect(table.events.claimed.mock.calls).toEqual(traces)
    expect(everyone(table, view).map(({ result }) => result!.claim)).toEqual([
      'sent',
      'sent',
      'sent',
      null,
    ])
    expect(everyone(table, score)).toEqual(before)
    expect(table.events.asked).toHaveBeenLastCalledWith(key, 4, 1)

    admin(table, 'skip')
    expect(table.events.claimed.mock.calls).toEqual(traces)
    // The next question starts afresh.
    ask(table, [0, typed('Volga'), 1], [1, nothing, 1], [2, nothing, 1], [3, nothing, 1])
    expect(view(table, 0).result!.claim).toBe('possible')
  })
})

describe('phones that come and go', () => {
  it('a sleeping phone is not awaited, and joins with the time left', () => {
    const table = lobby({ nicks: duo })
    table.away.add(0)
    table.game.admin({ do: 'start' })
    table.game.markReady(table.ids[1]!, table.state.current!.id)
    pass(table, 8)
    expect(phase(table)).toBe('reading')
    until(table, 'question')
    pass(table, 10)
    expect(phase(table)).toBe('question')
    table.away.delete(0)
    pass(table, 3)
    expect(view(table, 0)).toMatchObject({ playing: true, answer: null })
    give(table, 0, good, 3)
    give(table, 1, nothing, 13)
    expect(phase(table)).toBe('reveal')
    expect(lastAnswer(table, 0)!.seconds).toBe(10)
  })

  const disconnect = (table: Table) =>
    table.ids.forEach((id, i) => {
      table.game.seen(id)
      table.game.gone(id)
      table.away.add(i)
    })

  it('[BACK-05] the game goes on when nobody is connected for 29 s', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    const { key } = table.state.current!
    disconnect(table)
    pass(table, 29)
    expect(table.state.paused).toBeNull()
    expect(table.state.history[0]!.key).toBe(key)
    // As a phone that opens a new connection.
    for (const id of table.ids) table.game.seen(id, true)
    table.away.clear()
    pass(table, 5)
    expect(table.state.paused).toBeNull()
  })

  it('[BACK-05] the game is paused when nobody is connected for 31 s', () => {
    const table = started({ nicks: duo })
    until(table, 'question')
    disconnect(table)
    pass(table, 31)
    expect(table.state.paused).toMatchObject({ auto: true })
  })

  it('[BACK-05] a break goes on while every page is hidden, and the game waits after it', () => {
    const table = started({ nicks: duo, settings: { breaks: { reveal: 60, ranking: 120 } } })
    until(table, 'reveal')
    for (const id of table.ids) table.game.seen(id, false)
    table.away.add(0).add(1)
    for (let i = 0; i < 59; i++) {
      pass(table, 1)
      for (const id of table.ids) table.game.seen(id, false)
      expect([phase(table), table.state.paused]).toEqual(['reveal', null])
    }
    pass(table, 2)
    expect(phase(table)).not.toBe('reveal')
    expect(table.state.paused).toMatchObject({ auto: true })
  })
})

describe('server restart', () => {
  const restart = (table: Table, from?: Library) => {
    const next = reopen(table, table.state, from)
    next.game.restore()
    return next
  }

  it('keeps the scores, cancels the running question and waits for the admin', () => {
    let table = started({ nicks: duo })
    ask(table, [0, good, 0], [1, good, 0])
    until(table, 'question')
    const { key } = table.state.current!
    table = restart(table)
    expect(score(table, 0)).toBe(150)
    expect(table.state.paused).not.toBeNull()
    expect(table.state.current!.key).not.toBe(key)
    pass(table, 60)
    expect(table.state.paused).not.toBeNull()
    admin(table, 'resume')
    until(table, 'question')
    expect(table.state.round!.index).toBe(2)
  })

  it('keeps the players of the lobby', () => {
    const table = restart(lobby({ nicks: duo }))
    expect(phase(table)).toBe('lobby')
    expect(table.state.players).toHaveLength(2)
  })

  it.each(['intro', 'question', 'reveal'])('survives a question removed in phase %s', (name) => {
    let table = started({ settings: { rounds: 1 } })
    until(table, name)
    const gone = new Set([table.state.history.at(-1)?.key, table.state.current?.key])
    table = restart(
      table,
      withQuestions(library, (all) => all.filter(({ key }) => !gone.has(key))),
    )
    table.game.views().host()
    admin(table, 'resume')
    for (let i = 0; i < 4000 && phase(table) !== 'podium'; i++) {
      table.game.views().host()
      if (table.state.current) expect(gone.has(table.state.current.key)).toBe(false)
      pass(table, 0.5)
    }
    expect(phase(table)).toBe('podium')
  })

  it.each(['intro', 'reveal', 'ranking', 'podium'])('comes back in phase %s', (name) => {
    let table = started({ nicks: duo })
    until(table, name)
    table = restart(table)
    expect(phase(table)).toBe(name)
    if (name === 'podium') return
    admin(table, 'resume')
    until(table, 'podium')
  })
})
