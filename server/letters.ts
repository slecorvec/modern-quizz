import {
  categories,
  fitsLetter,
  letterWeights,
  perLetter,
  type Category,
} from '../shared/letters.ts'
import type { DoubtView, FoundView, OwnWord } from '../shared/messages.ts'
import type { Rules } from '../shared/rules.ts'
import { normalise } from '../shared/typed.ts'
import type { Answer, Lang, LettersQuestion, Verdict } from '../shared/types.ts'
import { shuffle } from './random.ts'
import { sameWord, type WordLists } from './words.ts'

/** The "categories" round: draw, words, vote and points. Rules: docs/round-types.md, "Categories". */

/** Fewer known words than that: the category is not asked with the letter. */
const leastWords = 3

/** One word of the question, written by one or several players. */
export interface Word {
  /** Position of its category in the question. */
  category: number
  /** As its first author wrote it. */
  text: string
  /** The players who wrote it. */
  by: string[]
  /** `doubtful`: no list has it, for the players to judge. `misfit`: it has another first letter. */
  state: 'known' | 'doubtful' | 'accepted' | 'refused' | 'misfit'
}

/** The words of the running question, once it is closed, and what the players say of them. */
export interface Vote {
  words: Word[]
  /** The words that each voter judges: their positions. */
  ballots: Record<string, number[]>
  said: Record<string, Record<number, boolean>>
  /** Who has said to have finished, with words left unjudged. */
  done?: string[]
}

// --- Draw ------------------------------------------------------------------------------------

type Drawn = Pick<LettersQuestion, 'letter' | 'categories'>

/** The key of a question holds all of it: it is found again after a restart. */
export const lettersKey = ({ letter, categories: asked }: Drawn) =>
  `letters/${letter}/${asked.join(',')}`
export function readLetters(key: string): Drawn | null {
  const [, letter, list = ''] = /^letters\/([A-Z])\/([a-z,]+)$/.exec(key) ?? []
  const asked = list.split(',') as Category[]
  if (!letter || asked.length !== perLetter) return null
  if (!asked.every((one) => categories.includes(one))) return null
  return { letter, categories: asked }
}

export function lettersLeft(lang: Lang, used: Iterable<string>): string[] {
  const gone = new Set([...used].map((key) => readLetters(key)?.letter))
  return Object.keys(letterWeights[lang]).filter((letter) => !gone.has(letter))
}

/** The questions of a round: never a letter of the game again, and the categories least seen first. */
export function drawLetters(
  lang: Lang,
  count: number,
  used: Iterable<string>,
  lists: WordLists,
): string[] {
  const past = [...used]
  const left = lettersLeft(lang, past)
  const seen = new Map<Category, number>()
  const note = (list: Category[]) => {
    for (const one of list) seen.set(one, (seen.get(one) ?? 0) + 1)
  }
  for (const key of past) note(readLetters(key)?.categories ?? [])
  const inRound = new Set<Category>()
  const keys: string[] = []
  while (keys.length < count && left.length > 0) {
    const weighted = left.flatMap((one) => Array<string>(letterWeights[lang][one]!).fill(one))
    const letter = shuffle(weighted)[0]!
    left.splice(left.indexOf(letter), 1)
    const possible = shuffle(categories).filter(
      (one) => lists.count(lang, one, letter) >= leastWords,
    )
    if (possible.length < perLetter) continue
    const asked = possible
      .sort(
        (a, b) =>
          Number(inRound.has(a)) - Number(inRound.has(b)) || (seen.get(a) ?? 0) - (seen.get(b) ?? 0),
      )
      .slice(0, perLetter)
    note(asked)
    for (const one of asked) inRound.add(one)
    keys.push(lettersKey({ letter, categories: shuffle(asked) }))
  }
  return keys
}

// --- Words -----------------------------------------------------------------------------------

const clean = (text: string) => text.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()

export const written = (answer: Answer | undefined): string[] =>
  answer?.mode === 'words' ? answer.words.map(clean) : []

/** What the players wrote, the same words together. In any order: it must not tell who wrote them. */
export function gather(
  { letter, categories: asked }: Drawn,
  answers: Record<string, { answer: Answer }>,
  lang: Lang,
  lists: WordLists,
): Word[] {
  const found: (Word & { known: string | null })[] = []
  for (const [id, { answer }] of Object.entries(answers)) {
    for (const [category, text] of written(answer).entries()) {
      if (!normalise(text)) continue
      const fits = fitsLetter(letter, text)
      const known = fits ? lists.find(lang, asked[category]!, text) : null
      const same = found.find(
        (word) =>
          word.category === category &&
          (word.state === 'misfit') === !fits &&
          word.known === known &&
          (known !== null || sameWord(word.text, text, lang)),
      )
      if (same) same.by.push(id)
      else {
        const state = !fits ? 'misfit' : known === null ? 'doubtful' : 'known'
        found.push({ category, text, by: [id], state, known })
      }
    }
  }
  return shuffle(found).map(({ known: _, ...word }) => word)
}

/**
 * Each voter judges every doubtful word but those of its own side. Beyond `most`, in a very large game,
 * they are shared: each word gets as many voters as the others, as long as somebody can still judge one
 * more.
 */
export function shareOut(
  words: Word[],
  voters: string[],
  sideOf: (player: string) => string,
  most: number,
): Vote['ballots'] {
  const ballots = new Map(shuffle(voters).map((id) => [id, new Set<number>()]))
  const sides = words.map(({ by }) => new Set(by.map(sideOf)))
  const may = (id: string, at: number) => !sides[at]!.has(sideOf(id)) && !ballots.get(id)!.has(at)
  /** Finds one more voter for a word. */
  const give = (at: number): boolean => {
    const free = [...ballots].filter(([, ballot]) => ballot.size < most)
    const able = free.filter(([id]) => may(id, at))
    if (able.length > 0) {
      able.reduce((least, one) => (one[1].size < least[1].size ? one : least))[1].add(at)
      return true
    }
    // Only its authors have room left: one of them takes a word from somebody who can judge this one.
    for (const [taker, room] of free) {
      for (const [id, ballot] of ballots) {
        const moved = may(id, at) ? [...ballot].find((other) => may(taker, other)) : undefined
        if (moved === undefined) continue
        ballot.delete(moved)
        room.add(moved)
        ballot.add(at)
        return true
      }
    }
    return false
  }
  const waiting = words.flatMap(({ state }, at) => (state === 'doubtful' ? [{ at, judges: 0 }] : []))
  while (waiting.length > 0) {
    const word = waiting.reduce((least, one) => (one.judges < least.judges ? one : least))
    if (give(word.at)) word.judges++
    else waiting.splice(waiting.indexOf(word), 1)
  }
  return Object.fromEntries(
    [...ballots]
      .filter(([, ballot]) => ballot.size > 0)
      .map(([id, ballot]) => [
        id,
        [...ballot].sort((a, b) => words[a]!.category - words[b]!.category || a - b),
      ]),
  )
}

/** After the vote. A tie, or nobody to vote, accepts the word. `exists`: not removed since. */
export function settle({ words, said }: Vote, exists: (player: string) => boolean): Word[] {
  const voters = Object.keys(said).filter(exists)
  return words
    .map((word, at): Word => {
      const by = word.by.filter(exists)
      if (word.state !== 'doubtful') return { ...word, by }
      const votes = voters.flatMap((id) => said[id]![at] ?? [])
      const against = votes.filter((ok) => !ok).length
      return { ...word, by, state: against * 2 > votes.length ? 'refused' : 'accepted' }
    })
    .filter(({ by }) => by.length > 0)
}

// --- Points ----------------------------------------------------------------------------------

export const counts = ({ state }: Word) => state === 'known' || state === 'accepted'

/** Before the last round doubles it. */
export function worth(rules: Rules, word: Word, sideOf: (player: string) => string): number {
  if (!counts(word)) return 0
  const { alone, shared } = rules.kinds.letters.points
  return new Set(word.by.map(sideOf)).size > 1 ? shared : alone
}

export function verdictOf(words: Word[], player: string, answer: Answer): Verdict {
  if (answer.mode !== 'words') return 'none'
  const right = words.filter((word) => counts(word) && word.by.includes(player)).length
  return right === perLetter ? 'right' : right > 0 ? 'partial' : 'wrong'
}

/** What a side wins: the best word of its members in each category, and who brought the most. */
export function sideWins(
  rules: Rules,
  words: Word[],
  members: string[],
  sideOf: (player: string) => string,
): { points: number; by: string | null } {
  const best = new Map<number, number>()
  const own = new Map(members.map((id) => [id, 0]))
  for (const word of words) {
    const authors = word.by.filter((id) => own.has(id))
    if (authors.length === 0) continue
    const points = worth(rules, word, sideOf)
    best.set(word.category, Math.max(best.get(word.category) ?? 0, points))
    for (const id of authors) own.set(id, own.get(id)! + points)
  }
  const points = [...best.values()].reduce((a, b) => a + b, 0)
  const first = [...own].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0])
  return { points, by: points > 0 ? first[0] : null }
}

// --- Views -----------------------------------------------------------------------------------

/** What the main screen lists for each category: beyond, how many others. */
const shown = { doubts: 12, found: 6, nicks: 3, refused: 3 }

export const doubtViews = (labels: string[], words: Word[]): DoubtView[] =>
  labels.flatMap((category, at) => {
    const own = words.filter((word) => word.category === at && word.state === 'doubtful')
    if (own.length === 0) return []
    const texts = own.slice(0, shown.doubts).map(({ text }) => text)
    return [{ category, words: texts, more: own.length - texts.length }]
  })

/** The words that the most players found come first. `points`: of a word. */
export const foundViews = (
  labels: string[],
  words: Word[],
  points: (word: Word) => number,
  nickOf: (player: string) => string | undefined,
): FoundView[] =>
  labels.map((category, at) => {
    const own = words
      .filter((word) => word.category === at)
      .sort((a, b) => b.by.length - a.by.length || (normalise(a.text) < normalise(b.text) ? -1 : 1))
    const found = own.filter(counts)
    const refused = own.filter(({ state }) => state === 'refused')
    return {
      category,
      words: found.slice(0, shown.found).map((word) => {
        const nicks = word.by.flatMap((id) => nickOf(id) ?? [])
        const more = Math.max(0, nicks.length - shown.nicks)
        return { text: word.text, points: points(word), nicks: nicks.slice(0, shown.nicks), more }
      }),
      more: Math.max(0, found.length - shown.found),
      refused: refused.slice(0, shown.refused).map(({ text }) => text),
      moreRefused: Math.max(0, refused.length - shown.refused),
    }
  })

export const ownWords = (
  words: Word[],
  player: string,
  answer: Answer,
  points: (word: Word) => number,
): OwnWord[] | null => {
  if (answer.mode !== 'words') return null
  return written(answer).map((text, category) => {
    const word = words.find((one) => one.category === category && one.by.includes(player))
    if (!word) return { text: '', state: 'empty', points: 0 }
    const state = word.state === 'refused' || word.state === 'misfit' ? word.state : 'accepted'
    return { text, state, points: points(word) }
  })
}
