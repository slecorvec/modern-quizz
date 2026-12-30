import type { PairQuestion, Question } from '../shared/types.ts'
import { shuffle } from './random.ts'

/** This one, that one or both: a round plays the questions of one group, which share their two options. */

export const groupOf = (question: Question): string =>
  [question.theme, question.subtheme, ...(question as PairQuestion).options].join('/')

function grouped(questions: Question[]): Question[][] {
  const groups = new Map<string, Question[]>()
  for (const question of questions) {
    const group = groups.get(groupOf(question))
    if (group) group.push(question)
    else groups.set(groupOf(question), [question])
  }
  return [...groups.values()]
}

/** The largest group of each theme: what a round of this theme can have at best. */
export function largestGroups(questions: Question[]): Question[] {
  const themes = new Map<string, Question[]>()
  for (const group of grouped(questions)) {
    const { theme } = group[0]!
    if (group.length > (themes.get(theme)?.length ?? 0)) themes.set(theme, group)
  }
  return [...themes.values()].flat()
}

/** The questions of a group drawn among those that fill a round, else of the largest one. */
export function drawGroup(
  pool: Question[],
  count: number,
  seen: ReadonlyMap<string, number>,
): Question[] {
  const groups = shuffle(grouped(pool))
  const most = Math.max(...groups.map(({ length }) => length))
  const good = groups.filter(({ length }) => length >= Math.min(count, most))
  const times = ([one]: Question[]) => seen.get(one!.theme) ?? 0
  const [group = []] = good.sort((a, b) => times(a) - times(b))
  return shuffle(group).slice(0, count)
}
