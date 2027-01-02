import type {
  ActionView,
  Award,
  Mate,
  Named,
  PlayerRecap,
  Recap,
  Remarkable,
  Standing,
} from '../shared/messages.ts'
import { rightLabel } from '../shared/scoring.ts'
import type { Kind, Playable } from '../shared/types.ts'
import { duelsOf } from './duel.ts'
import type { GameState } from './game.ts'
import { tokenOn } from './tokens.ts'

type Asked = GameState['history'][number]
/** A question of a round: a mini-game says nothing of what a player knows, and a duel has its own stakes. */
type Quiz = Asked & { kind: Kind }
type Player = GameState['players'][number]

/** What the main screen shows, and what each phone does. */
export interface Summary {
  /** Null when no question counts. */
  game: Recap | null
  players: Map<string, PlayerRecap>
}

interface Source {
  /** Undefined once the question has left the packs. */
  find: (key: string) => Playable | undefined
  actions: (asked: Asked) => ActionView[]
}

/** Every answer scores a part there: nothing is simply right or wrong. */
const parts: Kind[] = ['estimate', 'year', 'timeline', 'list', 'chain', 'sudoku', 'letters']
/** One takes the time to think, or to write several answers: their times are compared with no other. */
const untimed: Kind[] = ['ladder', 'letters', 'chain']
const sure = ({ kind }: Quiz) => !parts.includes(kind)
/** Cancelled, or without any phone: such a question leaves no trace. */
export const counts = ({ outcomes }: Asked) => Object.keys(outcomes).length > 0
const isRight = (verdict: string) => verdict === 'right' || verdict === 'close'

const least = { fastest: 3, accurate: 5, streak: 3, comeback: 2, kind: 3, questions: 3 }
/** Beyond, nobody stands out. */
const mostWinners = 3
const mostLines = 6
const mostTeams = 4

/** What a player did in the whole game. */
interface Tally {
  player: Player
  right: number
  partial: number
  missed: number
  silent: number
  /** Of the right answers, those of the untimed rounds left out: how many, and their average time. */
  timed: number
  average: number | null
  /** Sure rounds only. */
  given: number
  sureRight: number
  streak: number
  counted: number
  kinds: Map<Kind, { asked: number; won: number }>
  bestQuestion: PlayerRecap['bestQuestion']
}

/** The first of a ranking and those equal to them. `compare`: negative when the first is better. */
function winners<T>(list: T[], compare: (a: T, b: T) => number): T[] {
  const [first, ...others] = list.toSorted(compare)
  if (first === undefined) return []
  const equal = [first, ...others.filter((other) => compare(first, other) === 0)]
  return equal.length <= mostWinners ? equal : []
}

/** As it is shown: two equal results on the screen are equal. */
const tenth = (seconds: number) => Math.round(seconds * 10) / 10
const percent = (share: number) => Math.round(share * 100) / 100

/** Did the answer of this player bring its points to their side? In a vote, all those for it did. */
function counted({ gains, outcomes }: Asked, side: string, player: string): boolean {
  const gain = gains[side]
  if (gain?.by !== undefined) return [gain.by].flat().includes(player)
  if (!gain || gain.seconds === null) return false
  // Saved before the recap: found by its time.
  const by = Object.keys(outcomes).find((id) => {
    const { side: own, verdict, seconds } = outcomes[id]!
    return own === side && isRight(verdict) && seconds === gain.seconds
  })
  return by === player
}

function tally(player: Player, history: Quiz[], { find }: Source): Tally {
  const side = player.team ?? player.id
  const kinds: Tally['kinds'] = new Map()
  const times: number[] = []
  const sum = { right: 0, partial: 0, missed: 0, silent: 0, given: 0, sureRight: 0, counted: 0 }
  let run = 0
  let streak = 0
  let bestQuestion: Tally['bestQuestion'] = null
  for (const asked of history) {
    if (!asked.participants.includes(player.id)) continue
    const outcome = asked.outcomes[player.id]
    const verdict = outcome?.verdict ?? 'none'
    const right = isRight(verdict)
    if (right) sum.right++
    else if (verdict === 'partial') sum.partial++
    else if (verdict === 'wrong') sum.missed++
    else sum.silent++
    if (right && !untimed.includes(asked.kind)) times.push(outcome!.seconds)
    if (sure(asked)) {
      if (verdict !== 'none') sum.given++
      if (right) sum.sureRight++
      run = right ? run + 1 : 0
      streak = Math.max(streak, run)
    }
    // Of round: a question that one welcomes is its own.
    const round = asked.host ?? asked.kind
    const kind = kinds.get(round) ?? { asked: 0, won: 0 }
    kinds.set(round, {
      asked: kind.asked + 1,
      won: kind.won + (right ? 1 : verdict === 'partial' ? 0.5 : 0),
    })
    if (!counted(asked, side, player.id)) continue
    sum.counted++
    const { points } = asked.gains[side]!
    // In a team, the points of "categories" come from several members.
    const joint = asked.kind === 'ladder' || (asked.kind === 'letters' && player.team !== null)
    const question = joint ? undefined : find(asked.key)
    if (question && points > (bestQuestion?.points ?? 0)) {
      bestQuestion = { text: textOf(question), points }
    }
  }
  const average = times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : null
  return { player, ...sum, timed: times.length, average, streak, kinds, bestQuestion }
}

function bestKind({ kinds }: Tally): Kind | null {
  const known = [...kinds].filter(([, { asked, won }]) => asked >= least.kind && won > 0)
  known.sort(([, a], [, b]) => b.won / b.asked - a.won / a.asked || b.asked - a.asked)
  return known[0]?.[0] ?? null
}

/** The questions of "four hints" often have the same text: their clearest hint tells them apart. */
const textOf = (question: Playable) =>
  question.type === 'hints' ? (question.hints.at(-1) ?? question.text) : question.text

/** The best performing member first; none when nobody stands out. */
function bestOf(members: Tally[]): Tally[] {
  if (members.length < 2 || members.every(({ right, counted }) => right + counted === 0)) return []
  const time = ({ average }: Tally) => tenth(average ?? Infinity)
  const best = winners(members, (a, b) => {
    const [x, y] = [time(a), time(b)]
    return b.right - a.right || b.counted - a.counted || (x === y ? 0 : x - y)
  })
  return best.length < members.length ? best : []
}

function extremes(history: Quiz[], { find }: Source): Pick<Recap, 'hardest' | 'easiest'> {
  const known = history.filter(sure).flatMap((asked) => {
    const question = find(asked.key)
    if (!question || !('answer' in question)) return []
    const all = Object.values(asked.outcomes)
    const found = all.filter(({ verdict }) => isRight(verdict)).length
    const answer = rightLabel(question)
    if (typeof answer === 'number') return []
    return [{ text: textOf(question), answer, found, asked: all.length }]
  })
  const share = ({ found, asked }: Remarkable) => found / asked
  const [hardest] = known.toSorted((a, b) => share(a) - share(b) || b.asked - a.asked)
  const [easiest] = known.toSorted((a, b) => share(b) - share(a) || b.asked - a.asked)
  if (known.length < least.questions || share(hardest!) === share(easiest!)) {
    return { hardest: null, easiest: null }
  }
  return { hardest: hardest!, easiest: easiest! }
}

export function summarise(state: GameState, standings: Standing[], source: Source): Summary {
  const all = state.history.filter(counts)
  const history = all.filter((asked): asked is Quiz => asked.kind !== 'mini' && asked.kind !== 'duel')
  if (history.length === 0) return { game: null, players: new Map() }

  const sideNamed = ({ name, team }: Standing): Named => ({ name, badge: team?.badge ?? null })
  const badges = new Map(state.teams.map(({ id, badge }) => [id, badge]))
  const named = ({ player: { nick, team } }: Tally): Named => ({
    name: nick,
    badge: badges.get(team ?? '') ?? null,
  })
  const tallies = state.players.map((player) => tally(player, history, source))

  // The rankings, without who has left since.
  const here = new Set(standings.map(({ id }) => id))
  const rankings = (state.rankings ?? []).map((ranking) => ({
    ...ranking,
    scores: ranking.scores.filter(({ id }) => here.has(id)),
  }))
  const scoresOf = (id: string) =>
    rankings.map(({ scores }) => scores.find((entry) => entry.id === id)?.score ?? null)

  const found = state.star?.found
  // A round that did not count has no ranking of its own: its star is in the one before, or else the first.
  const foundIn = found && Math.max(0, rankings.findLastIndex(({ round }) => round <= found.round))
  const star = state.star && source.find(state.star.key)
  const starOf = (id: string): Pick<PlayerRecap, 'star'> =>
    star?.type === 'picture'
      ? { star: { answer: star.answer, points: found?.sides.includes(id) ? found.points : 0 } }
      : {}

  const roundsOf = (id: string): PlayerRecap['rounds'] => {
    const scores = scoresOf(id)
    return rankings.flatMap(({ round: index, kind, theme }, i) => {
      const score = scores[i]!
      // The first ranking of a game saved before the recap covers several rounds.
      if (score === null || (i === 0 && all.some((asked) => (asked.round ?? 0) < index && counts(asked)))) return []
      const token = tokenOn(state.tokens, id, index)
      const pot = all.some((asked) => asked.round === index && asked.pot !== undefined)
      const boosted = !!token && !token.back
      // Apart: it is not won by the questions of the round.
      const star = i === foundIn && found!.sides.includes(id) ? found!.points : 0
      return [{ index, kind, theme, points: score - (scores[i - 1] ?? 0) - star, ...(boosted && { token: true as const }), ...(pot && { pot: true as const }) }]
    })
  }

  const awards: Award[] = []
  if (state.players.length > 1) {
    const enough = (count: (one: Tally) => number, min: number) => {
      const most = Math.max(...tallies.map(count))
      return tallies.filter((one) => count(one) >= min && count(one) * 2 >= most)
    }
    const fastest = winners(
      enough(({ timed }) => timed, least.fastest),
      (a, b) => tenth(a.average!) - tenth(b.average!),
    )
    if (fastest[0]) {
      const seconds = tenth(fastest[0].average!)
      awards.push({ for: 'fastest', who: fastest.map(named), seconds })
    }
    const share = ({ sureRight, given }: Tally) => percent(sureRight / given)
    const accurate = winners(
      enough(({ given }) => given, least.accurate).filter(({ sureRight }) => sureRight > 0),
      (a, b) => share(b) - share(a) || b.given - a.given,
    )
    if (accurate[0]) {
      const { given: answers } = accurate[0]
      awards.push({ for: 'accurate', who: accurate.map(named), share: share(accurate[0]), answers })
    }
    const streaks = winners(
      tallies.filter(({ streak }) => streak >= least.streak),
      (a, b) => b.streak - a.streak,
    )
    if (streaks[0]) {
      awards.push({ for: 'streak', who: streaks.map(named), count: streaks[0].streak })
    }
  }

  const climbs = standings.flatMap((side) => {
    const places = rankings.map(({ scores }) => {
      const at = scores.findIndex(({ id }) => id === side.id)
      if (at < 0) return null
      const { score } = scores[at]!
      return { to: at + 1, from: 1 + scores.filter((other) => other.score > score).length }
    })
    const all = places.flatMap((start, i) =>
      places.slice(i + 1).flatMap((end) => (start && end ? [{ from: start.from, to: end.to }] : [])),
    )
    const [best] = all.sort((a, b) => b.from - b.to - (a.from - a.to) || a.to - b.to)
    return best && best.from - best.to >= least.comeback ? [{ side, ...best }] : []
  })
  const comeback = winners(climbs, (a, b) => b.from - b.to - (a.from - a.to) || a.to - b.to)
  if (comeback[0]) {
    const { from, to } = comeback[0]
    awards.push({ for: 'comeback', who: comeback.map(({ side }) => sideNamed(side)), from, to })
  }

  const actions = all.flatMap((asked) => source.actions(asked)).filter(({ duel }) => !duel)
  // When equal, the first.
  const [action] = actions.filter(({ points }) => points > 0).sort((a, b) => b.points - a.points)
  if (action) awards.push({ for: 'action', action })

  const duels = all.flatMap(({ duel }) => duel ?? [])

  const teams = standings.flatMap((side) => {
    if (!side.team) return []
    const members = tallies.filter(({ player }) => player.team === side.id)
    return [{ side, members, best: bestOf(members) }]
  })

  const answered = history.flatMap(({ outcomes }) => {
    return Object.values(outcomes).filter(({ verdict }) => verdict !== 'none')
  })
  const judged = history.filter(sure).flatMap(({ outcomes }) => {
    return Object.values(outcomes).filter(({ verdict }) => verdict !== 'none')
  })

  let curve: Recap['curve'] = null
  if (rankings.length > 1) {
    const whole = rankings[0]!.round === 0
    curve = {
      rounds: [...(whole ? [0] : []), ...rankings.map(({ round }) => round + 1)],
      lines: standings.slice(0, mostLines).map((side) => {
        const scores = scoresOf(side.id)
        // From zero, just before the first ranking of the side.
        const start = scores.findIndex((score) => score !== null)
        const own = whole ? [null, ...scores] : scores
        if (whole || start > 0) own[start + (whole ? 0 : -1)] = 0
        return { id: side.id, ...sideNamed(side), scores: own }
      }),
    }
  }

  const game: Recap = {
    questions: history.length,
    answers: answered.length,
    share:
      judged.length > 0
        ? judged.filter(({ verdict }) => isRight(verdict)).length / judged.length
        : null,
    duels: duels.length,
    awards,
    best: teams
      .slice(0, mostTeams)
      .filter(({ best }) => best.length > 0)
      .map(({ side, best }) => ({
        team: sideNamed(side),
        nicks: best.map(({ player }) => player.nick),
        right: best[0]!.right,
      })),
    ...extremes(history, source),
    curve,
  }

  const ofTeam = new Map(
    teams.map(({ side: { id }, members, best }) => [
      id,
      {
        mates: members.map((one): Mate => ({
          nick: one.player.nick,
          right: one.right,
          average: one.average,
          counted: one.counted,
          best: best.includes(one),
        })),
      },
    ]),
  )
  const ofSide = new Map(
    standings.map(({ id }) => [
      id,
      {
        rounds: roundsOf(id),
        ...starOf(id),
        duels: duelsOf(duels, id),
        actions: actions.filter(({ team, target }) => team.id === id || target?.id === id),
      },
    ]),
  )
  const players = new Map(
    tallies.map((one): [string, PlayerRecap] => {
      const { player, right, partial, missed, silent, average, streak, bestQuestion } = one
      return [
        player.id,
        {
          ...{ right, partial, missed, silent, average, streak, bestQuestion },
          bestKind: bestKind(one),
          team: player.team ? (ofTeam.get(player.team) ?? null) : null,
          ...(ofSide.get(player.team ?? player.id) ?? { rounds: [], duels: null, actions: [] }),
        },
      ]
    }),
  )
  return { game, players }
}
