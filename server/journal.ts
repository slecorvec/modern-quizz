import { appendFileSync, createReadStream, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Standing } from '../shared/messages.ts'
import { potShare } from '../shared/pot.ts'
import type { Rules } from '../shared/rules.ts'
import { pointsOf, type Deal } from '../shared/scoring.ts'
import type { Answer, Playable, Verdict } from '../shared/types.ts'
import type { GameState } from './game.ts'

export const logLevels = ['off', 'info', 'debug'] as const
export type LogLevel = (typeof logLevels)[number]
export type Fields = Record<string, unknown>
export type Log = (event: string, fields?: Fields, level?: Exclude<LogLevel, 'off'>) => void

export interface Line extends Fields {
  at: string
  game: string
  event: string
}

/**
 * The main steps, printed too, and what is printed of them. Docker keeps what is printed for as long as
 * it likes: no nickname, no team name, no answer, nor anything else that somebody typed.
 */
const printed: Record<string, string[]> = {
  created: [],
  restarted: ['phase'],
  started: ['plan'],
  round: ['round', 'kind', 'theme'],
  interlude: ['name', 'round'],
  question: ['question', 'difficulty'],
  reveal: ['question'],
  cancelled: ['question'],
  paused: ['auto'],
  resumed: [],
  podium: [],
  closed: [],
  deleted: [],
  full: [],
}

const day = 86_400_000
const megabyte = 1024 * 1024
const name = /^\d{4}-\d\d-\d\d-([A-Z]{4})-(\d+)\.jsonl$/

/** What would act on a terminal, reverse a line or cut it. */
const unsafe = /[\p{C}\u2028\u2029]/gu
/** JSON on one line, safe to print as it is, and still the same once read. */
const encode = (value: unknown) =>
  JSON.stringify(value).replace(unsafe, (found) =>
    found
      .split('')
      .map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`)
      .join(''),
  )
export const printable = (text: string) => text.replace(unsafe, ' ')

/** What happens in the games: one file for each, one line of JSON for each event. */
export class Journal {
  readonly folder: string
  private readonly level: LogLevel
  private readonly limits: { file: number; all: number }
  private warned = false
  /** Written since the last look at the size of the whole. */
  private lately = 0

  constructor(
    dataFolder: string,
    level: LogLevel,
    limits = { file: 80 * megabyte, all: 500 * megabyte },
  ) {
    this.folder = join(dataFolder, 'logs')
    this.level = level
    this.limits = limits
  }

  /** The same file for the same game after a restart, another one for a later game of that code. */
  open({ code, createdAt }: { code: string; createdAt: number }): Log {
    if (this.level === 'off') return () => {}
    const date = new Date(createdAt).toISOString().slice(0, 10)
    const path = join(this.folder, `${date}-${code}-${createdAt}.jsonl`)
    let size = 0
    this.attempt(() => (size = statSync(path, { throwIfNoEntry: false })?.size ?? 0))
    const write = (event: string, fields: Fields) => {
      const text = `${encode({ at: new Date().toISOString(), game: code, event, ...fields })}\n`
      this.attempt(() => {
        if (size === 0) mkdirSync(this.folder, { recursive: true })
        appendFileSync(path, text)
        size += Buffer.byteLength(text)
        this.lately += Buffer.byteLength(text)
      })
      if (this.lately > this.limits.all / 20) this.purge()
      const shown = printed[event]
      if (!shown) return
      const values = Object.fromEntries(shown.map((field) => [field, fields[field]]))
      console.log(`Game ${code}: ${event}${shown.length > 0 ? ` ${encode(values)}` : ''}`)
    }
    return (event, fields = {}, level = 'info') => {
      if (level === 'debug' && this.level !== 'debug') return
      if (size >= this.limits.file) return
      write(event, fields)
      if (size >= this.limits.file) write('full', {})
    }
  }

  /** Deletes the journals that nothing was written in for that long, then the oldest ones in excess. */
  purge(days = Infinity) {
    this.lately = 0
    this.attempt(() => {
      let all = 0
      const files = journalsIn(this.folder)
        .map(({ path }) => ({ path, ...statSync(path) }))
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
      for (const { path, mtimeMs, size } of files) {
        all += size
        if (mtimeMs < Date.now() - days * day || all > this.limits.all) rmSync(path)
      }
    })
  }

  /** A full disk or a folder without rights must not stop a game. */
  private attempt(action: () => void) {
    try {
      action()
    } catch (error) {
      if (!this.warned) console.error(`Journal: ${(error as Error).message}`)
      this.warned = true
    }
  }
}

/** The most recent game first. */
export function journalsIn(folder: string) {
  if (!statSync(folder, { throwIfNoEntry: false })) return []
  return readdirSync(folder)
    .flatMap((file) => {
      const [, code, createdAt] = name.exec(file) ?? []
      return code ? [{ path: join(folder, file), code, createdAt: Number(createdAt) }] : []
    })
    .sort((a, b) => b.createdAt - a.createdAt)
}

/** Line by line: the command shares the little memory of the container with the running games. */
export async function* readJournal(path: string): AsyncGenerator<Line> {
  for await (const text of createInterface({ input: createReadStream(path) })) {
    let line: Line
    try {
      line = JSON.parse(text) as Line
    } catch {
      // Cut by a power failure.
      continue
    }
    yield line
  }
}

/** An answer as the player saw it: labels rather than positions. */
export function inClear(answer: Answer | null | undefined, deal: Deal | null | undefined) {
  if (!answer) return null
  const label = (i: number) => deal?.choices[i] ?? i
  switch (answer.mode) {
    case 'pass':
      return null
    case 'stop':
      // Not a text: a choice could be the same word.
      return { stop: true }
    case 'two':
    case 'four':
      return label(answer.choice)
    case 'typed':
      return answer.text
    case 'song':
      return { artist: answer.artist, title: answer.title }
    case 'order':
      return answer.order.map(label)
    case 'picks':
      return answer.picks.map(label)
    case 'chain':
      return answer.texts
    case 'grid':
      return answer.cells.join('')
    case 'words':
      return answer.words
    case 'mini':
      return answer.play
    default:
      return answer.value
  }
}

const isRight = (verdict: Verdict) => verdict === 'right' || verdict === 'close'

export const ranking = (standings: Standing[]) =>
  standings.map(({ rank, id, name, score }) => ({ rank, id, name, score }))

/** The question just revealed: each player, then each side. `moved`: what the actions brought to it. */
export function revealed(
  rules: Rules,
  { history, teams, players, round }: GameState,
  question: Playable,
  moved: (side: string) => number,
): Fields {
  const { id, key, kind, double, deal, participants, outcomes, gains, finals, actions, words, duel, tokens, pot } =
    history.at(-1)!
  const playerOf = (one: string | null) => players.find((player) => player.id === one)
  const teamOf = (one: string | null | undefined) => teams.find((team) => team.id === one)
  const nameOf = (one: string | null) => playerOf(one)?.nick ?? teamOf(one)?.name ?? null
  return {
    question: id,
    key,
    double,
    ...(pot !== undefined && { pot: { sides: pot, points: pot && potShare(rules, pot) } }),
    players: participants.flatMap((one) => {
      const player = playerOf(one)
      if (!player) return []
      const outcome = outcomes[one]
      const factor = double ? 2 : 1
      const boost = tokens?.includes(player.team ?? one) ? rules.tokens.gain : 1
      return {
        id: one,
        player: player.nick,
        team: teamOf(player.team)?.name,
        answer: inClear(outcome?.answer, deal),
        verdict: outcome?.verdict ?? 'none',
        seconds: outcome?.seconds,
        // What this answer is worth alone; on a ladder and in a duel, only the side has points. Words have
        // their own.
        ...(outcome &&
          kind !== 'ladder' &&
          kind !== 'duel' &&
          !words && {
            points:
              pot !== undefined && isRight(outcome.verdict)
                ? potShare(rules, Math.max(1, pot), boost)
                : pointsOf(rules, question, [outcome], factor, deal ?? undefined, boost).points,
          }),
      }
    }),
    sides: [...teams, ...players.filter(({ team }) => !team)].map((side) => {
      const { points = 0, bonus = 0, delta = 0 } = gains[side.id] ?? {}
      const climb = round?.climbs?.[side.id]
      return {
        id: side.id,
        name: nameOf(side.id),
        ...(finals && side.id in finals && { decided: inClear(finals[side.id], deal) }),
        ...(finals && climb && { level: climb.level, left: climb.left }),
        ...(tokens?.includes(side.id) && { token: true }),
        points,
        bonus,
        moved: moved(side.id),
        change: delta + moved(side.id),
        score: side.score,
      }
    }),
    ...(duel && {
      duel: {
        challenger: nameOf(duel.challenger),
        opponent: nameOf(duel.opponent),
        winner: nameOf(duel.winner),
        doubled: duel.doubled?.map(nameOf),
        returned: duel.returned?.map(({ team }) => nameOf(team)),
      },
    }),
    actions: actions?.map((action) => ({
      ...action,
      team: nameOf(action.team),
      target: nameOf(action.target),
    })),
  }
}
