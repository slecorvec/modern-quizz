import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { readFlag } from '../server/flags.ts'
import { Game, type GameState } from '../server/game.ts'
import { Journal, journalsIn, type Line, type LogLevel } from '../server/journal.ts'
import { Store } from '../server/store.ts'
import { miniKey, readMini } from '../shared/minigames.ts'
import { defaultRules, mergeRules } from '../shared/rules.ts'
import { pointsOf } from '../shared/scoring.ts'
import {
  actions,
  questionless,
  typeOf,
  type Answer,
  type Kind,
  type Playable,
  type Verdict,
} from '../shared/types.ts'
import {
  ask,
  bool,
  cells,
  chain,
  four,
  guess,
  inOrder,
  lobby,
  nothing,
  pass,
  phase,
  setScore,
  side,
  solved,
  song,
  taps,
  stop,
  teamId,
  two,
  typed,
  words,
  until,
  type Choose,
  type Table,
} from './engine.ts'
import { links, settings, testLibrary } from './helpers.ts'

type Any = any
/** Every line is valid, unlike in what the command accepts. */
const readJournal = (path: string) =>
  readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Line)
const temporary = () => mkdtempSync(join(tmpdir(), 'quiz-'))
const printed = vi.spyOn(console, 'log')
const warned = vi.spyOn(console, 'error')
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 30, 20) })
  for (const spy of [printed, warned]) spy.mockReset().mockImplementation(() => {})
})
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

/** The same as `lobby`, with its journal in a folder of its own. */
function written(options: Parameters<typeof lobby>[0] = {}, level: LogLevel = 'info') {
  const folder = temporary()
  const table = lobby(options)
  const log = new Journal(folder, level).open(table.state)
  // Those of the lobby, which was made without it.
  for (const call of table.events.log.mock.calls) log(...call)
  table.events.log.mockImplementation(log)
  const lines = () => journalsIn(join(folder, 'logs')).flatMap(({ path }) => readJournal(path))
  const of = (...events: string[]) => lines().filter(({ event }) => events.includes(event)) as Any[]
  return { ...table, folder, lines, of }
}
const raw = (folder: string) => {
  const logs = join(folder, 'logs')
  return readdirSync(logs).map((name) => readFileSync(join(logs, name), 'utf8'))
}
const timeline = (folder: string, ...code: string[]) => {
  const env = { ...process.env, DATA_DIR: folder, TZ: 'UTC' }
  const root = join(import.meta.dirname, '..')
  return execFileSync(process.execPath, ['server/timeline.ts', ...code], { cwd: root, env, encoding: 'utf8' })
}
const next = (table: Table) => table.game.admin({ do: 'next' })
/** At this time of the running question. */
const at = (table: Table, seconds: number) =>
  pass(table, (table.state.current!.openAt - Date.now()) / 1000 + seconds)

/** For each kind: a right answer, a wrong or partial one, and how the journal must write both. */
const right = ({ state }: Table) => {
  const question = state.current!.key
  const theme = question.slice(2).split('-')[0]
  const number = Number(/\d+$/.exec(question)?.[0])
  return { theme, number, band: `Band ${'abcdefghijkl'[number]!?.repeat(4)}` }
}
const samples: Record<Exclude<Kind, 'ladder'>, (table: Table) => [Choose, unknown][]> = {
  risk: () => [
    [typed('Duna'), 'Duna'],
    [four('Elbe'), 'Elbe'],
    [two('Danube'), 'Danube'],
  ],
  truefalse: () => [
    [bool(true), true],
    [bool(false), false],
    [bool(true), true],
  ],
  hints: () => [
    [typed('Napoleon'), 'Napoleon'],
    [typed('Nelson'), 'Nelson'],
    [nothing, null],
  ],
  estimate: () => [
    [guess(200), 200],
    [guess(230), 230],
    [guess(1), 1],
  ],
  timeline: () => [
    [inOrder('Ant', 'Bee', 'Cat', 'Dog', 'Elk'), ['Ant', 'Bee', 'Cat', 'Dog', 'Elk']],
    [inOrder('Bee', 'Ant', 'Cat', 'Dog', 'Elk'), ['Bee', 'Ant', 'Cat', 'Dog', 'Elk']],
    [nothing, null],
  ],
  music: (table) => {
    const { theme, number, band } = right(table)
    const title = `Song ${number} ${theme}`
    return [
      [song(band, title), { artist: band, title }],
      [song('Nobody', title), { artist: 'Nobody', title }],
      [four(`${band} – ${title}`), `${band} – ${title}`],
    ]
  },
  film: (table) => {
    const { theme, number } = right(table)
    const title = `Film ${number} ${theme}`
    return [
      [typed(title), title],
      [typed('Nothing like it'), 'Nothing like it'],
      [four(title), title],
    ]
  },
  videogame: (table) => {
    const { theme, number } = right(table)
    const title = `Game ${number} ${theme}`
    return [
      [typed(title), title],
      [typed('Nothing like it'), 'Nothing like it'],
      [four(title), title],
    ]
  },
  year: () => [
    [guess(1984), 1984],
    [guess(1990), 1990],
    [guess(1900), 1900],
  ],
  witness: () => [
    [four('Red'), 'Red'],
    [four('Blue'), 'Blue'],
    [nothing, null],
  ],
  list: () => [
    [taps('Elk', 'Ant', 'Bee', 'Cat', 'Dog'), ['Elk', 'Ant', 'Bee', 'Cat', 'Dog']],
    [taps('Bee', 'Rock'), ['Bee', 'Rock']],
    [taps('Dog'), ['Dog']],
  ],
  pair: ({ state }) => {
    const { choices } = state.current!.deal!
    const label = (table: Table, shift: number) => {
      const answer = side(shift)(table) as { choice: number }
      return choices[answer.choice]
    }
    const table = { state } as Table
    return [
      [side(), label(table, 0)],
      [side(1), label(table, 1)],
      [side(2), label(table, 2)],
    ]
  },
  chain: () => [
    [chain(...links.slice(0, 6)), links.slice(0, 6)],
    [chain('Rhine', '', 'Seven', '', '', 'Dog'), ['Rhine', '', 'Seven', '', '', 'Dog']],
    [nothing, null],
  ],
  picture: () => [
    [typed('Tour Eiffel'), 'Tour Eiffel'],
    [typed('Big Ben'), 'Big Ben'],
    [nothing, null],
  ],
  flags: ({ state }) => {
    const { answer, wrong } = readFlag(state.current!.key, 'fr')!
    return [
      [four(answer), answer],
      [four(wrong[0]!), wrong[0]],
      [nothing, null],
    ]
  },
  sudoku: (table) => {
    const half = cells((value, i) => (i % 2 ? value : 0))
    const grid = (choose: Choose) => (choose(table) as { cells: number[] }).cells.join('')
    return [
      [solved, grid(solved)],
      [half, grid(half)],
      [nothing, null],
    ]
  },
  letters: () => [
    [words('Aa', 'Bb'), ['Aa', 'Bb', '', '', '']],
    [words('', '', 'Cc'), ['', '', 'Cc', '', '']],
    [nothing, null],
  ],
}

describe('a game read from its journal', () => {
  /** From its line alone: the answer as the engine takes it. */
  function answerOf({ mode, answer }: Any, { choices, items }: Any): Answer {
    switch (mode) {
      case 'two':
      case 'four':
        return { mode, choice: choices.indexOf(answer) }
      case 'typed':
        return { mode, text: answer }
      case 'song':
        return { mode, ...answer }
      case 'bool':
      case 'number':
        return { mode, value: answer } as Answer
      case 'order':
        return { mode, order: answer.map((label: string) => items.indexOf(label)) }
      case 'picks':
        return { mode, picks: answer.map((label: string) => choices.indexOf(label)) }
      case 'chain':
        return { mode, texts: answer }
      case 'grid':
        return { mode, cells: [...answer].map(Number) }
      case 'words':
        return { mode, words: answer }
      default:
        return { mode: 'pass' }
    }
  }
  /** From its line alone: what scoring needs of the question. */
  const questionOf = ({ kind, text, right, givens, choices, song: asksArtist }: Any): Playable => {
    const options = choices?.slice(0, 2)
    const place = ['a', 'b', 'both'][choices?.indexOf(right.answer)]
    const [artist, title] = String(right.answer).split(' – ')
    return {
      type: typeOf[kind as Kind],
      text,
      givens,
      solution: right.grid,
      items: right.items,
      steps: right.steps,
      intruder: right.intruder,
      fits: choices?.filter((label: string) => label !== right.intruder),
      options,
      ...(asksArtist ? { artist, answer: title } : { answer: kind === 'pair' ? place : right.answer }),
    } as unknown as Playable
  }

  /** Every score, from the answers, the verdicts and the corrections of the admin. */
  function recount(lines: Any[]) {
    const scores: Record<string, number> = {}
    const questions: Record<number, Any> = {}
    const answers: Record<number, Any[]> = {}
    let gained: Record<string, number> = {}
    let factor = 1
    for (const line of lines) {
      if (line.event === 'joined') scores[line.id] = 0
      if (line.event === 'round') factor = line.double ? 2 : 1
      if (line.event === 'question') questions[line.question] = line
      if (line.event === 'answer') (answers[line.question] ??= []).push(line)
      if (line.event === 'command' && line.do === 'adjust') {
        scores[line.id] = Math.max(0, scores[line.id]! + line.by)
      }
      if (line.event === 'reveal') {
        gained = {}
        const asked = questions[line.question]
        const deal = { choices: asked.choices ?? asked.items ?? [], two: [] }
        for (const given of answers[line.question] ?? []) {
          const { verdict } = line.players.find(({ id }: Any) => id === given.id) as { verdict: Verdict }
          const judged = { answer: answerOf(given, asked), verdict, seconds: given.seconds }
          const own = (line.words ?? []).filter(({ by }: Any) => by.includes(given.player))
          const { points } = asked.letter
            ? { points: own.reduce((sum: number, word: Any) => sum + word.points, 0) }
            : pointsOf(defaultRules, questionOf(asked), [judged], factor, deal)
          const before = scores[given.id]!
          scores[given.id] = Math.max(0, before + points)
          gained[given.id] = scores[given.id]! - before
        }
      }
      if (line.event === 'cancelled') {
        for (const [id, points] of Object.entries(gained)) scores[id]! -= points
      }
    }
    return scores
  }
  const final = (table: Table) =>
    Object.fromEntries(table.game.hostView().standings.map(({ id, score }) => [id, score]))

  it('[LOG-01] every answer and the scores, each player alone', () => {
    const kinds = Object.keys(samples) as (keyof typeof samples)[]
    const table = written({
      nicks: ['Ana', 'Bob', 'Cleo'],
      settings: { kinds, rounds: kinds.length, lastDouble: true },
    })
    table.game.admin({ do: 'start' })
    setScore(table, 1, 200)
    const given: unknown[] = []
    for (let n = 0; phase(table) !== 'podium'; n++) {
      until(table, 'question')
      const { id } = table.state.current!
      const list = samples[table.state.round!.kind as keyof typeof samples](table)
      ask(
        table,
        ...list.map(([choose], i): [number, Choose, number] => [i, choose, 2 + i]),
      )
      list.forEach(([, clear], i) => given.push([id, table.ids[i], clear, 2 + i]))
      if (n === 2) table.game.admin({ do: 'skip' })
      if (n === 4) setScore(table, 0, table.game.playerView(table.ids[0]!)!.me.score + 75)
      while (!['question', 'podium'].includes(phase(table))) pass(table, 0.25)
    }
    const said = table.of('answer').map((line) => {
      return [line.question, line.id, line.answer, Math.round(line.seconds * 4) / 4]
    })
    expect(said).toEqual(given)
    expect(new Set(table.of('round').map(({ kind }) => kind))).toEqual(new Set(kinds))
    expect(table.of('round').at(-1).double).toBe(true)

    const scores = recount(table.lines())
    expect(scores).toEqual(final(table))
    expect(Object.values(scores).every((score) => score > 0)).toBe(true)
    // The questions, as they were shown.
    for (const line of table.of('question')) {
      const { text, difficulty, right: solution, kind } = line
      expect(solution).toEqual(expect.any(Object))
      if (questionless(kind as Kind)) continue
      expect(text).toMatch(/^(one|two|three) \d+\?$/)
      expect(difficulty).toBeGreaterThan(0)
    }
    const risk = table.of('question').find(({ kind }) => kind === 'risk')
    expect(risk.choices.toSorted()).toEqual(['Danube', 'Elbe', 'Oder', 'Rhin'])
    expect(risk.right.answer).toBe('Danube')
  })

  it('[LOG-01] the scores of a game in teams, with actions and a ladder', () => {
    const rules = mergeRules({ kinds: { ladder: { questions: 4 } } })
    const table = written({
      rules,
      nicks: ['Ana', 'Abe', 'Bob', 'Cleo'],
      teams: { Reds: [0, 1], Blues: [2] },
      settings: { kinds: ['risk', 'ladder'], rounds: 3, actions: true },
      library: testLibrary(30),
    })
    expect(table.game.createTeam(table.ids[2]!, 'Blues')).toBe('team-taken')
    const dan = table.game.join('Dan') as { id: string }
    table.ids.push(dan.id)
    table.game.moveTo(dan.id, teamId(table, 'Blues'))
    table.game.admin({ do: 'start' })
    setScore(table, 0, 300)
    setScore(table, 2, 500)
    let skipped = false
    for (let n = 0; phase(table) !== 'podium'; n++) {
      until(table, 'question')
      ask(table, [0, four('Danube'), 2], [1, four(n % 2 ? 'Rhin' : 'Danube'), 3], [2, four('Danube'), 4], [3, four('Oder'), 5])
      for (const i of [0, 2]) {
        const { offer } = table.game.playerView(table.ids[i]!)!
        // The first of the three that is still possible.
        const act = actions.find((kind) => offer?.actions[kind].why === null)
        if (!offer || !act) continue
        const { price, targets } = offer
        const purchase = act === 'double' ? { do: act, price } : { do: act, target: targets[0]!.id, price }
        expect(table.game.buy(table.ids[i]!, purchase)).toBeNull()
      }
      if (n === 1 && table.state.round!.kind === 'risk') {
        table.game.admin({ do: 'skip' })
        skipped = true
      }
      while (!['question', 'podium'].includes(phase(table))) pass(table, 0.25)
    }
    expect(table.of('action').length).toBeGreaterThan(3)
    const moves = table.of('reveal').flatMap(({ sides }) => sides.map(({ moved }: Any) => moved))
    expect(moves.some((moved) => moved !== 0)).toBe(true)
    expect(table.of('round').map(({ kind }) => kind)).toContain('ladder')

    const scores: Record<string, number> = {}
    let last: Any
    for (const line of table.lines() as Any[]) {
      if (line.event === 'reveal') {
        last = line
        for (const { id, change, score } of line.sides) {
          scores[id] = (scores[id] ?? 0) + change
          expect(scores[id]).toBe(score)
        }
      }
      if (line.event === 'cancelled') {
        for (const { id, change } of last.sides) scores[id]! -= change
        for (const { id, score } of line.ranking) expect(scores[id]).toBe(score)
      }
      if (line.event === 'command' && line.do === 'adjust') scores[line.id] = (scores[line.id] ?? 0) + line.by
      if (line.event === 'kept') scores[line.id]! += line.points
    }
    expect(scores).toEqual(final(table))
    expect(table.of('cancelled')).toHaveLength(skipped ? 1 : 0)
    const names = table.of('podium')[0].ranking.map(({ name }: Any) => name)
    expect(names.toSorted()).toEqual(['Blues', 'Cleo', 'Reds'])
  })
})

describe('the events of a game', () => {
  it('[LOG-02] in the lobby and by the admin', () => {
    const table = written({ nicks: ['Ana', 'Bob', 'Cleo', 'Dan'], teams: { Reds: [0, 1] } })
    const [ana, bob, cleo, dan] = table.ids as [string, string, string, string]
    const reds = teamId(table, 'Reds')
    expect(table.of('joined').map(({ player }) => player)).toEqual(['Ana', 'Bob', 'Cleo', 'Dan'])
    expect(table.of('team')).toMatchObject([{ player: 'Ana', created: 'Reds' }])
    expect(table.of('moved')).toMatchObject([
      { player: 'Ana', team: 'Reds' },
      { player: 'Bob', team: 'Reds' },
    ])
    table.game.moveTo(bob, null)
    expect(table.of('moved').at(-1)).toMatchObject({ player: 'Bob', team: null })
    const said = (action: Parameters<Game['admin']>[0]) => {
      table.game.admin(action)
      return table.of('command').at(-1)
    }
    expect(said({ do: 'move', player: bob, team: reds })).toMatchObject({ do: 'move', on: 'Bob' })
    expect(table.of('moved').at(-1)).toMatchObject({ player: 'Bob', team: 'Reds' })
    expect(said({ do: 'rename', id: reds, name: 'Rouges' })).toMatchObject({ on: 'Reds', name: 'Rouges' })
    expect(said({ do: 'remove', player: dan })).toMatchObject({ do: 'remove', on: 'Dan' })
    // Who acts is the admin, not the player concerned.
    for (const line of table.of('command')) expect(Object.keys(line)).not.toContain('player')
    table.ids.pop()

    table.game.admin({ do: 'start' })
    expect(table.of('started')).toMatchObject([
      { plan: ['risk', 'risk'], sides: [{ name: 'Rouges', members: ['Ana', 'Bob'] }, { name: 'Cleo' }] },
    ])
    expect(table.of('round')[0]).toMatchObject({ round: 1, kind: 'risk', theme: expect.any(String) })
    until(table, 'question')
    table.away.add(2)
    pass(table, 4)
    expect(table.of('left')).toEqual([])
    pass(table, 2)
    expect(table.of('left')).toMatchObject([{ id: cleo, player: 'Cleo' }])
    table.away.clear()
    pass(table, 1)
    expect(table.of('back')).toMatchObject([{ id: cleo, player: 'Cleo' }])

    said({ do: 'pause' })
    said({ do: 'resume' })
    expect(table.of('paused', 'resumed')).toMatchObject([{ event: 'paused', auto: false }, { event: 'resumed' }])
    pass(table, 5)
    table.game.answer(ana, table.state.current!.id, { mode: 'typed', text: 'Istros' }, 3)
    const { key } = table.state.current!
    said({ do: 'next' })
    table.game.flag(ana)
    table.game.flag(cleo, 'hard')
    said({ do: 'flag', reason: 'wrong' })
    expect(table.of('flagged')).toMatchObject([
      { player: 'Ana', key, asked: expect.any(String), answer: 'Istros' },
      { player: 'Cleo', key, reason: 'hard' },
      { admin: true, key, reason: 'wrong' },
    ])
    said({ do: 'adjust', id: cleo, by: 50 })
    expect(table.of('adjusted')).toMatchObject([{ name: 'Cleo', score: 50 }])
    until(table, 'question')
    said({ do: 'skip' })
    expect(table.of('cancelled')).toMatchObject([{ question: 2 }])
    said({ do: 'stop' })
    expect(table.of('podium')[0].ranking).toMatchObject([
      { rank: 1, name: 'Cleo', score: 50 },
      { rank: 2, name: 'Rouges', score: 0 },
    ])
    said({ do: 'close' })
    expect(table.lines().at(-1)).toMatchObject({ event: 'closed', game: 'ABCD' })
  })

  it('[LOG-02] the actions, the theme and the pause of an empty game', () => {
    const table = written({
      nicks: ['Ana', 'Abe', 'Bob', 'Bea'],
      teams: { Reds: [0, 1], Blues: [2, 3] },
      settings: { actions: true, rounds: 3 },
      library: testLibrary(30),
    })
    table.game.admin({ do: 'start' })
    setScore(table, 0, 400)
    setScore(table, 2, 300)
    ask(table)
    const { price } = table.game.playerView(table.ids[2]!)!.offer!
    const steal = { do: 'steal' as const, target: teamId(table, 'Reds'), price }
    table.game.buy(table.ids[2]!, steal)
    table.game.buy(table.ids[3]!, steal)
    expect(table.of('action')).toMatchObject([
      { player: 'Bob', team: 'Blues', do: 'steal', target: 'Reds', price, free: false },
    ])
    expect(table.of('refused')).toMatchObject([{ player: 'Bea', error: 'already-bought' }])
    ask(table, [0, four('Danube'), 2], [2, four('Danube'), 2])
    expect(table.of('reveal').at(-1).actions).toMatchObject([
      { team: 'Blues', nick: 'Bob', target: 'Reds', paid: price, points: expect.any(Number) },
    ])

    while (phase(table) !== 'ranking') next(table)
    const { chooser, options } = table.state.themeChoice!
    const who = table.state.players.find(({ team }) => team === chooser)!
    expect(table.of('ranking')).toMatchObject([
      { chooser: table.state.teams.find(({ id }) => id === chooser)!.name, options, next: 'risk' },
    ])
    table.game.chooseTheme(who.id, options[1]!)
    expect(table.of('theme')).toMatchObject([{ player: who.nick, theme: options[1] }])
    next(table)
    while (phase(table) !== 'ranking') next(table)
    pass(table, defaultRules.phases.themeChoice + 1)
    expect(table.of('theme')[1]).toMatchObject({ theme: expect.any(String), drawn: true })

    for (const i of [0, 1, 2, 3]) table.away.add(i)
    pass(table, 120)
    expect(table.of('paused')).toMatchObject([{ auto: true }])
  })

  it('[LOG-02] a lifeline', () => {
    const table = written({ nicks: ['Ana', 'Bob'], settings: { kinds: ['ladder'], rounds: 1 }, library: testLibrary(30) })
    table.game.admin({ do: 'start' })
    until(table, 'question')
    const { id } = table.state.current!
    table.game.useLifeline(table.ids[0]!, id, { do: 'peek', target: table.ids[1]! })
    expect(table.of('lifeline')).toMatchObject([{ player: 'Ana', question: id, do: 'peek', target: 'Bob' }])
    table.game.admin({ do: 'next' })
    expect(table.of('reveal')[0].sides[0]).toMatchObject({ name: 'Ana', left: 'stopped', decided: null })
  })

  it('[LOG-01] what is kept from a ladder that the admin stops', () => {
    const table = written({ nicks: ['Ana'], settings: { kinds: ['ladder'], rounds: 1 }, library: testLibrary(30) })
    table.game.admin({ do: 'start' })
    ask(table, [0, four('Danube'), 2])
    until(table, 'question')
    table.game.admin({ do: 'stop' })
    const { score } = table.of('podium')[0].ranking[0]
    expect(score).toBeGreaterThan(0)
    expect(table.of('kept')).toMatchObject([{ name: 'Ana', points: score, score }])
  })

  it('[LOG-02] an excerpt that cannot be played, then none at all', () => {
    const table = written({ settings: { kinds: ['music'], rounds: 1 } })
    table.playsMusic = false
    table.game.admin({ do: 'start' })
    until(table, 'loading')
    const { id, key } = table.state.current!
    table.game.markTrack(id, false)
    expect(table.of('excerpt')).toMatchObject([{ question: id, key, ok: false }])
    expect(table.of('replaced')).toMatchObject([{ key, by: table.state.current!.key }])
    pass(table, 60)
    expect(table.of('no-excerpt')).toMatchObject([{ question: table.state.current!.id }])
    expect(table.of('paused')).toHaveLength(1)
  })
})

it('[LOG-02] a game that gives its place to another one', async () => {
  // The requests need the other timers.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
  const folder = temporary()
  writeFileSync(join(folder, 'rules.json'), '{ "limits": { "gamesPerAddress": 1 } }')
  const config = readConfig({ DATA_DIR: folder })
  const app = await createApp(config, testLibrary(), new Store(join(folder, 'quiz.sqlite')))
  const create = async () => {
    const request = { method: 'POST', url: '/api/games', payload: settings() } as const
    return (await app.http.inject(request)).json<{ code: string }>().code
  }
  const first = await create()
  vi.setSystemTime(Date.now() + 120_000)
  await create()
  const { path } = journalsIn(join(folder, 'logs')).find(({ code }) => code === first)!
  expect(readJournal(path)).toMatchObject([
    { event: 'created', game: first, settings: settings() },
    { event: 'deleted', game: first },
  ])
  await app.close()
})

it('[LOG-12] the settings of the draw and of the difficulty', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
  const folder = temporary()
  const config = readConfig({ DATA_DIR: folder })
  const app = await createApp(config, testLibrary(), new Store(join(folder, 'quiz.sqlite')))
  const own = { mixed: true, adaptive: true, questions: { truefalse: 3 } }
  await app.http.inject({ method: 'POST', url: '/api/games', payload: settings(own) })
  const [journal] = journalsIn(join(folder, 'logs'))
  expect(readJournal(journal!.path)).toMatchObject([{ event: 'created', settings: own }])
  await app.close()
})

it('[LOG-12] the theme of each question, the level and the free action', () => {
  const own = { mixed: true, adaptive: true, questions: { truefalse: 3 } }
  const table = written({
    nicks: ['Ana', 'Bob'],
    settings: { ...own, kinds: ['truefalse'], rounds: 2, actions: true },
    library: testLibrary(20),
  })
  table.game.admin({ do: 'start' })
  expect(table.of('round')[0].theme).toBeNull()
  setScore(table, 0, 100)
  ask(table, [0, bool(true), 1], [1, bool(true), 1])
  const keys = [...table.state.round!.keys]
  expect(table.of('level')).toMatchObject([{ from: 2, to: 2.5, keys }])
  table.game.admin({ do: 'skip' })
  expect(table.of('level')[1]).toMatchObject({ from: 2.5, to: 2, keys: table.state.round!.keys })
  while (phase(table) !== 'ranking') next(table)
  expect(table.of('ranking')).toMatchObject([{ options: [], chooser: null, free: 'Bob' }])
  const asked = table.of('question')
  expect(asked).toHaveLength(3)
  // The key of a question of these tests holds its theme.
  for (const { key, theme } of asked) expect(key).toContain(theme)
  expect(new Set(asked.map(({ theme }) => theme)).size).toBe(3)

  const told = timeline(table.folder, table.state.code)
  for (const { theme } of asked) expect(told).toContain(`theme ${theme}`)
  expect(told).toContain('the level goes from 2 to 2.5')
  expect(told).toContain('the level goes from 2.5 to 2')
  expect(told).toContain('free actions for Bob')
})

it('[VOTE-09] the votes of a team and what it answers', () => {
  const play = (kind: Kind) => {
    const table = written({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1, 2] },
      settings: { kinds: [kind], rounds: 1 },
      library: testLibrary(30),
    })
    table.game.admin({ do: 'start' })
    setScore(table, 0, 100)
    return table
  }
  const table = play('truefalse')
  ask(table, [0, bool(true), 1], [1, bool(false), 2], [2, bool(false), 3], [3, bool(true), 4])
  expect(table.of('answer').map(({ player, answer }) => [player, answer])).toEqual([
    ['Ana', true],
    ['Bob', false],
    ['Cleo', false],
    ['Dan', true],
  ])
  const [reds, dan] = table.of('reveal')[0].sides
  expect(reds).toMatchObject({ name: 'Reds', decided: false, change: -25, score: 75 })
  expect(dan).not.toHaveProperty('decided')
  const told = timeline(table.folder, table.state.code)
  expect(told).toContain('= Reds: -25 -> 75 points, answer false')
  expect(told).toMatch(/Ana \(Reds\) +answers true in 1 s/)

  const ladder = play('ladder')
  ask(ladder, [0, stop, 1], [1, four('Rhin'), 2], [2, stop, 3], [3, four('Danube'), 4])
  expect(ladder.of('answer').map(({ mode }) => mode)).toEqual(['stop', 'four', 'stop', 'four'])
  expect(ladder.of('reveal')[0].sides).toMatchObject([
    { name: 'Reds', decided: { stop: true }, left: 'stopped', score: 100 },
    { name: 'Dan', decided: 'Danube', level: 1 },
  ])
  const climbed = timeline(ladder.folder, ladder.state.code)
  expect(climbed).toContain('= Reds: 0 -> 100 points, level 0 (stopped), answer stop')
  expect(climbed).toMatch(/Ana \(Reds\) +wants to stop, in 1 s/)
})

it('[MINI-26] the mini-games', () => {
  const table = written({
    nicks: ['Ana'],
    settings: { kinds: ['truefalse'], rounds: 3, games: true, questions: { truefalse: 3 } },
  })
  table.game.admin({ do: 'start' })
  const planned = table.state.interludes!
  expect(planned.map(({ round }) => round)).toEqual([1, 2])
  expect(table.of('started')[0].games).toEqual(
    planned.map(({ game, round }) => ({ game, round: round + 1 })),
  )
  const drawn: Record<string, unknown>[] = []
  // Those drawn may be the sudoku, which has its own answers.
  table.state.interludes = planned.map((one, i) => {
    const game = (['odd', 'sums'] as const)[i]!
    return { ...one, game, keys: [miniKey(game, 'normal', i)] }
  })
  while (phase(table) !== 'podium') {
    if (table.game.hostView().interlude && phase(table) === 'question') {
      const { key } = table.state.current!
      const play = readMini(key)!.right.flat()
      ask(table, [0, () => ({ mode: 'mini', play }), 1])
      table.game.flag(table.ids[0]!, 'wrong')
      drawn.push({ key, play })
    }
    next(table)
  }
  expect(drawn).toHaveLength(2)
  expect(table.of('interlude')).toMatchObject([
    { kind: 'mini', name: 'odd', round: 2, keys: [drawn[0]!['key']] },
    { kind: 'mini', name: 'sums', round: 3, keys: [drawn[1]!['key']] },
  ])
  const told = timeline(table.folder, table.state.code)
  expect(told).toMatch(/mini-games: \w+ before round 2, \w+ before round 3/)
  expect(told).toContain('MINI-GAME odd, before round 2')
  expect(told).toContain('MINI-GAME sums, before round 3')
  for (const { play } of drawn) expect(told).toContain(`right: ${(play as number[]).join(', ')}`)
  // In the review file: the key, which draws it again, and no success rate.
  const flagged = table.events.flagged.mock.calls.map((call) => JSON.stringify(call)).join()
  for (const { key } of drawn) expect(flagged).toContain(key as string)
  const rated = JSON.stringify(table.events.asked.mock.calls)
  expect(rated).toContain('t/')
  expect(rated).not.toContain('mini/')
})

it('[DUEL-20] the duels', () => {
  const table = written({
    nicks: ['Ana', 'Bob', 'Cleo'],
    settings: { kinds: ['truefalse'], rounds: 4, duels: true, questions: { truefalse: 1 } },
  })
  const { game, state, ids } = table
  game.admin({ do: 'start' })
  pass(table, 0.25)
  /** Ana, the last one, against Bob, on a theme that Ana chooses. */
  const duel = () => {
    until(table, 'ranking')
    expect(game.challenge(ids[0]!, ids[1]!)).toBeNull()
    next(table)
    const theme = game.hostView().duel!.options[0]!
    game.chooseDuelTheme(ids[0]!, theme)
    return theme
  }
  ask(table, [1, bool(true), 5], [2, bool(true), 1])
  const before = state.players.map(({ score }) => score)
  const theme = duel()
  ask(table, [0, four('Danube'), 3], [1, four('Rhin'), 2], [2, four('Danube'), 25])
  const { key } = state.history.at(-1)!
  expect(state.players.map(({ score }) => score)).toEqual([before[0]! + 200, before[1], before[2]! + 100])
  next(table)
  ask(table, [1, bool(true), 1], [2, bool(true), 1])
  setScore(table, 0, 0)
  duel()
  until(table, 'question')
  game.admin({ do: 'skip' })
  while (phase(table) !== 'podium') next(table)

  expect(table.of('duel')).toMatchObject([
    { player: 'Ana', target: 'Bob' },
    { player: 'Ana', target: 'Bob' },
  ])
  expect(table.of('interlude')).toMatchObject([
    { kind: 'duel', round: 2, challenger: 'Ana', opponent: 'Bob' },
    { kind: 'duel', round: 3 },
  ])
  expect(table.of('duel-theme')[0]).toMatchObject({ player: 'Ana', theme, drawn: false, keys: [key] })
  const reveal = table.of('reveal').find((line) => line.key === key)
  expect(reveal.duel).toEqual({ challenger: 'Ana', opponent: 'Bob', winner: 'Ana' })
  // What the scores changed by, side by side.
  expect(JSON.stringify(reveal.sides)).toMatch(/"Ana".*200/)

  const told = timeline(table.folder, state.code)
  expect(told).toContain('a duel offered to Ana')
  expect(told).toMatch(/Ana +asks for a duel against Bob/)
  expect(told).toMatch(/DUEL Ana against Bob, before round 2, theme for Ana among \w+, \w+/)
  expect(told).toMatch(new RegExp(`Ana +chooses the theme ${theme} for the duel, question ${key}`))
  expect(told).toContain('duel: Ana wins')
  expect(told.match(/DUEL /g)).toHaveLength(2)
  expect(told).toMatch(/cancels/)

  // A team that votes, against a lone player: its answer is told next to the votes.
  const reds = written({
    nicks: ['Ana', 'Abe', 'Alf', 'Bob'],
    teams: { Reds: [0, 1, 2] },
    settings: { kinds: ['truefalse'], rounds: 2, duels: true, teams: true, questions: { truefalse: 1 } },
  })
  reds.game.admin({ do: 'start' })
  pass(reds, 0.25)
  ask(reds, [3, bool(true), 1])
  until(reds, 'ranking')
  expect(reds.game.challenge(reds.ids[0]!, reds.ids[3]!)).toBeNull()
  next(reds)
  ask(reds, [0, four('Danube'), 1], [1, four('Rhin'), 2], [2, four('Rhin'), 3], [3, four('Danube'), 9])
  const last = reds.of('reveal').at(-1)
  expect(last.duel).toEqual({ challenger: 'Reds', opponent: 'Bob', winner: 'Bob' })
  expect(last.sides.map((side: Any) => [side.name, side.decided, side.points])).toEqual([
    ['Reds', 'Rhin', 0],
    ['Bob', undefined, 200],
  ])
  expect(timeline(reds.folder, reds.state.code)).toMatch(/Reds: .*answer "Rhin"/)

  // The console of the server names nobody.
  const console = JSON.stringify(printed.mock.calls)
  expect(console).toContain('duel')
  expect(console).not.toMatch(/Ana|Bob|Cleo/)
})

it('[LOG-03] the answers that do not count, and why', () => {
  const table = written({ nicks: ['Ana', 'Bob'] }, 'debug')
  const [ana, bob] = table.ids as [string, string]
  table.game.admin({ do: 'start' })
  until(table, 'loading')
  const { id } = table.state.current!
  const danube = four('Danube')
  table.game.answer(ana, id, danube(table), 0)
  until(table, 'question')
  table.game.answer(ana, id, { mode: 'bool', value: true }, 1)
  at(table, 2)
  table.game.answer(ana, id, danube(table), 2)
  table.game.answer(ana, id, danube(table), 2)
  const late = four('Rhin')(table)
  at(table, 25.5)
  table.game.answer(bob, id, late, 25.4)
  until(table, 'reveal')
  table.game.answer(bob, id, late, 24)
  table.game.answer(ana, id, danube(table), 2)

  const reasons = table.of('not-counted').map(({ player, answer, reason }) => [player, answer, reason])
  expect(reasons).toEqual([
    // Not known yet when it was given, but written all the same.
    ['Ana', 'Danube', 'early'],
    ['Ana', true, 'not-offered'],
    ['Ana', 'Danube', 'repeated'],
    ['Bob', 'Rhin', 'late'],
    ['Bob', 'Rhin', 'late'],
    ['Ana', expect.anything(), 'repeated'],
  ])
  expect(table.of('answer')).toMatchObject([{ player: 'Ana', answer: 'Danube', claimed: 2 }])
  const levels = table.events.log.mock.calls.filter(([event]) => event === 'not-counted')
  expect(levels.map(([, fields, level]) => [fields!['reason'], level])).toEqual(
    reasons.map(([, , reason]) => [reason, reason === 'repeated' ? 'debug' : 'info']),
  )
})

it('[BAC-24] the words, the votes and what became of them', () => {
  const table = written({
    nicks: ['Ana', 'Bob', 'Cleo'],
    settings: { kinds: ['letters'], rounds: 1, lastDouble: false },
  })
  table.game.admin({ do: 'start' })
  const key = 'letters/L/animal,city,firstname,object,food'
  table.state.round!.keys[0] = key
  table.state.current!.key = key
  until(table, 'question')
  const id = table.state.current!.id
  const give = (i: number, ...list: string[]) => table.game.answer(table.ids[i]!, id, words(...list)(table), 1)
  give(0, 'Lion', 'Lbbbb', 'Marie')
  give(1, 'lions', '', 'Lcccc')
  give(2, '', '', '', 'Lampe')
  expect(phase(table)).toBe('vote')
  const at = (text: string) => table.state.current!.vote!.words.findIndex((word) => word.text === text)
  table.game.vote(table.ids[2]!, id, at('Lbbbb'), false)
  table.game.vote(table.ids[2]!, id, at('Lcccc'), true)
  table.game.vote(table.ids[0]!, id, at('Lcccc'), true)
  table.game.vote(table.ids[1]!, id, at('Lbbbb'), true)
  expect(phase(table)).toBe('reveal')

  expect(table.of('question')[0]).toMatchObject({
    ...{ key, letter: 'L', categories: ['Animal', 'Ville', 'Prénom', 'Objet', 'Nourriture'] },
  })
  expect(table.of('answer')[0]).toMatchObject({ player: 'Ana', answer: ['Lion', 'Lbbbb', 'Marie', '', ''] })
  const [open] = table.of('vote')
  expect(open.words.toSorted((a: Any, b: Any) => (a.text < b.text ? -1 : 1))).toEqual([
    { category: 'city', text: 'Lbbbb', by: ['Ana'], state: 'doubtful' },
    { category: 'firstname', text: 'Lcccc', by: ['Bob'], state: 'doubtful' },
  ])
  const voters = Object.fromEntries(open.voters.map(({ player, words }: Any) => [player, words]))
  expect(voters).toEqual({ Ana: ['Lcccc'], Bob: ['Lbbbb'], Cleo: ['Lbbbb', 'Lcccc'] })
  expect(table.of('voted').map(({ player, word, ok }) => [player, word, ok])).toEqual([
    ['Cleo', 'Lbbbb', false],
    ['Cleo', 'Lcccc', true],
    ['Ana', 'Lcccc', true],
    ['Bob', 'Lbbbb', true],
  ])
  const [reveal] = table.of('reveal')
  const became = Object.fromEntries(
    reveal.words.map(({ text, by, state, points }: Any) => [text, [by, state, points]]),
  )
  expect(became).toEqual({
    Lion: [['Ana', 'Bob'], 'known', 10],
    Lbbbb: [['Ana'], 'accepted', 20],
    Marie: [['Ana'], 'misfit', 0],
    Lcccc: [['Bob'], 'accepted', 20],
    Lampe: [['Cleo'], 'known', 20],
  })
  const shown = timeline(table.folder, 'ABCD')
  for (const line of [
    'letter: "L"',
    'opens the vote of question 1',
    'city: "Lbbbb", by Ana',
    'Cleo judges "Lbbbb", "Lcccc"',
    'finds "Lbbbb" not valid',
    'firstname: "Marie", by Ana, misfit, 0 points',
    'firstname: "Lcccc", by Bob, accepted, 20 points',
  ]) expect(shown).toContain(line)
})

it('[LOG-06] what players type can neither forge a line nor act on the terminal', () => {
  const forged = '"}\n{"at":"2026","game":"ABCD","event":"podium"}\r\n'
  const escape = '\u001b[2J\u009b31m\u202eevil\u2028'
  const table = written({ nicks: ['","event":"no'] })
  // Refused: it is written too, as it was typed.
  table.game.log('refused', { asked: { type: 'join', nick: forged + escape }, error: 'nick-invalid' })
  table.game.admin({ do: 'start' })
  until(table, 'question')
  table.game.answer(table.ids[0]!, 1, { mode: 'typed', text: forged + escape }, 1)
  table.game.admin({ do: 'next' })

  const [file] = raw(table.folder)
  const lines = file!.trimEnd().split('\n')
  expect(() => lines.map((line) => JSON.parse(line) as Line)).not.toThrow()
  expect(file!.replaceAll('\n', '')).not.toMatch(/[\p{C}\u2028\u2029]/u)
  expect(lines).toHaveLength(table.events.log.mock.calls.filter(([, , level]) => level !== 'debug').length)
  expect(table.of('podium')).toEqual([])
  expect(table.of('answer')[0]).toMatchObject({ player: '","event":"no', answer: forged + escape })

  const shown = timeline(table.folder, 'ABCD')
  expect(shown.replaceAll('\n', '')).not.toMatch(/[\p{C}\u2028\u2029]/u)
  expect(shown).toContain('evil')
  expect(shown.split('\n').filter((line) => /^\S/.test(line)).slice(1)).toHaveLength(lines.length)
})

describe('old journals', () => {
  const day = 86_400_000
  /** Two journals last written that many days ago, and a file that is not one. */
  function aged(folder: string, ...days: number[]) {
    mkdirSync(join(folder, 'logs'))
    const names = days.map((age) => `2026-11-01-ABCD-${age}.jsonl`)
    for (const [i, name] of [...names, 'notes.txt'].entries()) {
      const path = join(folder, 'logs', name)
      writeFileSync(path, '{}\n')
      const then = (Date.now() - (days[i] ?? 99) * day) / 1000
      utimesSync(path, then, then)
    }
  }
  const left = (folder: string) => readdirSync(join(folder, 'logs'))
  const serve = (folder: string, env: Record<string, string> = {}) => {
    const config = readConfig({ DATA_DIR: folder, ...env })
    return createApp(config, testLibrary(), new Store(join(folder, 'quiz.sqlite')))
  }

  it.each([
    ['30 days', [29, 31], {}],
    ['KEEP_DAYS', [0, 2], { KEEP_DAYS: '1' }],
    ['30 days, without a journal any more', [29, 31], { LOG_LEVEL: 'off' }],
  ])('[LOG-07] are deleted after %s', async (_, [young, old], env) => {
    const folder = temporary()
    aged(folder, young!, old!)
    const app = await serve(folder, env)
    await app.close()
    expect(left(folder)).toEqual([`2026-11-01-ABCD-${young}.jsonl`, 'notes.txt'])
  })

  it('[LOG-07] are deleted by a server that keeps running', async () => {
    const folder = temporary()
    aged(folder, 20, 29)
    const app = await serve(folder)
    expect(left(folder)).toHaveLength(3)
    vi.advanceTimersByTime(2 * day)
    expect(left(folder)).toEqual(['2026-11-01-ABCD-20.jsonl', 'notes.txt'])
    await app.close()
  })

  it('[LOG-13] the oldest journals make room while games are played', () => {
    const folder = temporary()
    const journal = new Journal(folder, 'info', { file: 4000, all: 6000 })
    const logs = ['AAAA', 'BBBB', 'CCCC'].map((code, i) => journal.open({ code, createdAt: 1000 + i }))
    for (let i = 0; i < 100; i++) {
      for (const log of logs) log('answer', { i })
      // A twentieth more at most, before the next look.
      expect(raw(folder).join('').length).toBeLessThan(6000 * 1.05 + 100)
    }
  })

  it('[LOG-11] a journal stops at its limit, and the oldest ones make room', () => {
    const megabyte = 1024 * 1024
    expect(new Journal(temporary(), 'info')['limits']).toEqual({ file: 80 * megabyte, all: 500 * megabyte })
    // The dates of the files are those of the computer.
    vi.useRealTimers()
    const folder = temporary()
    const journal = new Journal(folder, 'info', { file: 2000, all: 5000 })
    const fill = (code: string, createdAt: number) => {
      const log = journal.open({ code, createdAt })
      for (let i = 0; i < 100; i++) log('answer', { i })
      const [{ path }] = journalsIn(join(folder, 'logs')).filter((one) => one.code === code) as [Any]
      utimesSync(path, createdAt / 1000, createdAt / 1000)
      return readJournal(path)
    }
    const now = Date.now()
    const lines = fill('AAAA', now - 3000)
    expect(lines.length).toBeLessThan(40)
    expect(lines.filter(({ event }) => event === 'full')).toHaveLength(1)
    expect(lines.at(-1)!.event).toBe('full')
    journal.open({ code: 'AAAA', createdAt: now - 3000 })('answer')
    expect(raw(folder)[0]!.trimEnd().split('\n')).toHaveLength(lines.length)

    fill('BBBB', now - 2000)
    journal.purge(30)
    expect(journalsIn(join(folder, 'logs'))).toHaveLength(2)
    fill('CCCC', now - 1000)
    journal.purge(30)
    expect(journalsIn(join(folder, 'logs')).map(({ code }) => code)).toEqual(['CCCC', 'BBBB'])
  })
})

it('[LOG-08] a journal that cannot be written does not stop the game', () => {
  const folder = temporary()
  // A file in place of the folder, since the tests may run as root.
  writeFileSync(join(folder, 'logs'), '')
  const table = lobby()
  const journal = new Journal(folder, 'info')
  journal.purge(30)
  table.events.log.mockImplementation(journal.open(table.state))
  table.game.admin({ do: 'start' })
  until(table, 'podium')
  expect(warned.mock.calls).toEqual([[expect.stringMatching(/^Journal: .*logs/)]])
})

it('[LOG-10] a restart goes on in the same file, another game has its own', () => {
  const table = written()
  table.game.admin({ do: 'start' })
  until(table, 'question')
  table.game.dispose()
  const before = table.lines().length
  const state = JSON.parse(JSON.stringify(table.state)) as GameState
  const log = new Journal(table.folder, 'info').open(state)
  const game = new Game(state, testLibrary(), defaultRules, { ...table.events, log })
  game.restore()
  expect(raw(table.folder)).toHaveLength(1)
  expect(table.lines()[before]).toMatchObject({ event: 'restarted', phase: 'question', cancelled: 1 })
  game.dispose()

  vi.advanceTimersByTime(1000)
  const other = Game.create('ABCD', table.state.settings)
  new Journal(table.folder, 'info').open(other)('created')
  expect(raw(table.folder)).toHaveLength(2)
  rmSync(table.folder, { recursive: true })
})

it('[CLAIM-17] the flags in the timeline of a game, then those of all the games', () => {
  const table = written({ nicks: ['Ana', 'Bob'] })
  expect(timeline(table.folder, '--flags')).toBe('')
  table.game.admin({ do: 'start' })
  const play = (ana: Choose) => {
    until(table, 'question')
    const { key } = table.state.current!
    ask(table, [0, ana, 1], [1, nothing, 1])
    return { key, text: (table.of('question').at(-1) as Any).text as string }
  }
  const first = play(typed('Istros'))
  for (const id of table.ids) table.game.flag(id)
  const second = play(nothing)
  table.game.admin({ do: 'flag' })

  const line = (event: string, fields: object) =>
    `${JSON.stringify({ at: '2026-12-28T20:05:00.000Z', game: 'EFGH', event, ...fields })}\n`
  const at = Date.UTC(2026, 11, 28, 20)
  writeFileSync(
    join(table.folder, 'logs', `2026-12-28-EFGH-${at}.jsonl`),
    line('question', { key: first.key, text: first.text }) +
      line('claimed', { player: 'Cleo', key: first.key, text: 'Volga' }),
  )

  const one = timeline(table.folder, table.state.code)
  expect(one).toMatch(new RegExp(`Ana +FLAGS the question ${first.key} \\("${first.text.replace('?', '\\?')}"\\), having answered "Istros"`))
  expect(one).toMatch(new RegExp(`Bob +FLAGS the question ${first.key} .*"\\)\\n`))
  expect(one).toMatch(new RegExp(`admin +FLAGS the question ${second.key} `))

  const all = timeline(table.folder, '--flags').split('\n')
  expect(all[0]).toBe(`3 x  ${first.key}  ${first.text}`)
  expect(all.slice(1, 4).toSorted()).toEqual([
    expect.stringMatching(/^ +ABCD {2}2026-12-30 20:\d\d:\d\d {2}Ana: "Istros"$/),
    expect.stringMatching(/^ +ABCD {2}2026-12-30 20:\d\d:\d\d {2}Bob$/),
    '      EFGH  2026-12-28 20:05:00  Cleo: "Volga"',
  ])
  expect(all[4]).toBe(`1 x  ${second.key}  ${second.text}`)
  expect(all[5]).toMatch(/ {2}admin$/)
  expect(all.slice(6)).toEqual([''])
})
