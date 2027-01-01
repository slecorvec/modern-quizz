import { expect, vi } from 'vitest'
import { Game, type GameEvents } from '../server/game.ts'
import { defaultRules, type Rules } from '../shared/rules.ts'
import { readSudoku } from '../shared/sudoku.ts'
import type { Answer, Settings } from '../shared/types.ts'
import { settings, testLibrary } from './helpers.ts'

interface Options {
  settings?: Partial<Settings>
  nicks?: string[]
  /** Members by team name, as positions in `nicks`. */
  teams?: Record<string, number[]>
  library?: ReturnType<typeof testLibrary>
  rules?: Rules
  /** With the programme, before the first round: most tests begin at its intro. */
  plan?: boolean
}

/** A game in its lobby. The tests that use it replace the clock with `vi.useFakeTimers`. */
export function lobby(options: Options = {}) {
  const { nicks = ['Ana'], teams = {}, library = testLibrary(), plan = false } = options
  const given = options.rules ?? defaultRules
  const rules = plan ? given : { ...given, phases: { ...given.phases, plan: 0 } }
  const withTeams = options.teams !== undefined
  // Shorter than those of the rules, which FLOW-03 checks.
  const breaks = { reveal: 10, ranking: 15 }
  const state = Game.create('ABCD', settings({ teams: withTeams, breaks, ...options.settings }))
  const events = {
    changed: vi.fn(),
    progressed: vi.fn(),
    told: vi.fn<GameEvents['told']>(),
    prepare: vi.fn(),
    save: vi.fn(),
    flagged: vi.fn<GameEvents['flagged']>(),
    asked: vi.fn(),
    log: vi.fn<GameEvents['log']>(),
  }
  const game = new Game(state, library, rules, events)
  const ids = nicks.map((nick) => {
    const joined = game.join(nick)
    if (typeof joined === 'string') throw new Error(joined)
    return joined.id
  })
  const table = { game, state, events, ids, away: new Set<number>(), playsMusic: true }
  for (const [name, [first, ...others]] of Object.entries(teams)) {
    expect(game.createTeam(ids[first!]!, name)).toBeNull()
    for (const i of others) expect(game.moveTo(ids[i]!, teamId(table, name))).toBeNull()
  }
  return table
}
export type Table = ReturnType<typeof lobby>

export function started(options: Options = {}): Table {
  const table = lobby(options)
  table.game.admin({ do: 'start' })
  expect(phase(table)).toBe('intro')
  return table
}

export const phase = ({ state }: Table) => state.phase
export const teamId = ({ state }: Pick<Table, 'state'>, name: string) =>
  state.teams.find((team) => team.name === name)!.id
export const members = ({ state }: Table, name: string) =>
  state.players.filter(({ team }) => team === teamId({ state }, name)).map(({ nick }) => nick)
export const view = (table: Table, i: number) => table.game.playerView(table.ids[i]!)!
/** Score of the player's side, and what the revealed question changed in it. */
export const score = (table: Table, i: number) => view(table, i).me.score
export const gain = (table: Table, i: number) => view(table, i).result!.points
export const everyone = <T>(table: Table, read: (table: Table, i: number) => T) =>
  table.ids.map((_, i) => read(table, i))

export function setScore(table: Table, i: number, to: number) {
  const id = view(table, i).me.side
  table.game.admin({ do: 'adjust', id, by: to - score(table, i) })
  expect(score(table, i)).toBe(to)
}

/** Lets time pass while the phones that are not away keep in touch. */
export function pass(table: Table, seconds: number) {
  const end = Date.now() + Math.round(seconds * 1000)
  while (Date.now() < end) {
    table.ids.forEach((id, i) => !table.away.has(i) && table.game.seen(id))
    // The main screen has the music of every question, unless the test says otherwise.
    if (table.playsMusic && table.state.current) table.game.markTrack(table.state.current.id, true)
    vi.advanceTimersByTime(Math.min(250, end - Date.now()))
  }
}

/** A vote on the way has no limit: everybody says to have finished. */
export function until(table: Table, wanted: string) {
  for (let i = 0; i < 4000 && phase(table) !== wanted; i++) {
    if (phase(table) === 'vote') for (const id of table.ids) table.game.endVote(id, table.state.current!.id)
    else pass(table, 0.25)
  }
  expect(phase(table)).toBe(wanted)
}

export type Choose = (table: Table) => Answer
const tap = (mode: 'two' | 'four') => (label: string): Choose => ({ state }) => ({
  mode,
  choice: state.current!.deal!.choices.indexOf(label),
})
export const two = tap('two')
export const four = tap('four')
export const typed = (text: string): Choose => () => ({ mode: 'typed', text })
export const song = (artist: string, title: string): Choose => () => ({ mode: 'song', artist, title })
export const bool = (value: boolean): Choose => () => ({ mode: 'bool', value })
export const guess = (value: number): Choose => () => ({ mode: 'number', value })
/** The five items by their label, in the player's order. */
export const inOrder = (...labels: string[]): Choose => ({ state }) => ({
  mode: 'order',
  order: labels.map((label) => state.current!.deal!.choices.indexOf(label)),
})
/** Avoid the intruder: the propositions tapped. */
export const taps = (...labels: string[]): Choose => ({ state }) => ({
  mode: 'picks',
  picks: labels.map((label) => state.current!.deal!.choices.indexOf(label)),
})
/** Chain of memory: the answers typed, in the order asked. */
export const chain = (...texts: string[]): Choose => () => ({ mode: 'chain', texts })
/** This one, that one or both: the right answer, or another one of the three. */
export const side = (shift = 0): Choose => ({ state }) => ({
  mode: 'four',
  choice: (Number(/\d+$/.exec(state.current!.key)![0]) + shift) % 3,
})
/** The solution, changed cell by cell among those to fill. */
export const cells = (change: (right: number, i: number) => number): Choose => ({ state }) => {
  const { givens, solution } = readSudoku(state.current!.key)!
  let i = 0
  return { mode: 'grid', cells: givens.map((n, at) => n || change(solution[at]!, i++)) }
}
export const solved = cells((right) => right)
/** "Categories": the first words, the other categories left empty. */
export const words = (...written: string[]): Choose => () => ({
  mode: 'words',
  words: Array.from({ length: 5 }, (_, i) => written[i] ?? ''),
})
export const nothing: Choose = () => ({ mode: 'pass' })
/** Rising ladder. */
export const stop: Choose = () => ({ mode: 'stop' })

export const give = (table: Table, i: number, pick: Choose, seconds: number) =>
  table.game.answer(table.ids[i]!, table.state.current!.id, pick(table), seconds)

/** Goes to the next question, gives each answer at its time, and waits for the reveal. */
export function ask(table: Table, ...given: [player: number, pick: Choose, seconds: number][]) {
  until(table, 'question')
  const { openAt } = table.state.current!
  for (const [i, pick, seconds] of given.toSorted((a, b) => a[2] - b[2])) {
    pass(table, (openAt - Date.now()) / 1000 + seconds)
    const answer = pick(table)
    give(table, i, pick, seconds)
    expect(view(table, i).answer).toEqual(answer)
  }
  until(table, 'reveal')
}

export function toRound(table: Table, index: number) {
  while (table.state.roundIndex < index) table.game.admin({ do: 'next' })
}

/** Goes through a whole game, looking at each of its phases. */
export function browse(table: Table, look: (table: Table) => void) {
  table.game.admin({ do: 'start' })
  for (let i = 0; i < 5000 && phase(table) !== 'podium'; i++) {
    look(table)
    if (table.state.current) table.game.markTrack(table.state.current.id, true)
    table.game.admin({ do: 'next' })
  }
  expect(phase(table)).toBe('podium')
}
