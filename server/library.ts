import { difficulties, typeOf, type Kind, type Question, type Settings } from '../shared/types.ts'

export interface Theme {
  id: string
  fr: string
  en: string
}

export interface Pack {
  name: string
  title: string
  author: string
  licence: string
  attribution?: string
  /** Date on which the questions were taken from their source: 2026-12-28. */
  extracted?: string
  /** Questions by language. */
  questions: Record<string, Question[]>
}

/** Every question of the server, and the ones a given game may still use. */
export class Library {
  readonly themes: Theme[]
  readonly packs: Pack[]
  private readonly byKey = new Map<string, Question>()

  constructor(themes: Theme[], packs: Pack[]) {
    this.themes = themes
    this.packs = packs
    for (const pack of packs) {
      for (const [lang, questions] of Object.entries(pack.questions)) {
        for (const question of questions) this.byKey.set(`${lang}:${question.key}`, question)
      }
    }
  }

  get(lang: string, key: string): Question | undefined {
    return this.byKey.get(`${lang}:${key}`)
  }

  available(settings: Settings, kind: Kind, used: ReadonlySet<string>): Question[] {
    // The rising ladder has its own difficulty.
    const levels: readonly number[] | null =
      kind === 'ladder' ? null : difficulties[settings.difficulty]
    return this.packs
      .filter((pack) => settings.packs.includes(pack.name))
      .flatMap((pack) => pack.questions[settings.lang] ?? [])
      .filter(
        (question) =>
          question.type === typeOf[kind] &&
          (!levels || levels.includes(question.difficulty)) &&
          settings.themes.includes(question.theme) &&
          !used.has(question.key),
      )
  }
}
