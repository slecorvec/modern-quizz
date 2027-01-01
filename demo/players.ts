import { randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Library } from '../server/library.ts'
import { QuizClient, type Socket } from '../shared/client.ts'
import { categories, categoryNames } from '../shared/letters.ts'
import type { PlayerView } from '../shared/messages.ts'
import { normalise } from '../shared/typed.ts'
import type { Answer, Lang, Question } from '../shared/types.ts'
import { rightAnswers } from '../test/solvers.ts'

/** The players of the demo: they find the right answer about three times out of four. */
const chance = (share: number) => randomInt(1000) < share * 1000
const shuffled = <T>(list: T[]) =>
  list.map((value) => ({ value, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ value }) => value)

const wordsOf = (category: string) =>
  readFileSync(join(import.meta.dirname, '../server/words/fr', `${category}.txt`), 'utf8')
    .split('\n')
    .map((line) => line.split('|')[0]!)

/** Words that start with a letter, one per category; now and then one that no list knows. */
function wordsFor(letter: string, labels: string[]): string[] {
  return labels.map((label) => {
    const category = categories.find((one) => categoryNames.fr[one] === label)!
    const known = wordsOf(category).filter((word) => word.length < 14 && normalise(word)[0] === letter.toLowerCase())
    if (chance(0.15)) return ''
    return chance(0.2) || known.length === 0 ? `${letter}${['ardoul', 'imbrac', 'oustin'][randomInt(3)]}` : known[randomInt(known.length)]!
  })
}

export function answerOf(view: PlayerView, library: Library, lang: Lang): Answer {
  const question = view.question!
  const found = library.packs
    .flatMap(({ questions }) => questions[lang] ?? [])
    .find((one: Question) => 'text' in one && one.text === question.text)
  const right = chance(0.75)
  if (question.puzzle) return { mode: 'mini', play: question.puzzle.flatMap(rightAnswers).slice(0, randomInt(3, 12)) }
  if (question.givens) return { mode: 'pass' }
  if (question.letter) return { mode: 'words', words: wordsFor(question.letter, question.categories!) }
  if (question.kind === 'truefalse') return { mode: 'bool', value: chance(0.6) }
  if (question.kind === 'estimate' || question.kind === 'year') {
    const value = found && 'answer' in found && typeof found.answer === 'number' ? found.answer : 1000
    return { mode: 'number', value: Math.round(value * (1 + (Math.random() - 0.5) * (right ? 0.04 : 0.5))) }
  }
  if (question.items) {
    const order = question.items.map((_, i) => i)
    const values =
      found?.type === 'order' ? question.items.map((label) => found.items.findIndex((one) => one.label === label)) : order
    order.sort((a, b) => values[a]! - values[b]!)
    if (!right) [order[1], order[3]] = [order[3]!, order[1]!]
    return { mode: 'order', order }
  }
  if (question.kind === 'list') return { mode: 'picks', picks: shuffled(question.choices!.map((_, i) => i)).slice(0, 3) }
  if (question.steps) {
    const chain = library.packs
      .flatMap(({ questions }) => questions[lang] ?? [])
      .find((one) => one.type === 'chain' && one.steps[0]!.text === question.steps![0])
    const known = chain?.type === 'chain' ? chain.steps.map(({ answer }) => answer) : []
    return { mode: 'chain', texts: question.steps.map((_, i) => (chance(0.75) && known[i]) || 'Euh') }
  }
  const answer = found && 'answer' in found && typeof found.answer === 'string' ? found.answer : null
  if (question.choices) {
    const at = question.choices.indexOf(answer ?? '')
    return { mode: 'four', choice: right && at >= 0 ? at : randomInt(question.choices.length) }
  }
  return question.typed && answer && right ? { mode: 'typed', text: answer } : { mode: 'pass' }
}

/** A phone without a screen. */
export function phone(port: number, code: string, onView: (client: QuizClient, view: PlayerView) => void) {
  const client: QuizClient = new QuizClient({
    open: () => new WebSocket(`ws://127.0.0.1:${port}/ws`) as unknown as Socket,
    hello: () => ({ type: 'hello', role: 'player', code }),
    onChange: () => client.view?.role === 'player' && onView(client, client.view),
  })
  return client
}
