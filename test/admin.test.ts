import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import type { Library } from '../server/library.ts'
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
const settle = (table: Table, claim: number, accept: boolean) =>
  table.game.admin({ do: 'claim', id: table.game.hostView().claims[claim]!.id, accept })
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
    expect(table.events.flagged.mock.calls).toEqual([[history[2]!.key, undefined, false]])
    expect(history.map(({ flagged }) => flagged)).toEqual([false, false, true])
    expect(table.game.hostView().flag!.done).toBe(true)
  })

  it('flags the previous question during the next one, once', () => {
    const table = started({ nicks: duo })
    ask(table, [0, good, 1], [1, nothing, 1])
    const { key } = table.state.history[0]!
    until(table, 'question')
    admin(table, 'flag')
    admin(table, 'flag')
    expect(table.events.flagged.mock.calls).toEqual([[key, undefined, false]])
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
    expect(table.game.hostView().claims.map(({ nick }) => nick)).toEqual(['E'])
  })

  it.each([
    [100, 75, 325],
    [10, 0, 235],
  ])('[CLAIM-05] %d points, %d once refused, %d once accepted', (before, refused, accepted) => {
    const table = started({ nicks: duo })
    until(table, 'question')
    setScore(table, 0, before)
    ask(table, [0, typed('Istros'), 2], [1, nothing, 2])
    expect(score(table, 0)).toBe(refused)
    table.game.claim(table.ids[0]!)
    settle(table, 0, true)
    expect(score(table, 0)).toBe(accepted)
    expect(view(table, 0).result).toMatchObject({ claim: 'accepted', verdict: 'right' })
  })

  it('[CLAIM-06] accepting an answer corrects everybody who typed it', () => {
    const strict = withQuestions(library, (all) =>
      all.map((question) => (question.type === 'choice' ? { ...question, accept: [] } : question)),
    )
    const table = started({ nicks: ['A', 'B', 'C', 'D'], library: strict })
    ask(
      table,
      [0, typed('Duna'), 2],
      [1, typed('duna'), 13.5],
      [2, typed('DUNA'), 25],
      [3, typed('Volga'), 2],
    )
    expect(everyone(table, score)).toEqual([0, 0, 0, 0])
    table.game.claim(table.ids[1]!)
    settle(table, 0, true)
    expect(everyone(table, score)).toEqual([225, 188, 150, 0])
    expect(table.events.accepted).toHaveBeenCalledOnce()
  })

  it('is asked once, and changes nothing when refused', () => {
    const table = started({ nicks: duo })
    ask(table, [0, typed('Volga'), 1], [1, nothing, 1])
    table.game.claim(table.ids[0]!)
    table.game.claim(table.ids[0]!)
    expect(table.game.hostView().claims).toHaveLength(1)
    settle(table, 0, false)
    expect(table.game.hostView().claims).toEqual([])
    expect(score(table, 0)).toBe(0)
    expect(table.events.accepted).not.toHaveBeenCalled()
  })

  it('[CLAIM-07] the gain of the team is computed again', () => {
    const table = started({ nicks: duo, teams: { Reds: [0, 1] } })
    ask(table, [0, typed('Istros'), 25], [1, good, 25])
    expect(everyone(table, score)).toEqual([75, 75])
    table.game.claim(table.ids[0]!)
    settle(table, 0, true)
    expect(everyone(table, score)).toEqual([150, 150])
  })

  it('[CLAIM-10] a late correction forgives none of the points lost since', () => {
    const table = started({ nicks: duo, teams: { Reds: [0, 1] } })
    ask(table, [0, typed('Istros'), 25], [1, good, 25])
    table.game.claim(table.ids[0]!)
    ask(table, [0, bad, 5], [1, nothing, 5])
    expect(score(table, 0)).toBe(50)
    settle(table, 0, true)
    expect(score(table, 0)).toBe(125)
  })

  it('[CLAIM-08] a request of the last question can wait for the podium', () => {
    const table = started({ nicks: trio, settings: { rounds: 1 } })
    while (table.state.round!.index < 7) admin(table, 'next')
    ask(table, [0, typed('Istros'), 2], [1, typed('Volga'), 2], [2, good, 13.5])
    for (const i of [0, 1]) table.game.claim(table.ids[i]!)
    pass(table, 10)
    expect(phase(table)).toBe('podium')
    expect(ranking(table)[0]).toEqual(['Cleo', 125])
    settle(table, 0, true)
    expect(ranking(table)).toEqual([['Ana', 225], ['Cleo', 125], ['Bob', 0]])
    for (const { podium } of everyone(table, view)) {
      expect(podium!.map(({ name }) => name)).toEqual(['Ana', 'Cleo', 'Bob'])
    }
    expect(table.game.hostView().claims.map(({ nick }) => nick)).toEqual(['Bob'])
    pass(table, 60)
    table.game.admin({ do: 'close' })
    expect(phase(table)).toBe('closed')
    expect(score(table, 1)).toBe(0)
  })
})

describe('phones that come and go', () => {
  it('[BACK-04] a sleeping phone is not awaited, and joins with the time left', () => {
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
    give(table, 0, good, 13)
    give(table, 1, nothing, 13)
    expect(phase(table)).toBe('reveal')
    expect(lastAnswer(table, 0)!.seconds).toBe(13)
    expect(score(table, 0)).toBe(126)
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

describe('a game saved by the version without teams', () => {
  /** The same state, in the shape that version gave it. */
  function old(state: GameState): GameState {
    const saved = JSON.parse(JSON.stringify(state))
    delete saved.teams
    delete saved.settings.teams
    for (const player of saved.players) delete player.team
    for (const asked of saved.history) {
      for (const [id, outcome] of Object.entries<Record<string, unknown>>(asked.outcomes)) {
        const { points, delta } = asked.gains[id]
        delete outcome['side']
        Object.assign(outcome, { points, delta })
      }
      delete asked.gains
    }
    return saved
  }
  /** Ana 150, Bob 0 after losing the 10 points he had. */
  function played() {
    const table = started({ nicks: duo })
    until(table, 'question')
    setScore(table, 1, 10)
    ask(table, [0, good, 2], [1, typed('Istros'), 2])
    return table
  }

  it('opens in the lobby and can start', () => {
    const before = lobby({ nicks: duo })
    const table = reopen(before, old(before.state))
    table.game.restore()
    expect(table.game.hostView()).toMatchObject({ players: 2, teams: null })
    table.game.admin({ do: 'start' })
    ask(table, [0, good, 1], [1, bad, 1])
    expect(everyone(table, score)).toEqual([150, 0])
    until(table, 'podium')
  })

  it.each(['question', 'reveal', 'ranking', 'podium'])('goes on from phase %s', (name) => {
    const before = played()
    until(before, name)
    const table = reopen(before, old(before.state))
    table.game.restore()
    expect(ranking(table)).toEqual([['Ana', 150], ['Bob', 0]])
    admin(table, 'resume')
    until(table, 'podium')
    expect(ranking(table)).toEqual([['Ana', 150], ['Bob', 0]])
  })

  it('still corrects its last answers, or takes them back', () => {
    const accepted = reopen(played(), old(played().state))
    accepted.game.claim(accepted.state.players[1]!.id)
    settle(accepted, 0, true)
    expect(ranking(accepted)).toEqual([['Bob', 235], ['Ana', 150]])

    const skipped = reopen(played(), old(played().state))
    admin(skipped, 'skip')
    expect(ranking(skipped)).toEqual([['Bob', 10], ['Ana', 0]])
  })
})
