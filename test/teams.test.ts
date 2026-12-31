import { readFileSync } from 'node:fs'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MateView } from '../shared/messages.ts'
import type { Kind } from '../shared/types.ts'
import {
  ask,
  bool,
  chain,
  everyone,
  four,
  gain,
  give,
  guess,
  inOrder,
  lobby,
  members,
  nothing,
  pass,
  score,
  setScore,
  side,
  solved,
  song,
  started,
  taps,
  teamId,
  toRound,
  two,
  typed,
  until,
  view,
  words,
  type Choose,
} from './engine.ts'
import { links, testLibrary } from './helpers.ts'

const letters = (count: number) => [...'ABCDEFGHIJKLMNOP'].slice(0, count)
const range = (count: number, from = 0) => Array.from({ length: count }, (_, i) => from + i)
/** A started game with a single team, and nobody else. */
const team = (size: number, settings = {}) =>
  started({ nicks: letters(size), teams: { Reds: range(size) }, settings })

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

describe('forming teams', () => {
  it('[TEAM-02] a team name has 1 to 16 characters and is not already taken', () => {
    const table = lobby({ nicks: letters(8), settings: { teams: true } })
    const create = (i: number, name: string) => table.game.createTeam(table.ids[i]!, name)
    expect(create(0, 'x')).toBeNull()
    expect(create(1, 'y'.repeat(16))).toBeNull()
    expect(create(2, 'les bleus')).toBeNull()
    expect(create(3, 'z'.repeat(17))).toBe('team-invalid')
    expect(create(4, '')).toBe('team-invalid')
    expect(create(5, 'Les Bleus')).toBe('team-taken')
    expect(create(6, 'ZEBRES')).toBeNull()
    expect(create(7, 'Zèbres')).toBe('team-taken')
    const names = ['x', 'y'.repeat(16), 'les bleus', 'ZEBRES']
    expect(table.state.teams.map(({ name }) => name)).toEqual(names)
    expect(everyone(table, (t, i) => view(t, i).me.team?.name)).toEqual([
      'x',
      'y'.repeat(16),
      'les bleus',
      ...range(3).map(() => undefined),
      'ZEBRES',
      undefined,
    ])
  })

  it('[TEAM-03] a fifth member is accepted, a sixth one refused, for the admin too', () => {
    const table = lobby({ nicks: letters(7), teams: { Reds: range(4), Blues: [5, 6] } })
    const { game, ids } = table
    const reds = teamId(table, 'Reds')
    expect(game.moveTo(ids[4]!, reds)).toBeNull()
    expect(members(table, 'Reds')).toEqual(letters(5))
    expect(game.moveTo(ids[5]!, reds)).toBe('team-full')
    expect(game.admin({ do: 'move', player: ids[6]!, team: reds })).toBe('team-full')
    expect(members(table, 'Reds')).toEqual(letters(5))
    expect(members(table, 'Blues')).toEqual(['F', 'G'])
  })

  it('[TEAM-04] a member changes team in the lobby, and nobody does after the start', () => {
    const table = lobby({ nicks: letters(6), teams: { Reds: [0, 1, 2], Blues: [3, 4] } })
    const { game, ids, state } = table
    const [reds, blues] = [teamId(table, 'Reds'), teamId(table, 'Blues')]
    expect(game.moveTo(ids[2]!, blues)).toBeNull()
    expect(members(table, 'Reds')).toEqual(['A', 'B'])
    expect(members(table, 'Blues')).toEqual(['C', 'D', 'E'])

    game.admin({ do: 'start' })
    const frozen = () => [
      state.teams.map(({ id, name }) => [id, name]),
      state.players.map((player) => player.team),
    ]
    const before = structuredClone(frozen())
    const tryAll = () => {
      game.createTeam(ids[5]!, 'Greens')
      game.createTeam(ids[0]!, 'Greens')
      game.moveTo(ids[5]!, reds)
      game.moveTo(ids[0]!, blues)
      game.moveTo(ids[0]!, null)
      game.admin({ do: 'move', player: ids[5]!, team: reds })
      game.admin({ do: 'move', player: ids[0]!, team: blues })
      game.admin({ do: 'move', player: ids[0]!, team: null })
      expect(frozen()).toEqual(before)
    }
    for (const phase of ['intro', 'question', 'reveal', 'ranking']) {
      until(table, phase)
      tryAll()
    }
  })

  it('[TEAM-06] teams and lone players share one ranking', () => {
    const table = started({
      nicks: letters(12),
      teams: { Reds: range(5), Blues: range(5, 5), Alone: [10] },
    })
    ask(
      table,
      [0, two('Danube'), 2],
      [5, typed('Danube'), 2],
      [10, two('Danube'), 25],
      [11, four('Danube'), 2],
    )
    const { standings } = table.game.hostView()
    expect(standings.map(({ rank, name, score }) => [rank, name, score])).toEqual([
      [1, 'Blues', 225],
      [2, 'L', 150],
      [3, 'Reds', 75],
      [4, 'K', 50],
    ])
    expect(standings.map(({ team }) => team?.members ?? null)).toEqual([
      letters(10).slice(5),
      null,
      letters(5),
      null,
    ])
    expect(view(table, 10).me.team).toBeNull()
    const ranks = everyone(table, (t, i) => view(t, i).me.rank)
    expect(ranks).toEqual([3, 3, 3, 3, 3, 1, 1, 1, 1, 1, 4, 2])
  })

  it('[TEAM-07] ten teams have ten different pairs of colour and symbol', async () => {
    const nicks = letters(10)
    const table = lobby({ nicks, teams: Object.fromEntries(nicks.map((nick, i) => [nick, [i]])) })
    const Badge = await component('../web/src/lib/Badge.svelte')
    const pairs = table.game.hostView().teams!.map(({ badge }) => {
      const { body } = render(Badge, { props: { badge } })
      const [, colour] = /background: ?(#\w+)/.exec(body) ?? []
      const [, symbol] = /<path d="([^"]+)"/.exec(body) ?? []
      expect([colour, symbol]).not.toContain(undefined)
      return `${colour} ${symbol}`
    })
    expect(pairs).toHaveLength(10)
    expect(new Set(pairs).size).toBe(10)
  })
})

describe('the share of a team', () => {
  it('[TEAM-08] is its best answer when nobody is wrong', () => {
    const table = team(3)
    ask(table, [0, four('Danube'), 2], [1, nothing, 3])
    expect(everyone(table, gain)).toEqual([150, 150, 150])
    ask(table, [0, two('Danube'), 2], [1, typed('Danube'), 25])
    expect(everyone(table, gain)).toEqual([150, 150, 150])
    expect(score(table, 0)).toBe(300)
  })

  it('[TEAM-09] loses a quarter for each wrong answer', () => {
    const table = team(3)
    ask(table, [0, four('Danube'), 2], [1, four('Rhin'), 1])
    expect(gain(table, 0)).toBe(113)
    ask(table, [0, four('Danube'), 2], [1, four('Rhin'), 1], [2, four('Elbe'), 3])
    expect(gain(table, 0)).toBe(75)
  })

  it('[TEAM-10] is one quarter at least', () => {
    const four4 = team(4)
    for (const [seconds, points] of [[2, 38], [25, 25]] as const) {
      ask(
        four4,
        [0, four('Rhin'), 1],
        [1, four('Elbe'), 1],
        [2, four('Oder'), 1],
        [3, four('Danube'), seconds],
      )
      expect(gain(four4, 0)).toBe(points)
    }
    const five = team(5)
    ask(
      five,
      [0, typed('Danube'), 2],
      [1, four('Rhin'), 3],
      [2, four('Elbe'), 3],
      [3, four('Oder'), 3],
      [4, typed('Volga'), 3],
    )
    expect(gain(five, 0)).toBe(56)
  })

  it('[TEAM-11] is one single penalty when nobody is right, never below zero', () => {
    const table = team(3)
    const allWrong = () =>
      ask(table, [0, four('Rhin'), 1], [1, two('Rhin'), 2], [2, typed('Volga'), 3])
    setScore(table, 0, 100)
    allWrong()
    expect(score(table, 0)).toBe(75)
    setScore(table, 0, 10)
    allWrong()
    expect(score(table, 0)).toBe(0)
  })

  it('[TEAM-12] is rounded once, and a close answer is not a wrong one', () => {
    const table = team(3)
    ask(table, [0, typed('Danub'), 25], [1, four('Rhin'), 1])
    expect(gain(table, 0)).toBe(84)
    ask(table, [0, typed('Danub'), 25], [1, four('Rhin'), 1], [2, four('Elbe'), 1])
    expect(gain(table, 0)).toBe(56)
  })

  it('[TEAM-13] is lowered by wrong answers to four hints, without a loss', () => {
    const table = team(2, { kinds: ['hints'] })
    ask(table, [0, typed('Napoléon'), 1], [1, typed('César'), 2])
    expect(gain(table, 0)).toBe(75)
    ask(table, [0, typed('Alexandre'), 1], [1, typed('César'), 2])
    expect(gain(table, 0)).toBe(0)
    expect(score(table, 0)).toBe(75)
  })

  it('[TEAM-14] is doubled in the last round, and rounded once', () => {
    const table = team(4, { lastDouble: true })
    toRound(table, 1)
    ask(
      table,
      [0, four('Rhin'), 1],
      [1, four('Elbe'), 1],
      [2, four('Oder'), 1],
      [3, four('Danube'), 2],
    )
    expect(gain(table, 0)).toBe(75)
    ask(table, [0, four('Rhin'), 1])
    expect(gain(table, 0)).toBe(-50)
    expect(score(table, 0)).toBe(25)
  })

  it('[TEAM-15] is zero when the whole team is disconnected, which stays in the ranking', () => {
    const table = started({ nicks: ['A', 'B', 'Lone'], teams: { Reds: [0, 1] } })
    setScore(table, 0, 100)
    until(table, 'question')
    pass(table, 1)
    table.away.add(0).add(1)
    ask(table, [2, four('Danube'), 10])
    expect(gain(table, 0)).toBe(0)
    const { standings } = table.game.hostView()
    expect(standings.map(({ name, score, here }) => [name, score, here])).toEqual([
      ['Lone', expect.any(Number), true],
      ['Reds', 100, false],
    ])
  })
})

describe('who is last', () => {
  const settings = { rounds: 5, actions: true }
  /** Always several themes to choose from. */
  const library = testLibrary(60)
  /** What the ranking says to each phone. */
  const helped = (table: ReturnType<typeof started>) => {
    const { chooser, chosen } = table.state.themeChoice!
    return everyone(table, (t, i) => {
      const { me, freeAction } = view(t, i)
      return [chosen === null && me.side === chooser, freeAction]
    })
  }
  const toRanking = (table: ReturnType<typeof started>, ...scores: number[]) => {
    table.game.admin({ do: 'next' })
    until(table, 'intro')
    scores.forEach((points, i) => setScore(table, i, points))
    until(table, 'ranking')
  }
  const [no, yes] = [[false, false], [true, true]]
  /** Alone in the game: one chooses, but there is nobody to act against. */
  const chooses = [true, false]

  it('[TEAM-30] a team counts as one player', () => {
    const table = started({ nicks: ['A', 'B', 'Lou', 'Max'], teams: { Reds: [0, 1] }, settings, library })
    const ranking = (...scores: number[]) => {
      scores.forEach((points, i) => setScore(table, i, points))
      until(table, 'ranking')
    }
    ranking(300, 300, 200, 100)
    expect(helped(table)).toEqual([no, no, no, yes])
    until(table, 'intro')
    ranking(200, 200, 100, 300)
    expect(helped(table)).toEqual([no, no, yes, no])
    until(table, 'intro')
    ranking(100, 100, 200, 300)
    expect(helped(table)).toEqual([yes, yes, no, no])
  })

  it('[TEAM-31] the first of the ranking is never the last', () => {
    const table = started({ nicks: ['A', 'B', 'Lou', 'Max'], teams: { Reds: [0, 1] }, settings, library })
    ;[100, 100, 200, 300].forEach((points, i) => setScore(table, i, points))
    until(table, 'ranking')
    expect(helped(table)).toEqual([yes, yes, no, no])
    // The team is now the first one, and the only one there.
    table.away.add(2).add(3)
    toRanking(table, 400, 400, 200, 300)
    expect(helped(table)).toEqual([no, no, no, no])
    expect(table.state.themeChoice!.chooser).toBeNull()
    expect(table.state.themeChoice!.options).toContain(table.state.themeChoice!.chosen)
    // Somebody arrived since, behind it.
    const late = table.game.join('Late') as { id: string }
    table.ids.push(late.id)
    toRanking(table)
    expect(helped(table)).toEqual([no, no, no, no, no])
    // The second of the ranking is there alone.
    table.away.delete(3)
    table.away.add(0).add(1)
    toRanking(table)
    expect(helped(table)).toEqual([no, no, no, yes, no])
  })

  it('[TEAM-31] alone in the game, one chooses without being the last', () => {
    const player = started({ nicks: ['Ana'], settings })
    until(player, 'ranking')
    expect(helped(player)).toEqual([chooses])
    // Nobody gave it a free action that somebody arriving later would reveal.
    player.game.join('Late')
    expect(helped(player)).toEqual([chooses])
    const reds = team(2, settings)
    until(reds, 'ranking')
    expect(helped(reds)).toEqual([chooses, chooses])
  })
})

/** The real component, compiled for the server: what tells a team is only known there. */
async function component(path: string) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const { js } = compile(source, { generate: 'server' })
  const code = js.code.replaceAll(/'(svelte\/[^']+)'/g, (_, name: string) => {
    return `'${import.meta.resolve(name)}'`
  })
  const module = `data:text/javascript,${encodeURIComponent(code)}`
  return (await import(/* @vite-ignore */ module)).default
}

describe('what the team has answered', () => {
  const picks: Record<Kind, [Choose, Choose]> = {
    risk: [four('Rhin'), typed('Volga')],
    truefalse: [bool(true), bool(false)],
    hints: [typed('César'), typed('Napoléon')],
    estimate: [guess(12), guess(200)],
    timeline: [inOrder('Bee', 'Ant', 'Cat', 'Dog', 'Elk'), inOrder('Elk', 'Ant', 'Cat', 'Dog', 'Bee')],
    list: [taps('Ant', 'Rock'), taps('Bee')],
    pair: [side(), side(1)],
    chain: [chain(...links.slice(0, 6)), chain('', 'Paris', '', '', '', '')],
    sudoku: [solved, solved],
    letters: [words('Aaa', 'Bbb'), words('', 'Ccc')],
    // The choices of a blind test are drawn.
    picture: [typed('Big Ben'), typed('Eiffel')],
    flags: [() => ({ mode: 'four', choice: 1 }), () => ({ mode: 'four', choice: 2 })],
    music: [song('Someone', ''), () => ({ mode: 'four', choice: 2 })],
    film: [typed('Someone'), () => ({ mode: 'four', choice: 2 })],
    videogame: [typed('Someone'), () => ({ mode: 'four', choice: 2 })],
    year: [guess(1990), guess(1984)],
    witness: [four('Blue'), four('Red')],
    ladder: [four('Rhin'), four('Danube')],
  }
  it.each(Object.keys(picks) as Kind[])('[TEAM-19] in a round of %s', (kind) => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay', 'Gus'],
      teams: { Reds: [0, 1, 2, 3], Blues: [4, 5] },
      settings: { kinds: [kind] },
    })
    until(table, 'question')
    const [first, second] = picks[kind]
    const mates = () => everyone(table, (t, i) => view(t, i).mates)
    const none = [null, null, null, null, null, null, null]
    expect(mates()).toEqual(none)

    give(table, 0, first, 1)
    give(table, 1, nothing, 1)
    give(table, 4, second, 1)
    give(table, 6, second, 1)
    const told = (pick: Choose): MateView['answer'] =>
      ['timeline', 'list', 'chain', 'sudoku', 'letters'].includes(kind) ? null : pick(table)
    const ana = { nick: 'Ana', did: 'answered', answer: told(first) }
    const bob = { nick: 'Bob', did: 'passed', answer: null }
    const waiting = (nick: string) => ({ nick, did: 'waiting', answer: null })
    expect(mates()).toEqual([
      [bob, waiting('Cleo'), waiting('Dan')],
      [ana, waiting('Cleo'), waiting('Dan')],
      null,
      null,
      [waiting('Fay')],
      null,
      null,
    ])

    give(table, 2, second, 1)
    const cleo = { nick: 'Cleo', did: 'answered', answer: told(second) }
    expect(mates().slice(0, 4)).toEqual([
      [bob, cleo, waiting('Dan')],
      [ana, cleo, waiting('Dan')],
      [ana, bob, waiting('Dan')],
      null,
    ])
    table.game.admin({ do: 'next' })
    until(table, 'reveal')
    expect(mates()).toEqual(none)
  })
})
