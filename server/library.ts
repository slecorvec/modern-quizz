import { join } from 'node:path'
import { subKey } from '../shared/subthemes.ts'
import { normalise } from '../shared/typed.ts'
import {
  difficulties,
  langs,
  typeOf,
  type AudioQuestion,
  type Kind,
  type Question,
  type Settings,
} from '../shared/types.ts'
import { Subthemes, type Subtheme } from './subthemes.ts'

export interface Theme {
  id: string
  fr: string
  en: string
  subthemes?: Subtheme[]
}

export interface Pack {
  name: string
  title: string
  author: string
  licence: string
  attribution?: string
  /** Date on which the questions were taken from their source: 2026-12-28. */
  extracted?: string
  /** Where the files of its blind test and of its pictures are. */
  media?: string
  /** Questions by language. */
  questions: Record<string, Question[]>
}

const trackName = (lang: string, { theme, artist = '', answer }: AudioQuestion) =>
  [lang, theme, normalise(artist), normalise(answer)].join('|')

/** Every question of the server, and the ones a given game may still use. */
export class Library {
  readonly themes: Theme[]
  readonly packs: Pack[]
  private readonly byKey = new Map<string, Question>()
  /** The tracks that a pack describes, by each of their names. */
  private readonly tracks = new Map<string, AudioQuestion>()
  private readonly titles = new WeakMap<AudioQuestion, string>()
  private readonly subthemes: Subthemes

  constructor(themes: Theme[], packs: Pack[]) {
    this.themes = themes
    this.packs = packs
    this.subthemes = new Subthemes(themes, packs.flatMap(({ questions }) => Object.entries(questions)))
    for (const pack of packs) {
      for (const [lang, questions] of Object.entries(pack.questions)) {
        for (const question of questions) {
          this.byKey.set(`${lang}:${question.key}`, question)
          if (question.type !== 'audio' || question.difficulty === 0) continue
          for (const answer of [question.answer, ...(question.accept ?? [])]) {
            for (const artist of [question.artist, ...(question.acceptArtist ?? [])]) {
              const name = trackName(lang, { ...question, answer, ...(artist && { artist }) })
              if (!this.tracks.has(name)) this.tracks.set(name, question)
            }
          }
        }
      }
    }
  }

  get(lang: string, key: string): Question | undefined {
    return this.byKey.get(`${lang}:${key}`)
  }

  /** The sound file or the picture of a question, when it is on the server. */
  file(lang: string, key: string): string | null {
    const question = this.get(lang, key)
    if (question?.type !== 'audio' && question?.type !== 'picture') return null
    const name = question.type === 'audio' ? question.media : question.file
    const pack = name && this.packs.find(({ questions }) => questions[lang]?.includes(question))
    return pack && pack.media ? join(pack.media, name) : null
  }

  /** The other names of a track known by its file only, when a pack describes the same one. */
  withNames(lang: string, question: AudioQuestion): AudioQuestion {
    const known = this.tracks.get(trackName(lang, question))
    if (!known) return question
    const { answer, accept = [], artist, acceptArtist = [] } = known
    return {
      ...question,
      accept: [answer, ...accept],
      ...(artist && { acceptArtist: [artist, ...acceptArtist] }),
    }
  }

  /** What two tracks of the same title have in common, whatever their source and their names. */
  titleOf(lang: string, question: AudioQuestion): string {
    let title = this.titles.get(question)
    if (title === undefined) {
      const name = trackName(lang, question)
      this.titles.set(question, (title = this.tracks.get(name)?.key ?? name))
    }
    return title
  }

  /** The languages in which a track is known, and its level, when a pack describes it. */
  known(lang: string, question: AudioQuestion): { langs: string; difficulty: number } | null {
    const described = this.tracks.get(trackName(lang, question))
    if (!described) return null
    const known = langs.filter((other) => this.get(other, described.key))
    return { langs: known.join(), difficulty: described.difficulty }
  }

  /** The sub-theme that the setup shows for a question; null when its theme has none. */
  subOf(lang: string, question: Question): string | null {
    return this.subthemes.of(lang, question)
  }

  /** Whether the theme and the sub-theme of a question are on. */
  wanted({ lang, themes, without = [] }: Settings): (question: Question) => boolean {
    const off = new Set(without)
    return (question) => {
      if (!themes.includes(question.theme)) return false
      const sub = off.size > 0 ? this.subOf(lang, question) : null
      return sub === null || !off.has(subKey(question.theme, sub))
    }
  }

  /** `within`: the levels of the questions, when they are not those of the difficulty. */
  available(
    settings: Settings,
    kind: Kind,
    used: ReadonlySet<string>,
    within: readonly number[] = difficulties[settings.difficulty],
  ): Question[] {
    // The rising ladder has its own difficulty.
    const levels = kind === 'ladder' ? null : within
    const wanted = this.wanted(settings)
    return this.packs
      .filter((pack) => settings.packs.includes(pack.name))
      .flatMap((pack) => pack.questions[settings.lang] ?? [])
      .filter(
        (question) =>
          question.type === typeOf[kind] &&
          // Zero: a track taken from a file name.
          (!levels || !question.difficulty || levels.includes(question.difficulty)) &&
          wanted(question) &&
          !used.has(question.key),
      )
  }
}
