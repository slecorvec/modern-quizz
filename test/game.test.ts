import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { defaultRules as rules } from '../shared/rules.ts'
import type { Answer, Settings } from '../shared/types.ts'
import { settings, testLibrary } from './helpers.ts'

const library = testLibrary()

function setup(over: Partial<Settings> = {}, nicks = ['Ana', 'Bob']) {
  const events = {
    changed: vi.fn(),
    progressed: vi.fn(),
    prepare: vi.fn(),
    save: vi.fn(),
    flagged: vi.fn(),
    accepted: vi.fn(),
    asked: vi.fn(),
  }
  const state = Game.create('ABCD', settings(over))
  const game = new Game(state, library, rules, events)
  const ids = nicks.map((nick) => {
    const joined = game.join(nick)
    if (typeof joined === 'string') throw new Error(joined)
    return joined.id
  })
  const table = { game, state, events, ids, away: new Set<string>() }
  return table
}
type Table = ReturnType<typeof setup>

/** Lets time pass while the phones that are not away keep in touch. */
function pass(table: Table, seconds: number) {
  const end = Date.now() + seconds * 1000
  while (Date.now() < end) {
    for (const id of table.ids) if (!table.away.has(id)) table.game.seen(id)
    vi.advanceTimersByTime(Math.min(250, end - Date.now()))
  }
}
function toQuestion(table: Table) {
  for (let i = 0; i < 400 && table.state.phase !== 'question'; i++) pass(table, 0.25)
  expect(table.state.phase).toBe('question')
}
const right = (table: Table): Answer => ({
  mode: 'four',
  choice: table.state.current!.deal!.choices.indexOf('Danube'),
})
const give = (table: Table, i: number, answer: Answer, seconds: number) =>
  table.game.answer(table.ids[i]!, table.state.current!.id, answer, seconds)
const score = (table: Table, i: number) =>
  table.state.players.find(({ id }) => id === table.ids[i])!.score

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

describe('joining', () => {
  it('refuses a nickname already taken, whatever the case and accents', () => {
    const { game } = setup({}, ['Zoé'])
    expect(game.join('zoe')).toBe('nick-taken')
    expect(game.join(' Z O E ')).toBe('nick-taken')
    expect(game.join('   ')).toBe('nick-invalid')
    expect(game.join('x'.repeat(17))).toBe('nick-invalid')
    expect(game.join('Zoé2')).toHaveProperty('key')
  })

  it('finds a player again by key or recovery code', () => {
    const { game, state } = setup()
    const { key, recovery, id } = state.players[0]!
    expect(game.byKey(key)?.id).toBe(id)
    expect(game.byRecovery(recovery.toLowerCase())?.id).toBe(id)
    expect(game.byKey('nope')).toBeUndefined()
  })

  it('lets a latecomer play from the next question, from zero', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    const late = table.game.join('Late') as { id: string }
    table.ids.push(late.id)
    expect(table.game.playerView(late.id)!.playing).toBe(false)
    give(table, 0, right(table), 1)
    give(table, 1, right(table), 1)
    expect(table.state.phase).toBe('reveal')
    pass(table, rules.phases.reveal)
    toQuestion(table)
    expect(table.game.playerView(late.id)!.playing).toBe(true)
  })
})

describe('a question', () => {
  it('goes through its phases with the right durations', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    expect(table.state.phase).toBe('intro')
    table.ids.forEach((id) => table.game.markReady(id, table.state.current!.id))
    pass(table, rules.phases.intro)
    expect(table.state.phase).toBe('reading')
    pass(table, rules.phases.reading)
    expect(table.state.phase).toBe('question')
    pass(table, rules.kinds.risk.limit)
    expect(table.state.phase).toBe('holding')
    pass(table, rules.network.grace)
    expect(table.state.phase).toBe('reveal')
  })

  it('does not wait more than three seconds for a phone that is not ready', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    pass(table, rules.phases.intro)
    expect(table.state.phase).toBe('loading')
    pass(table, rules.network.readyWait)
    expect(table.state.phase).toBe('reading')
  })

  it('ends as soon as everybody has answered or passed', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    pass(table, 1)
    give(table, 0, right(table), 1)
    expect(table.state.phase).toBe('question')
    give(table, 1, { mode: 'pass' }, 1)
    expect(table.state.phase).toBe('reveal')
    expect(score(table, 0)).toBe(150)
    expect(score(table, 1)).toBe(0)
  })

  it('does not wait for a phone that has left, but holds the reveal for its answer', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    pass(table, 1)
    table.away.add(table.ids[1]!)
    give(table, 0, right(table), 1)
    pass(table, rules.network.droppedAfter - 1)
    expect(table.state.phase).toBe('question')
    pass(table, 1.5)
    expect(table.state.phase).toBe('holding')
    give(table, 1, right(table), 4)
    expect(table.state.phase).toBe('reveal')
    expect(score(table, 1)).toBeGreaterThan(100)

    // Gone for good: nobody is held back at the next question.
    pass(table, rules.phases.reveal)
    toQuestion(table)
    give(table, 0, right(table), 0)
    expect(table.state.phase).toBe('reveal')
  })

  it('counts an answer once', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    give(table, 0, { mode: 'pass' }, 0)
    give(table, 0, right(table), 0)
    give(table, 1, right(table), 0)
    expect(score(table, 0)).toBe(0)
  })

  it('refuses an answer the question does not offer', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    const { two } = table.state.current!.deal!
    const other = [0, 1, 2, 3].find((i) => !two.includes(i))!
    give(table, 0, { mode: 'two', choice: other }, 0)
    give(table, 0, { mode: 'bool', value: true }, 0)
    give(table, 0, { mode: 'four', choice: 9 }, 0)
    expect(table.state.current!.answers).toEqual({})
  })
})

describe('response time', () => {
  const answerAfter = (elapsed: number, claimed: number) => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    table.state.current!.openAt = Date.now() - elapsed * 1000
    give(table, 0, right(table), claimed)
    return table.state.current!.answers[table.ids[0]!]?.seconds
  }
  it('believes the phone within the grace period', () => {
    expect(answerAfter(6, 4)).toBe(4)
    expect(answerAfter(6, 3)).toBe(3)
  })
  it('uses the nearest possible value beyond', () => {
    expect(answerAfter(10, 0)).toBe(7)
    expect(answerAfter(2, 9)).toBe(2)
    expect(answerAfter(2, -5)).toBe(0)
  })
  it('refuses what comes after the limit', () => {
    expect(answerAfter(27, 26)).toBeUndefined()
    expect(answerAfter(29, 24)).toBeUndefined()
    expect(answerAfter(27, 24.5)).toBe(24.5)
  })
})

describe('what the screens receive', () => {
  it('never holds the answer before the reveal', () => {
    for (const kind of ['risk', 'truefalse', 'hints'] as const) {
      const table = setup({ kinds: [kind] })
      table.game.admin({ do: 'start' })
      while (table.state.phase !== 'reveal') {
        const view = table.game.playerView(table.ids[0]!)!
        const host = table.game.hostView()
        for (const screen of [view, host]) expect(screen.solution).toBeNull()
        if (kind === 'hints') expect(JSON.stringify([view, host])).not.toContain('Napol')
        // The main screen would give the free answer away.
        if (kind === 'risk') expect(JSON.stringify(host)).not.toContain('Danube')
        pass(table, 1)
      }
      for (const [question] of table.events.prepare.mock.calls) {
        expect(question).not.toHaveProperty('answer')
        expect(question).not.toHaveProperty('wrong')
        expect(question).not.toHaveProperty('accept')
      }
      expect(table.game.hostView().solution).not.toBeNull()
      table.game.dispose()
    }
  })

  it('spreads the answers at the reveal', () => {
    const table = setup({}, ['A', 'B', 'C', 'D', 'E'])
    table.game.admin({ do: 'start' })
    toQuestion(table)
    give(table, 0, right(table), 1)
    give(table, 1, { mode: 'typed', text: 'Volga' }, 1)
    give(table, 2, { mode: 'typed', text: 'la VOLGA' }, 1)
    give(table, 3, { mode: 'typed', text: 'danube' }, 1)
    give(table, 4, { mode: 'pass' }, 1)
    const { spread } = table.game.hostView()
    expect(spread!.choices.find(({ right }) => right)).toMatchObject({ label: 'Danube', count: 1 })
    expect(spread!.typed).toEqual([
      { text: 'Volga', count: 2, right: false },
      { text: 'danube', count: 1, right: true },
    ])
    expect(spread!.silent).toBe(1)
  })
})

describe('admin', () => {
  it('pauses a question without counting the time, then counts down', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    pass(table, 5)
    table.game.admin({ do: 'pause' })
    pass(table, 60)
    expect(table.state.phase).toBe('question')
    table.game.admin({ do: 'resume' })
    expect(table.state.paused!.resumeAt).toBe(Date.now() + 3000)
    pass(table, 3)
    expect(table.state.paused).toBeNull()
    pass(table, 1)
    give(table, 0, right(table), 6)
    expect(table.state.current!.answers[table.ids[0]!]!.seconds).toBeCloseTo(6, 1)
    pass(table, 18.5)
    expect(table.state.phase).toBe('question')
    pass(table, 1)
    expect(table.state.phase).not.toBe('question')
  })

  it('survives a pause during the countdown', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    pass(table, 5)
    const left = table.state.endsAt! - Date.now()
    table.game.admin({ do: 'pause' })
    pass(table, 10)
    table.game.admin({ do: 'resume' })
    pass(table, 1)
    table.game.admin({ do: 'pause' })
    pass(table, 10)
    table.game.admin({ do: 'resume' })
    pass(table, 3)
    expect(table.state.paused).toBeNull()
    expect(table.state.endsAt! - Date.now()).toBe(left)
  })

  it('keeps an answer that was on its way when the pause came', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    pass(table, 5)
    table.game.admin({ do: 'pause' })
    pass(table, 1)
    give(table, 0, right(table), 4.8)
    expect(table.state.current!.answers[table.ids[0]!]!.seconds).toBe(4.8)
  })

  it('holds the reveal while paused', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    table.game.admin({ do: 'next' })
    expect(table.state.phase).toBe('reveal')
    table.game.admin({ do: 'pause' })
    pass(table, 60)
    expect(table.state.phase).toBe('reveal')
    table.game.admin({ do: 'resume' })
    pass(table, rules.phases.reveal)
    expect(table.state.phase).not.toBe('reveal')
  })

  it('skips a question without points, even once revealed', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    const first = table.state.current!.key
    give(table, 0, right(table), 0)
    table.game.admin({ do: 'skip' })
    expect(table.state.current!.key).not.toBe(first)
    expect(score(table, 0)).toBe(0)
    toQuestion(table)
    give(table, 0, right(table), 0)
    give(table, 1, right(table), 0)
    expect(score(table, 0)).toBe(150)
    table.game.admin({ do: 'skip' })
    expect(score(table, 0)).toBe(0)
    expect(table.state.round!.index).toBe(2)
  })

  it('flags the last revealed question, also during the next one', () => {
    const table = setup()
    table.game.admin({ do: 'flag' })
    expect(table.events.flagged).not.toHaveBeenCalled()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    const { key } = table.state.current!
    table.game.admin({ do: 'next' })
    pass(table, rules.phases.reveal)
    toQuestion(table)
    table.game.admin({ do: 'flag' })
    table.game.admin({ do: 'flag' })
    expect(table.events.flagged.mock.calls).toEqual([[key, undefined]])
    expect(table.game.hostView().flag!.done).toBe(true)
  })

  it('adjusts, renames and removes a player', () => {
    const table = setup()
    const [ana, bob] = table.ids as [string, string]
    table.game.admin({ do: 'adjust', player: ana, by: 40 })
    table.game.admin({ do: 'adjust', player: bob, by: -40 })
    expect([score(table, 0), score(table, 1)]).toEqual([40, 0])
    expect(table.game.admin({ do: 'rename', player: bob, nick: 'ANA' })).toBe('nick-taken')
    expect(table.game.admin({ do: 'rename', player: bob, nick: 'Bobby' })).toBeNull()
    table.game.admin({ do: 'remove', player: ana })
    expect(table.game.playerView(ana)).toBeNull()
    expect(table.state.players.map(({ nick }) => nick)).toEqual(['Bobby'])
  })
})

describe('"I was right"', () => {
  it('corrects everybody who typed the same thing', () => {
    const table = setup({}, ['A', 'B', 'C'])
    table.game.admin({ do: 'start' })
    toQuestion(table)
    give(table, 0, { mode: 'typed', text: 'Istros' }, 0)
    give(table, 1, { mode: 'typed', text: 'istros' }, 0)
    give(table, 2, { mode: 'typed', text: 'Volga' }, 0)
    expect(table.game.playerView(table.ids[0]!)!.result!.claim).toBe('possible')
    table.game.claim(table.ids[0]!)
    table.game.claim(table.ids[0]!)
    table.game.claim(table.ids[2]!)
    const { claims } = table.game.hostView()
    expect(claims.map(({ text }) => text)).toEqual(['Istros', 'Volga'])
    table.game.admin({ do: 'claim', id: claims[0]!.id, accept: true })
    table.game.admin({ do: 'claim', id: claims[1]!.id, accept: false })
    expect([0, 1, 2].map((i) => score(table, i))).toEqual([225, 225, 0])
    expect(table.events.accepted).toHaveBeenCalledOnce()
    expect(table.game.hostView().claims).toEqual([])
  })

  it('still works on the podium', () => {
    const table = setup({ rounds: 1 })
    table.game.admin({ do: 'start' })
    while (table.state.phase !== 'podium') {
      toQuestion(table)
      give(table, 0, { mode: 'typed', text: 'Istros' }, 0)
      give(table, 1, { mode: 'pass' }, 0)
      table.game.claim(table.ids[0]!)
      while (table.state.phase === 'reveal') pass(table, 1)
    }
    const { claims } = table.game.hostView()
    expect(claims).toHaveLength(8)
    table.game.admin({ do: 'claim', id: claims.at(-1)!.id, accept: true })
    expect(score(table, 0)).toBe(225)
  })
})

describe('rounds', () => {
  const play = (table: Table, each: () => void) => {
    table.game.admin({ do: 'start' })
    for (let i = 0; i < 4000 && table.state.phase !== 'podium'; i++) {
      if (table.state.phase === 'question') each()
      pass(table, 0.25)
    }
    expect(table.state.phase).toBe('podium')
  }

  it('never asks a question twice, nor the same theme twice in a row', () => {
    const table = setup({ rounds: 6, kinds: ['risk', 'truefalse', 'hints'] })
    const themes: string[] = []
    play(table, () => {
      const { theme } = table.state.round!
      if (themes.length <= table.state.roundIndex) themes.push(theme)
      give(table, 0, { mode: 'pass' }, 0)
      give(table, 1, { mode: 'pass' }, 0)
    })
    const keys = table.state.history.map(({ key }) => key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(themes).toHaveLength(6)
    themes.forEach((theme, i) => expect(theme).not.toBe(themes[i - 1]))
  })

  it('doubles the last round, gains and losses', () => {
    const table = setup({ kinds: ['truefalse'], lastDouble: true })
    table.game.admin({ do: 'start' })
    while (table.state.roundIndex < 1) pass(table, 1)
    table.game.admin({ do: 'adjust', player: table.ids[1]!, by: 100 })
    toQuestion(table)
    const before = score(table, 0)
    give(table, 0, { mode: 'bool', value: true }, 0)
    give(table, 1, { mode: 'bool', value: false }, 0)
    expect(score(table, 0) - before).toBe(150)
    expect(score(table, 1)).toBe(50)
  })

  it('lets the last player choose the theme, or draws it after ten seconds', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    table.game.admin({ do: 'adjust', player: table.ids[0]!, by: 10 })
    while (table.state.phase !== 'ranking') pass(table, 1)
    const choice = table.state.themeChoice!
    expect(choice.chooser).toBe(table.ids[1])
    expect(choice.options).not.toContain(table.state.round!.theme)
    table.game.chooseTheme(table.ids[0]!, choice.options[0]!)
    expect(choice.chosen).toBeNull()
    table.game.chooseTheme(table.ids[1]!, 'unknown')
    expect(choice.chosen).toBeNull()
    table.game.chooseTheme(table.ids[1]!, choice.options[1]!)
    while ((table.state.phase as string) !== 'intro') pass(table, 1)
    expect(table.state.round!.theme).toBe(choice.options[1])
  })

  it('shortens a round rather than repeating a question', () => {
    const table = setup({ kinds: ['truefalse'], themes: ['small'], rounds: 3 })
    let asked = 0
    play(table, () => {
      asked++
      give(table, 0, { mode: 'pass' }, 0)
      give(table, 1, { mode: 'pass' }, 0)
    })
    expect(asked).toBe(1)
  })

  it('separates equal scores by the average time of right answers', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    pass(table, 2)
    give(table, 0, right(table), 1.5)
    give(table, 1, right(table), 1)
    expect(score(table, 0)).toBe(score(table, 1))
    expect(table.game.hostView().standings.map(({ nick }) => nick)).toEqual(['Bob', 'Ana'])
  })

  it('pauses by itself when nobody is connected', () => {
    const table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    table.ids.forEach((id) => table.away.add(id))
    pass(table, 60)
    expect(table.state.paused?.auto).toBe(true)
  })
})

describe('server restart', () => {
  const restart = (table: Table): Table => {
    table.game.dispose()
    const state = JSON.parse(JSON.stringify(table.state)) as GameState
    const game = new Game(state, library, rules, table.events)
    game.restore()
    return { ...table, game, state }
  }

  it('keeps the scores, cancels the running question and waits for the admin', () => {
    let table = setup()
    table.game.admin({ do: 'start' })
    toQuestion(table)
    give(table, 0, right(table), 0)
    give(table, 1, right(table), 0)
    pass(table, rules.phases.reveal)
    toQuestion(table)
    const { key } = table.state.current!
    table = restart(table)
    expect(score(table, 0)).toBe(150)
    expect(table.state.paused).not.toBeNull()
    expect(table.state.current!.key).not.toBe(key)
    pass(table, 60)
    expect(table.state.paused).not.toBeNull()
    table.game.admin({ do: 'resume' })
    toQuestion(table)
    expect(table.state.round!.index).toBe(2)
  })

  it('keeps the players of the lobby', () => {
    const table = restart(setup())
    expect(table.state.phase).toBe('lobby')
    expect(table.state.players).toHaveLength(2)
  })

  it.each(['intro', 'question', 'reveal'])('survives a question removed in phase %s', (phase) => {
    let table = setup({ rounds: 1 })
    table.game.admin({ do: 'start' })
    while (table.state.phase !== phase) pass(table, 0.5)
    const gone = new Set([table.state.history.at(-1)?.key, table.state.current?.key])
    table.game.dispose()
    const state = JSON.parse(JSON.stringify(table.state)) as GameState
    const [pack] = library.packs
    const less = new Library(library.themes, [
      { ...pack!, questions: { fr: pack!.questions['fr']!.filter(({ key }) => !gone.has(key)) } },
    ])
    table = { ...table, state, game: new Game(state, less, rules, table.events) }
    table.game.restore()
    table.game.views().host()
    table.game.admin({ do: 'resume' })
    for (let i = 0; i < 4000 && table.state.phase !== 'podium'; i++) {
      table.game.views().host()
      if (table.state.current) expect(gone.has(table.state.current.key)).toBe(false)
      pass(table, 0.5)
    }
    expect(table.state.phase).toBe('podium')
  })

  it.each(['intro', 'reveal', 'ranking', 'podium'])('comes back in phase %s', (phase) => {
    let table = setup()
    table.game.admin({ do: 'start' })
    for (let i = 0; i < 2000 && table.state.phase !== phase; i++) pass(table, 0.5)
    table = restart(table)
    expect(table.state.phase).toBe(phase)
    if (phase === 'podium') return
    table.game.admin({ do: 'resume' })
    for (let i = 0; i < 4000 && (table.state.phase as string) !== 'podium'; i++) pass(table, 0.5)
    expect(table.state.phase).toBe('podium')
  })
})
