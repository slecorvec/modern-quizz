import type { Difficulty, Question, TitledQuestion } from '../shared/types.ts'
import { shuffle } from './random.ts'

/** The template of a question made from Wikidata: `border` for `wikidata/wd-border-Q142-Q31`. */
export const templateOf = ({ key }: Pick<Question, 'key'>): string | null =>
  /(?:^|\/)wd-([a-z]+)-/.exec(key)?.[1] ?? null

/** What makes two questions look alike; a question without a family is alone in its own. */
export function familyOf(question: Question): string {
  const template = templateOf(question)
  if (template) return `template:${template}`
  const { theme, subtheme, key } = question
  return subtheme ? `subtheme:${theme}/${subtheme}` : `question:${key}`
}

/** A track taken from a file name has no level: it suits them all. */
export const gapTo = (level: number, { difficulty }: Pick<Question, 'difficulty'>) =>
  difficulty ? Math.abs(difficulty - level) : 0

interface Draw {
  /** The questions of the round already asked. */
  asked?: Question[]
  /** Level of an adaptive game, and how far from it a question stays a good one. */
  level?: number | null
  reach?: number
  /** Times that each theme has been seen since the start of the game. */
  seen?: ReadonlyMap<string, number>
  /** From the easiest to the hardest. */
  rising?: boolean
}

const counter = () => {
  const counts = new Map<string, number>()
  return {
    of: (name: string) => counts.get(name) ?? 0,
    add: (name: string) => counts.set(name, (counts.get(name) ?? 0) + 1),
  }
}

/** The entries for which a measure is the smallest. */
function least<T>(list: T[], measure: (entry: T) => number): T[] {
  let best = Infinity
  let kept: T[] = []
  for (const entry of list) {
    const value = measure(entry)
    if (value > best) continue
    if (value < best) kept = []
    best = value
    kept.push(entry)
  }
  return kept
}

/** The questions of a round: the themes in turn, then the families, then the nearest to the level. */
export function drawFrom(pool: Question[], count: number, options: Draw = {}): Question[] {
  const { asked = [], level = null, reach = 0, seen, rising = false } = options
  const themes = counter()
  const families = counter()
  const take = (question: Question) => {
    themes.add(question.theme)
    families.add(familyOf(question))
  }
  asked.forEach(take)
  // Read once: the families are compared at each question drawn.
  const family = new Map(pool.map((question) => [question, familyOf(question)]))
  // When equal, a theme is not favoured for having more questions.
  const order = new Map(shuffle([...new Set(pool.map(({ theme }) => theme))]).map((id, i) => [id, i]))
  let left = shuffle(pool)
  const drawn: Question[] = []
  while (drawn.length < count && left.length > 0) {
    const last = drawn.at(-1) ?? asked.at(-1)
    const measures: ((question: Question) => number)[] = [
      (one) => (level === null ? 0 : Math.max(0, gapTo(level, one) - reach)),
      ({ theme }) => themes.of(theme),
      ({ theme }) => Number(theme === last?.theme),
      ({ theme }) => seen?.get(theme) ?? 0,
      ({ theme }) => order.get(theme)!,
      (one) => families.of(family.get(one)!),
      (one) => (level === null ? 0 : gapTo(level, one)),
    ]
    const next = measures.reduce(least, left)[0]!
    take(next)
    drawn.push(next)
    left = left.filter((question) => question !== next)
  }
  return arrange(drawn, asked.at(-1), rising)
}

/** Keeps two questions of the same family, or else of the same theme, from following each other. */
function arrange(drawn: Question[], before: Question | undefined, rising: boolean): Question[] {
  const families = [before, ...drawn].map((question) => question && familyOf(question))
  if (!rising && families.every((family, i) => i === 0 || family !== families[i - 1])) return drawn
  const groups = new Map<number, Question[]>()
  for (const question of drawn) {
    const level = rising ? question.difficulty : 0
    groups.set(level, [...(groups.get(level) ?? []), question])
  }
  const arranged: Question[] = []
  for (const [, group] of [...groups].sort(([a], [b]) => a - b)) {
    let left = group
    while (left.length > 0) {
      const last = arranged.at(-1) ?? before
      const alike = (one: Question) =>
        left.filter((other) => familyOf(other) === familyOf(one)).length
      // The most frequent first: what is left of it could no longer be kept apart.
      const next = [
        (one: Question) => Number(!!last && familyOf(one) === familyOf(last)),
        // More than half of what is left: it can no longer wait.
        (one: Question) => Number(alike(one) * 2 <= left.length),
        (one: Question) => Number(one.theme === last?.theme),
        (one: Question) => -left.filter(({ theme }) => theme === one.theme).length,
        (one: Question) => -alike(one),
      ].reduce(least, left)[0]!
      arranged.push(next)
      left = left.filter((question) => question !== next)
    }
  }
  return arranged
}

/** Every way to choose that many places among these, never two in a row. */
function choices(places: number[], count: number): number[][] {
  if (count === 0) return [[]]
  return places.flatMap((place, i) => {
    const after = places.slice(i + 1).filter((other) => other > place + 1)
    return choices(after, count - 1).map((others) => [place, ...others])
  })
}

/**
 * Puts the questions that a round welcomes among its own: never the first one, nor two in a row, and where
 * they disturb the order the least. `places`: those of the questions that they take the place of.
 */
export function mix(own: Question[], guests: Question[], rising: boolean, places?: number[]): Question[] {
  const count = own.length + guests.length
  const sorted = rising ? guests.toSorted((a, b) => a.difficulty - b.difficulty) : guests
  const from = places ?? [...Array(count).keys()].slice(1)
  const mixed = shuffle(choices(from, guests.length)).map((chosen) => {
    const left = [...own]
    return Array.from({ length: count }, (_, i) => {
      const at = chosen.indexOf(i)
      return at < 0 ? left.shift()! : sorted[at]!
    })
  })
  /** How far from the easiest to the hardest: a track without a level suits them all. */
  const disorder = (list: Question[]) => {
    let sum = 0
    for (const [i, { difficulty }] of list.entries()) {
      for (const after of list.slice(i + 1)) {
        if (after.difficulty && difficulty > after.difficulty) sum += difficulty - after.difficulty
      }
    }
    return sum
  }
  const alike = (list: Question[]) =>
    list.filter((one, i) => i > 0 && one.theme === list[i - 1]!.theme).length
  return [(list: Question[]) => (rising ? disorder(list) : 0), alike].reduce(least, mixed)[0]!
}

/** Blind test and film clips: a title that can be offered as a wrong choice. */
export interface Title {
  question: TitledQuestion
  label: string
  /** 0: could still be asked in this game; 1: only at another level; 2: already played. */
  rank: 0 | 1 | 2
  /** The languages in which it is known, and its level; null when nothing says it. */
  known: { langs: string; difficulty: number } | null
}

/**
 * Three wrong choices that nobody can rule out, and that mislead more in a harder game. Nothing in the
 * four choices tells the right one: neither what has been shown before, nor an artist that comes twice.
 */
export function wrongTitles(
  right: Pick<Title, 'question' | 'known'>,
  titles: Title[],
  count: number,
  difficulty: Difficulty,
): string[] {
  let left = shuffle(titles)
  const chosen: string[] = []
  const artists = new Set([right.question.artist])
  const plausible = [
    ({ known }: Title) => Number(!!known && !!right.known && known.langs !== right.known.langs),
    ({ known }: Title) =>
      known && right.known ? Math.abs(known.difficulty - right.known.difficulty) : 0,
  ]
  const measures = [
    ({ rank }: Title) => rank,
    // Before the artist: a title already played is ruled out by everybody.
    ({ question: { artist } }: Title) => Number(!!artist && artists.has(artist)),
    ...(difficulty === 'easy' ? [] : plausible),
  ]
  const take = (from: Title[]) => {
    const next = measures.reduce(least, from)[0]!
    chosen.push(next.label)
    artists.add(next.question.artist)
    left = left.filter((title) => title !== next)
    return next.question.artist
  }
  const by = (artist?: string) =>
    left.filter((title) => title.rank < 2 && !!artist && title.question.artist === artist)
  const same = by(right.question.artist)
  const pairs = left.filter(
    ({ question: { artist } }) => artist !== right.question.artist && by(artist).length > 1,
  )
  // Two artists with two songs each: the voice is not enough, and neither pair stands out.
  if (difficulty === 'hard' && count === 3 && same.length > 0 && pairs.length > 0) {
    take(same)
    take(by(take(pairs)))
  }
  while (chosen.length < count && left.length > 0) take(left)
  return chosen
}
