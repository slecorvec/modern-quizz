import { rest } from '../shared/subthemes.ts'
import { normalise } from '../shared/typed.ts'
import type { Question } from '../shared/types.ts'
import { templateOf } from './draw.ts'

/** Declared in themes.json: see docs/pack-format.md, "Themes". */
export interface Subtheme {
  id: string
  fr: string
  en: string
  /** The texts of `subtheme`, and the templates of Wikidata (`wd-manga`), that belong to it. */
  from: string[]
}

/** From how many questions, in the language of the game, a sub-theme is offered. */
export const leastQuestions = 20

const nameOf = (text: string) => (/^wd-[a-z]+$/.test(text) ? text : normalise(text))

/** Which sub-theme each question belongs to, once those that are too small are in the rest. */
export class Subthemes {
  /** By theme, then by text or template. */
  private readonly declared: Map<string, Map<string, string>>
  /** By language, then by theme: those that are offered. */
  private readonly offered = new Map<string, Map<string, Set<string>>>()

  constructor(
    themes: { id: string; subthemes?: Subtheme[] }[],
    questions: Iterable<[lang: string, questions: Question[]]>,
  ) {
    this.declared = new Map(
      themes.map(({ id, subthemes = [] }) => [
        id,
        // The first one that names a text has it.
        new Map(
          subthemes.flatMap(({ id: sub, from }) => from.map((text) => [nameOf(text), sub] as const)).reverse(),
        ),
      ]),
    )
    const counts = new Map<string, Map<string, Map<string, number>>>()
    for (const [lang, list] of questions) {
      const byTheme = counts.get(lang) ?? new Map<string, Map<string, number>>()
      counts.set(lang, byTheme)
      for (const question of list) {
        const bySub = byTheme.get(question.theme) ?? new Map<string, number>()
        byTheme.set(question.theme, bySub)
        const sub = this.declaredFor(question)
        bySub.set(sub, (bySub.get(sub) ?? 0) + 1)
      }
    }
    for (const [lang, byTheme] of counts) {
      const offered = new Map<string, Set<string>>()
      this.offered.set(lang, offered)
      for (const [theme, bySub] of byTheme) {
        const large = [...bySub].filter(([sub, n]) => sub !== rest && n >= leastQuestions)
        // A single sub-theme that holds the whole theme separates nothing.
        if (large.length > 0 && bySub.size > 1) offered.set(theme, new Set(large.map(([sub]) => sub)))
      }
    }
  }

  private declaredFor(question: Question): string {
    const known = this.declared.get(question.theme)
    // The one of `pair` names its group.
    if (!known?.size || question.type === 'pair') return rest
    const template = templateOf(question)
    return known.get(template ? `wd-${template}` : nameOf(question.subtheme ?? '')) ?? rest
  }

  /** Null in a theme that has nothing to separate. */
  of(lang: string, question: Question): string | null {
    const offered = this.offered.get(lang)?.get(question.theme)
    if (!offered) return null
    const sub = this.declaredFor(question)
    return offered.has(sub) ? sub : rest
  }
}
