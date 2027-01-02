import { join } from 'node:path'
import { readConfig } from './config.ts'
import { journalsIn, printable, readJournal, type Line } from './journal.ts'

/**
 * Prints what happened in the last game that had a code, or the list of the games without one; with
 * `--flags`, the questions flagged in all of them. For the owner of the server: the network never gives it.
 */

type Any = any

const text = (value: Any): string => {
  if (value === null || value === undefined) return '-'
  if (typeof value === 'string') return `"${value}"`
  if (Array.isArray(value)) return value.map(text).join(', ')
  if (typeof value !== 'object') return String(value)
  const known = Object.entries(value).filter(([, one]) => one !== undefined && one !== null)
  return known.map(([key, one]) => `${key}: ${text(one)}`).join(', ')
}
const rightOf = ({ answer, items, intruder, steps, grid, play }: Any): Any =>
  answer ??
  items?.map(({ label }: Any) => label) ??
  (intruder && `all but ${intruder}`) ??
  steps?.map((step: Any) => step.answer) ??
  grid?.join('') ??
  play?.flat()
const said = (answer: Any) => (answer?.stop ? 'stop' : text(answer))
const on = (target: string | null) => (target ? ` ${text(target)}` : '')
const signed = (points: number) => (points > 0 ? `+${points}` : String(points))
const seconds = (value: number) => `${Math.round(value * 100) / 100} s`
const ranked = (list: Any[] = []) =>
  list.map(({ rank, name, score }) => `${rank}. ${name}: ${score} points`)
const words = (list: string[] = []) => list.join(', ')

// `after`: only in the journals of older versions, where a mini-game could come inside a round.
const where = ({ round, after }: Any) =>
  after ? `in round ${round}, after question ${after}` : `before round ${round}`

/** Who, what, then what goes under it. */
function tell(line: Line): [who: string, what: string, details?: string[]] {
  const { at: _at, game: _game, event, id: _id, player, team, admin, host, ...rest } = line
  const f = rest as Record<string, Any>
  const who = player
    ? `${player as string}${team ? ` (${team as string})` : ''}`
    : admin || host || event === 'command'
      ? 'admin'
      : 'game'
  switch (event) {
    case 'created':
      return [who, `created with ${text(f['settings'])}`]
    case 'joined':
      return [who, f['late'] ? 'joins, the game under way' : 'joins']
    case 'left':
      return [who, 'is not here any more']
    case 'back':
      return [who, 'is back']
    case 'team':
      return [player as string, `creates the team ${text(f['created'])}`]
    case 'moved':
      return [player as string, team ? `goes to the team ${text(team)}` : 'plays alone']
    case 'started': {
      const sides = (f['sides'] as Any[]).map(({ name, members }) =>
        members ? `${name}: ${words(members)}` : `${name}, alone`,
      )
      const games = ((f['games'] ?? []) as Any[]).map((one) => `${one.game} ${where(one)}`)
      const more = games.length > 0 ? [`mini-games: ${words(games)}`] : []
      if (f['pot']) more.push(`shared pot: round ${f['pot']}`)
      return [who, `starts. Rounds: ${words(f['plan'])}`, [...more, ...sides]]
    }
    case 'token':
      return [who, `${f['on'] ? 'places' : 'takes back'} a bonus token on round ${f['round']}`]
    case 'star':
      return [who, `hides the mystery star: ${f['answer']} (${f['key']})`]
    case 'star-lost':
      return [who, `cannot have the picture of the star (${f['key']}): ${f['by'] ? `${f['by']} takes its place` : 'no star'}`]
    case 'star-name':
      return [who, `says that the star is ${said(f['text'])}: ${f['right'] ? 'right' : 'wrong'}`]
    case 'star-found':
      return [who, `STAR found by ${words(f['by'])}: ${signed(f['points'])}`, ranked(f['ranking'])]
    case 'star-shown':
      return [who, `STAR found by nobody: ${f['answer']}`]
    case 'tokens-back':
      return [who, `gives back the bonus token of ${words(f['sides'])}: round ${f['round']} ${f['reason']}`]
    case 'duel':
      return [who, `asks for a duel against ${f['target']}`]
    case 'interlude':
      if (f['kind'] === 'duel') {
        const among = `theme for ${f['challenger']} among ${words(f['options'])}`
        return [who, `DUEL ${f['challenger']} against ${f['opponent']}, ${where(f)}, ${among}`]
      }
      return [who, `MINI-GAME ${f['name']}, ${where(f)}`]
    case 'round': {
      const theme = f['theme'] ? `, theme ${f['theme']}` : ''
      return [who, `ROUND ${f['round']}: ${f['kind']}${theme}${f['double'] ? ', doubled' : ''}${f['pot'] ? ', shared pot' : ''}`]
    }
    case 'question': {
      const { right } = f
      const shown = ['choices', 'items', 'hints', 'steps', 'givens', 'letter', 'categories', 'clue'].filter(
        (key) => f[key],
      )
      return [
        who,
        `QUESTION ${f['question']}: ${f['text']}`,
        [
          `${f['key']},${f['theme'] ? ` theme ${f['theme']},` : ''} difficulty ${text(f['difficulty'])}, ${f['players']} players`,
          ...shown.map((key) => `${key}: ${text(f[key])}`),
          `right: ${text(rightOf(right))}`,
        ],
      ]
    }
    case 'answer':
      return [
        who,
        f['mode'] === 'pass'
          ? f['silent']
            ? 'has answered nothing in time'
            : `passes, in ${seconds(f['seconds'])}`
          : f['mode'] === 'stop'
            ? `wants to stop, in ${seconds(f['seconds'])}`
            : `answers ${text(f['answer'])} in ${seconds(f['seconds'])} (${f['mode']}, ${seconds(f['claimed'])} for the phone)`,
      ]
    case 'device':
      return [who, `plays on ${text(f['browser'])}, ${text(f['system'])}, vibrations: ${f['vibrates']}`]
    case 'notice':
      if (f['of'] === 'vibration') return [who, `is asked to vibrate: the browser ${f['ok'] ? 'accepts' : 'REFUSES'}`]
      return [who, `had no keyboard under a field: ${f['ok'] ? 'it has come' : 'it is STILL MISSING'}`]
    case 'not-counted':
      return [who, `answers ${said(f['answer'])}: not counted, ${f['reason']}`]
    case 'reveal':
      return [
        who,
        `reveals question ${f['question']}`,
        [
          ...(f['players'] as Any[]).map((one) => {
            const points = one.points === undefined ? '' : `, worth ${signed(one.points)}`
            return `${one.player}: ${said(one.answer)}, ${one.verdict}${points}`
          }),
          ...((f['words'] ?? []) as Any[]).map(
            (one) => `${one.category}: ${text(one.text)}, by ${words(one.by)}, ${one.state}, ${one.points} points`,
          ),
          ...((f['actions'] ?? []) as Any[]).map(
            (one) => `${one.team}: ${one.duel ? 'double won at the duel' : `${one.do}${on(one.target)}`}${one.paid ? `, paid ${one.paid}` : ''}, moved ${one.points}`,
          ),
          ...(f['pot'] ? [`pot: ${f['pot'].sides} sides right, ${f['pot'].points} points each`] : []),
          ...(f['duel']
            ? [`duel: ${f['duel'].winner ? `${f['duel'].winner} wins` : 'nobody wins'}${f['duel'].doubled?.length ? `, next gain doubled for ${words(f['duel'].doubled)}` : ''}${f['duel'].returned?.length ? `, the double already used given back to ${words(f['duel'].returned)}` : ''}`]
            : []),
          ...(f['sides'] as Any[]).map((one) => {
            const step = one.level === undefined ? '' : `, level ${one.level}${one.left ? ` (${one.left})` : ''}`
            const answer = one.decided === undefined ? '' : `, answer ${said(one.decided)}`
            const token = one.token ? ', with a bonus token' : ''
            return `= ${one.name}: ${signed(one.change)} -> ${one.score} points${step}${answer}${token}`
          }),
        ],
      ]
    case 'vote':
      return [
        who,
        `opens the vote of question ${f['question']}`,
        [
          ...(f['words'] as Any[]).map((one) => `${one.category}: ${text(one.text)}, by ${words(one.by)}`),
          ...(f['voters'] as Any[]).map((one) => `${one.player} judges ${text(one.words)}`),
        ],
      ]
    case 'voted':
      return [who, `finds ${text(f['word'])} ${f['ok'] ? 'valid' : 'not valid'}`]
    case 'vote-ended':
      return [who, `has finished voting on question ${f['question']}`]
    case 'flagged':
    case 'claimed': {
      const { key, asked, answer, reason, text: typed } = f
      const own = answer ?? typed
      const why = reason ? `, reason: ${reason}` : ''
      return [who, `FLAGS the question ${key}${asked ? ` (${text(asked)})` : ''}${own === undefined ? '' : `, having answered ${text(own)}`}${why}`]
    }
    case 'ranking': {
      const among = f['rounds'] ? `round for ${f['chooser']} among ${words(f['rounds'])}` : `theme for ${f['chooser']} among ${words(f['options'])}`
      const choice = f['chooser'] ? `, ${among}` : ''
      const free = f['free'] ? `, the actions again for ${f['free']}` : ''
      const duel = f['duel'] ? `, a duel offered to ${f['duel']}` : ''
      const star = f['star'] ? `. Star: ${f['star'].left} tiles, ${f['star'].points} points` : ''
      return [who, `ranking. Next round: ${f['next']}${choice}${free}${duel}${star}`, ranked(f['ranking'])]
    }
    case 'level':
      return [who, `the level goes from ${f['from']} to ${f['to']}`, [`questions: ${words(f['keys'])}`]]
    case 'next-round': {
      const { round, kind, planned, options = [] } = f
      const from = planned === round ? 'as planned' : `in exchange with round ${planned}`
      return [
        who,
        f['drawn'] ? `keeps round ${round} as planned: ${kind}` : `chooses ${kind} for round ${round}, ${from}`,
        [
          ...(planned === round ? [] : [`rounds: ${words(f['plan'])}`]),
          ...(f['pot'] ? [`shared pot: round ${f['pot']}`] : []),
          ...(options.length > 1 ? [`themes: ${words(options)}`] : []),
        ],
      ]
    }
    case 'theme':
      return [who, f['drawn'] ? `draws the theme ${f['theme']}` : `chooses the theme ${f['theme']}`]
    case 'duel-theme': {
      const keys = `question ${words(f['keys'])}`
      return [who, `${f['drawn'] ? 'draws' : 'chooses'} the theme ${f['theme']} for the duel, ${keys}`]
    }
    case 'duel-cancelled':
      return [who, `cancels the duel: ${f['reason']}`]
    case 'go':
      return [who, f['on'] ? 'is ready' : 'is not ready any more']
    case 'all-ready':
      return [who, `all ready (${f['players']}): the game goes on`]
    case 'cancelled':
      return [who, `cancels question ${f['question']} (${f['key']})`, ranked(f['ranking'])]
    case 'podium':
      return [who, 'PODIUM', ranked(f['ranking'])]
    case 'command': {
      const { do: name, on: whom, player: _player, ...more } = f
      const details = text(more)
      return [who, `command: ${name}${on(whom)}${details ? `, ${details}` : ''}`]
    }
    case 'action':
      // The price: in the games older than the free actions.
      return [who, `uses ${f['do']}${on(f['target'])}${f['price'] ? ` for ${f['price']}` : ''}`]
    case 'refused':
      return [who, `is refused (${f['error']}): ${text(f['asked'])}`]
    default: {
      const details = text(f)
      return [who, `${event}${details ? `: ${details}` : ''}`]
    }
  }
}

/** A line written by another version may lack something: it is then shown as it is. */
function told(line: Line): ReturnType<typeof tell> {
  try {
    return tell(line)
  } catch {
    return ['game', JSON.stringify(line)]
  }
}

const two = (value: number) => String(value).padStart(2, '0')
const time = (at: string | number) => {
  const date = new Date(at)
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(':')
}
const day = (at: string | number) => {
  const date = new Date(at)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(two).join('-')
}
const print = (line: string) => process.stdout.write(`${printable(line)}\n`)

// `head` or `less` may stop reading before the end.
process.stdout.on('error', () => process.exit(0))

const journals = journalsIn(join(readConfig(process.env).dataFolder, 'logs'))
const wanted = process.argv[2]
const code = wanted === '--flags' ? undefined : wanted?.toUpperCase()
const found = journals.find((journal) => journal.code === code)
if (wanted === '--flags') {
  const flags = new Map<string, { asked: string; by: string[] }>()
  for (const { path, code, createdAt } of journals) {
    /** Older versions wrote the key alone. */
    const texts = new Map<string, string>()
    for await (const { at, event, player, key, text: typed, asked, answer, ...rest } of readJournal(path)) {
      if (event === 'question') texts.set(String(key), String(typed))
      if (event !== 'flagged' && event !== 'claimed') continue
      const known = flags.get(String(key)) ?? { asked: String(asked ?? texts.get(String(key)) ?? ''), by: [] }
      const own = answer ?? typed
      const details = [own === undefined ? '' : `: ${text(own)}`, rest['reason'] ? ` (${rest['reason'] as string})` : '']
      known.by.push(`${code}  ${day(createdAt)} ${time(at)}  ${(player as string | undefined) ?? 'admin'}${details.join('')}`)
      flags.set(String(key), known)
    }
  }
  if (flags.size === 0) console.error('No flag')
  for (const [key, { asked, by }] of [...flags].sort((a, b) => b[1].by.length - a[1].by.length)) {
    print(`${by.length} x  ${key}  ${asked}`)
    for (const one of by) print(`      ${one}`)
  }
} else if (code && found) {
  print(`Game ${code}, ${day(found.createdAt)} ${time(found.createdAt)}`)
  for await (const line of readJournal(found.path)) {
    const [who, what, details = []] = told(line)
    print(`${time(line.at)}  ${who.padEnd(20)}  ${what}`)
    for (const detail of details) print(`${' '.repeat(34)}${detail}`)
  }
} else if (code) {
  console.error(`No journal for a game ${printable(code)}`)
  process.exitCode = 1
} else {
  if (journals.length === 0) console.error('No journal')
  for (const { path, code, createdAt } of journals) {
    let joined = 0
    let asked = 0
    let first: Any
    for await (const { event, ranking } of readJournal(path)) {
      if (event === 'joined') joined++
      if (event === 'question') asked++
      if (event === 'podium') first = (ranking as Any[] | undefined)?.[0]
    }
    const end = first ? `won by ${first.name} with ${first.score} points` : 'not finished'
    print(`${code}  ${day(createdAt)} ${time(createdAt)}  ${joined} players, ${asked} questions, ${end}`)
  }
}
