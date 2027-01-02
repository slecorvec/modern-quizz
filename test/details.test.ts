import { Ajv } from 'ajv'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { clientMessage } from '../server/protocol.ts'
import { Store } from '../server/store.ts'
import { defaultRules } from '../shared/rules.ts'
import { judge } from '../shared/scoring.ts'
import {
  ask,
  four,
  give,
  lobby,
  nothing,
  pass,
  phase,
  setScore,
  started,
  teamId,
  typed,
  until,
  view,
  type Table,
} from './engine.ts'
import { settings, testLibrary } from './helpers.ts'

/** Details found by breaking the code on purpose: each test is the one that notices. */

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())
const good = four('Danube')
const bad = four('Rhin')
const duo = ['Ana', 'Bob']
const next = (t: Table) => t.game.admin({ do: 'next' })
const toRanking = (t: Table) => {
  for (let i = 0; i < 200 && phase(t) !== 'ranking'; i++) next(t)
  expect(phase(t)).toBe('ranking')
}
const host = (t: Table) => t.game.hostView()

const lastSaved = (t: Table) => {
  const saved: string[] = []
  t.events.save.mockImplementation(() => void saved.push(t.state.phase))
  return saved
}
const valid = (schema: object, value: unknown) => new Ajv().compile(schema)(value)

// --- Lobby

it('[BACK-03] a recovery code is read with a space in it', () => {
  const t = lobby()
  const r = t.state.players[0]!.recovery
  expect(t.game.byRecovery(`${r.slice(0, 3)} ${r.slice(3)}`)?.id).toBe(t.ids[0])
})

it('[ADMIN-07] a player can get their own name back with an accent', () => {
  const t = lobby({ nicks: ['lea'] })
  expect(t.game.admin({ do: 'rename', id: t.ids[0]!, name: 'Léa' })).toBeNull()
  expect(view(t, 0).me.nick).toBe('Léa')
})

it('[LOBBY-03] invisible characters are not a nickname', () => {
  expect(lobby().game.join('\u200b')).toBe('nick-invalid')
})

it('[TEAM-18] a new team never looks like another one', () => {
  const t = lobby({ nicks: ['a', 'b', 'c'], teams: { A: [0], B: [1] } })
  t.game.moveTo(t.ids[0]!, null)
  t.game.createTeam(t.ids[2]!, 'C')
  expect(new Set(t.state.teams.map(({ badge }) => badge)).size).toBe(2)
})

it('[TEAM-18] a tap on a team that is gone does nothing', () => {
  const t = lobby({ nicks: duo, teams: { A: [0] } })
  t.game.moveTo(t.ids[1]!, 'gone')
  expect(view(t, 1).me.team).toBeNull()
})

it('[TEAM-18] a team without members is gone', () => {
  const t = lobby({ nicks: duo, teams: { A: [0] } })
  t.game.moveTo(t.ids[0]!, null)
  expect(host(t).teams).toEqual([])
})

it('[TEAM-18] so is the team of a removed player', () => {
  const t = lobby({ nicks: duo, teams: { A: [0] } })
  t.game.admin({ do: 'remove', player: t.ids[0]! })
  expect(host(t).teams).toEqual([])
})

it('[TEAM-17] a team cannot be given a taken name', () => {
  const t = lobby({ nicks: duo, teams: { A: [0], B: [1] } })
  expect(t.game.admin({ do: 'rename', id: teamId(t, 'B'), name: 'a' })).toBe('team-taken')
})

it('[SETUP-06] a pack switched off is never used', () => {
  const { themes, packs } = testLibrary()
  const library = new Library(themes, [...packs, { ...packs[0]!, name: 'off' }])
  expect(library.available(settings({ packs: ['off'] }), 'risk', new Set())).toHaveLength(36)
})

// --- Course

it('[FLOW-10] a team is here as long as one of its phones is', () => {
  const t = started({ nicks: ['a', 'b', 'c'], teams: { A: [0, 1] }, settings: { rounds: 2 } })
  t.away.add(1)
  pass(t, 6)
  expect(host(t).standings.find(({ team }) => team)!.here).toBe(true)
})

it('[BACK-11] a hidden page is not waited for', () => {
  const t = started({ nicks: duo })
  until(t, 'question')
  t.game.seen(t.ids[1]!, false)
  give(t, 0, good, 0)
  pass(t, 9)
  expect(phase(t)).toBe('reveal')
})

it('[ADMIN-03] no theme is settled during a pause', () => {
  const t = started({ nicks: duo })
  toRanking(t)
  t.game.admin({ do: 'pause' })
  pass(t, 20)
  expect(t.state.themeChoice!.chosen).toBeNull()
})

it('[ADMIN-03] a pause leaves the time to choose the theme', () => {
  const t = started({ nicks: duo })
  toRanking(t)
  pass(t, 5)
  t.game.admin({ do: 'pause' })
  pass(t, 20)
  t.game.admin({ do: 'resume' })
  // The ranking lasts 15 s there.
  pass(t, 9.5)
  expect(phase(t)).toBe('ranking')
  expect(t.state.themeChoice!.chosen).toBeNull()
  const { chooser, options } = t.state.themeChoice!
  t.game.chooseTheme(chooser!, options[1]!)
  expect(t.state.themeChoice!.chosen).toBe(options[1])
  pass(t, 1)
  expect(t.state.round!.theme).toBe(options[1])
})

it('[FLOW-12] *Next* settles one of the themes offered', () => {
  for (let i = 0; i < 30; i++) {
    const t = started({
      nicks: duo,
      library: testLibrary(12, ['a', 'b', 'c', 'd', 'e', 'f', 'g']),
      settings: { themes: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] },
    })
    toRanking(t)
    const { options } = t.state.themeChoice!
    next(t)
    expect(options).toContain(t.state.round!.theme)
    t.game.dispose()
  }
})

it('[FLOW-13] a single theme is settled at once', () => {
  const t = started({ nicks: duo, settings: { themes: ['one', 'two'] } })
  toRanking(t)
  expect(t.state.themeChoice!.chosen).toBe(t.state.themeChoice!.options[0])
})

it('[FLOW-13] nobody connected, nobody waited for', () => {
  const t = started({ nicks: duo })
  t.away.add(0).add(1)
  pass(t, 6)
  toRanking(t)
  expect(t.state.themeChoice!.chosen).not.toBeNull()
})

it('[ADMIN-16] *Next* lifts the pause', () => {
  const t = started({ nicks: duo })
  until(t, 'reveal')
  t.game.admin({ do: 'pause' })
  next(t)
  expect(host(t).paused).toBeNull()
})

it('[ADMIN-16] *Skip* at the reveal lifts the pause', () => {
  const t = started({ nicks: duo })
  until(t, 'reveal')
  t.game.admin({ do: 'pause' })
  t.game.admin({ do: 'skip' })
  expect(host(t).paused).toBeNull()
  until(t, 'question')
})

it('[ADMIN-16] *Stop* lifts the pause', () => {
  const t = started({ nicks: duo })
  t.game.admin({ do: 'pause' })
  t.game.admin({ do: 'stop' })
  expect(host(t)).toMatchObject({ phase: 'podium', paused: null })
})

it('[TIME-03] the question is not shown while phones get ready', () => {
  const t = started({ nicks: duo })
  until(t, 'loading')
  expect(view(t, 0).question).toBeNull()
})

it('[FLOW-02] a phone gets the first three of the podium', () => {
  const t = started({ nicks: ['a', 'b', 'c', 'd'] })
  t.game.admin({ do: 'stop' })
  expect(view(t, 0).podium).toHaveLength(3)
})

// --- Answers

it('[TIME-07] a late copy never answers the next question', () => {
  const t = started({ nicks: duo })
  until(t, 'question')
  const old = t.state.current!.id
  until(t, 'reveal')
  until(t, 'question')
  t.game.answer(t.ids[0]!, old, bad(t), 1)
  expect(view(t, 0).answer).toBeNull()
})

it('[NET-02] an answer that arrives during the countdown keeps its time', () => {
  const t = started({ nicks: duo })
  until(t, 'question')
  pass(t, 10)
  t.game.admin({ do: 'pause' })
  pass(t, 5)
  t.game.admin({ do: 'resume' })
  pass(t, 1)
  give(t, 0, good, 9.9)
  expect(t.state.current!.answers[t.ids[0]!]!.seconds).toBe(9.9)
})

it('[ADMIN-08] the question goes on without the removed player', () => {
  const t = started({ nicks: duo })
  until(t, 'question')
  give(t, 0, good, 1)
  t.game.admin({ do: 'remove', player: t.ids[0]! })
  t.game.answer(t.ids[1]!, t.state.current!.id, good(t), 1)
  expect(phase(t)).toBe('reveal')
})

it('[CLAIM-09] a close answer is a success', () => {
  const t = started({ nicks: duo })
  ask(t, [0, typed('Danub'), 1], [1, nothing, 1])
  expect(t.events.asked).toHaveBeenLastCalledWith(expect.any(String), 2, 1)
})

it('[SCORE-07] the time of a skipped question does not count', () => {
  const t = started({ nicks: duo })
  ask(t, [0, good, 20], [1, nothing, 20])
  t.game.admin({ do: 'skip' })
  ask(t, [0, good, 1], [1, good, 2])
  expect(view(t, 0).me.rank).toBe(1)
})

it('[SCORE-07] somebody without any right answer is behind', () => {
  const t = started({ nicks: duo })
  ask(t, [0, nothing, 5], [1, good, 5])
  setScore(t, 1, 0)
  expect(view(t, 1).me.rank).toBe(1)
})

it('[TYPED-01] variants are accepted in four hints', () => {
  const q = { ...testLibrary().get('fr', 't/one-h0')!, accept: ['Bonaparte'] } as never
  expect(judge(defaultRules, q, { mode: 'typed', text: 'bonaparte' })).toBe('right')
})

it('[TYPED-06] an answer of 80 characters is taken', () => {
  const text = 'a'.repeat(80)
  expect(
    valid(clientMessage, {
      type: 'answer',
      question: 1,
      seconds: 1,
      answer: { mode: 'typed', text },
    }),
  ).toBe(true)
})

// --- Saved

it('[BACK-12] after a player has joined', () => {
  const t = lobby()
  t.events.save.mockClear()
  t.game.join('Zoe')
  expect(t.events.save).toHaveBeenCalled()
})

it('[BACK-12] during a reveal', () => {
  const t = started()
  const saved = lastSaved(t)
  until(t, 'reveal')
  expect(saved.at(-1)).toBe('reveal')
})

it('[BACK-12] during a round ranking', () => {
  const t = started()
  const saved = lastSaved(t)
  toRanking(t)
  expect(saved.at(-1)).toBe('ranking')
})

it('[BACK-12] the last side can still choose a theme, and keeps the one it has chosen', () => {
  const t = started({ nicks: duo, settings: { kinds: ['truefalse'], mixed: false } })
  const restart = (own: Table): Table => {
    // What is on the disk, not in memory.
    const state = own.events.save.mock.contexts.length ? JSON.parse(saved.at(-1)!) : null
    own.game.dispose()
    const game = new Game(state, testLibrary(), defaultRules, own.events)
    game.restore()
    return { ...own, state, game }
  }
  const saved: string[] = []
  t.events.save.mockImplementation(() => void saved.push(JSON.stringify(current.state)))
  let current = t
  toRanking(current)
  const { options, chooser } = current.state.themeChoice!
  expect([options.length > 1, chooser]).toEqual([true, expect.any(String)])
  current = restart(current)
  current.game.admin({ do: 'resume' })
  expect(current.state.themeChoice).toMatchObject({ options, chooser, chosen: null })
  current.game.chooseTheme(chooser!, options[1]!)
  expect(current.state.themeChoice!.chosen).toBe(options[1])
  current = restart(current)
  expect(current.state.themeChoice).toMatchObject({ options, chooser, chosen: options[1] })
  current.game.admin({ do: 'resume' })
  until(current, 'intro')
  expect(current.state.round!.theme).toBe(options[1])
})

it('[BACK-12] the theme drawn when nobody chooses', () => {
  const t = started({ nicks: duo, settings: { kinds: ['truefalse'], mixed: false, breaks: { ranking: 60 } } })
  const saved: string[] = []
  t.events.save.mockImplementation(() => void saved.push(JSON.stringify(t.state)))
  toRanking(t)
  const { options } = t.state.themeChoice!
  until(t, 'intro')
  const { theme } = t.state.round!
  expect(options).toContain(theme)
  // The round has not been saved yet: the ranking comes back, with what was drawn.
  const state = JSON.parse(saved.at(-1)!)
  t.game.dispose()
  const game = new Game(state, testLibrary(), defaultRules, t.events)
  game.restore()
  expect(state).toMatchObject({ phase: 'ranking', themeChoice: { options, chosen: theme } })
  game.admin({ do: 'next' })
  expect(state.round.theme).toBe(theme)
})

it('[BACK-12] during the podium', () => {
  const t = started()
  const saved = lastSaved(t)
  t.game.admin({ do: 'stop' })
  expect(saved.at(-1)).toBe('podium')
})

it('[BACK-12] once closed', () => {
  const t = lobby()
  const saved = lastSaved(t)
  t.game.admin({ do: 'close' })
  expect(saved.at(-1)).toBe('closed')
})

it('[OPS-05] a game in use is not old', () => {
  const s = new Store(':memory:')
  const state = Game.create('ABCD', settings())
  s.save(state)
  vi.setSystemTime(Date.now() + 2 * 86_400_000)
  s.save(state)
  s.purge(1)
  expect(s.has('ABCD')).toBe(true)
})

it('[CLAIM-09] several games add up', () => {
  const s = new Store(':memory:')
  s.asked('q', 3, 1)
  s.asked('q', 2, 2)
  expect(s.review().stats).toMatchObject([{ answered: 5, right: 3 }])
})

it('[CLAIM-09] an older flag keeps its reason', () => {
  const s = new Store(':memory:')
  s.flag('q', 'wrong')
  s.flag('q', 'hard', s.flag('q'))
  expect(s.review().flags.map((f) => f['reason'])).toEqual(['wrong', 'hard'])
})
