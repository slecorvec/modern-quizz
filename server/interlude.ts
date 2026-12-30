import { drawPlaces, gamesFor, type Planned } from '../shared/interludes.ts'
import type { InterludeView, Race } from '../shared/messages.ts'
import { countRight, miniKey, totalOf, type MiniGame } from '../shared/minigames.ts'
import { sizeOf } from '../shared/plan.ts'
import type { Rules } from '../shared/rules.ts'
import { makeSudoku, sudokuKey } from '../shared/sudoku.ts'
import type { Answer, Kind, MiniQuestion, Playable, Settings, SudokuQuestion } from '../shared/types.ts'
import { makeSeed, shuffle } from './random.ts'

/** The most sides that the main screen shows during a mini-game. */
const mostSides = 8

/** Which mini-games come in this game, and where: decided once, at the start. */
export function drawInterludes(rules: Rules, settings: Settings, plan: Kind[]): Planned[] {
  const games = shuffle(gamesFor(rules, settings))
  const rounds = plan.map((kind) => ({ kind, size: sizeOf(rules, settings, kind) }))
  return drawPlaces(rounds, games.length).map((place, i) => {
    const game = games[i]!
    return { kind: 'mini', game, keys: [keyFor(game, settings)], ...place }
  })
}

const keyFor = (game: MiniGame, { difficulty }: Settings) =>
  game === 'sudoku'
    ? sudokuKey(makeSudoku(difficulty, shuffle))
    : miniKey(game, difficulty, makeSeed())

export const interludeView = (planned: Planned | null | undefined): InterludeView | null =>
  planned ? { kind: planned.kind, game: planned.game } : null

type Game = MiniQuestion | SudokuQuestion
export const isGame = (question: Playable): question is Game =>
  question.type === 'mini' || question.type === 'sudoku'

const asked = ({ givens }: SudokuQuestion) => [...givens.keys()].filter((i) => givens[i] === 0)

/** How many answers there are to give. */
export const lengthOf = (question: Game) =>
  question.type === 'mini' ? totalOf(question.items) : asked(question).length

/** How many answers have been given, right or not. */
export function givenIn(question: Game, answer: Answer): number {
  if (answer.mode === 'mini') return answer.play.length
  if (answer.mode !== 'grid' || question.type !== 'sudoku') return 0
  return asked(question).filter((i) => answer.cells[i]! > 0).length
}

/** How many answers are right. */
export function rightIn(question: Game, answer: Answer): number {
  if (question.type === 'mini') {
    return answer.mode === 'mini' ? countRight(question, answer.play).right : 0
  }
  if (answer.mode !== 'grid') return 0
  return asked(question).filter((i) => answer.cells[i] === question.solution[i]).length
}

/** The sides furthest ahead, or those that have won the most: the others keep their order. */
export function raceOf(question: Game, sides: Race['sides']): Race {
  const value = ({ points, done }: Race['sides'][number]) => points ?? done
  const sorted = sides.toSorted((a, b) => value(b) - value(a) || b.done - a.done)
  return { total: lengthOf(question), sides: sorted.slice(0, mostSides) }
}
