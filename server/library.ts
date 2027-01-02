import { join } from 'node:path'
import { isOn, mediumOf } from '../shared/media.ts'
import { subKey } from '../shared/subthemes.ts'
import { normalise } from '../shared/typed.ts'
import {
  difficulties,
  everyLevel,
  filmed,
  langs,
  titled,
  typeOf,
  type AudioQuestion,
  type GameQuestion,
  type Kind,
  type PlayedQuestion,
  type Question,
  type Settings,
  type TitledQuestion,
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
  /** It has posters of films that may come from TMDB, as files. */
  posters?: boolean
  /** Questions by language. */
  questions: Record<string, Question[]>
}

type Name = Pick<AudioQuestion, 'theme' | 'artist' | 'answer'> & Pick<TitledQuestion, 'type'>
const trackName = (lang: string, { type, theme, artist = '', answer }: Name) =>
  [type, lang, theme, normalise(artist), normalise(answer)].join('|')

/** A hidden picture shown clear is another question, about the same picture. */
const clear = 'clear:'
export const clearKey = (key: string) => clear + key
/** That of the question in its pack. */
export const plainKey = (key: string) => (key.startsWith(clear) ? key.slice(clear.length) : key)

/** Every question of the server, and the ones a given game may still use. */
export class Library {
  readonly themes: Theme[]
  readonly packs: Pack[]
  private readonly byKey = new Map<string, Question>()
  /** The tracks and the film clips that a pack describes, by each of their names. */
  private readonly tracks = new Map<string, TitledQuestion>()
  private readonly titles = new WeakMap<PlayedQuestion, string>()
  private readonly clear = new Map<string, GameQuestion>()
  private readonly subthemes: Subthemes

  constructor(themes: Theme[], packs: Pack[]) {
    this.themes = themes
    this.packs = packs
    this.subthemes = new Subthemes(themes, packs.flatMap(({ questions }) => Object.entries(questions)))
    for (const pack of packs) {
      for (const [lang, questions] of Object.entries(pack.questions)) {
        for (const question of questions) {
          this.byKey.set(`${lang}:${question.key}`, question)
          if (!titled(question)) continue
          if (question.difficulty === 0) continue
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
    return this.byKey.get(`${lang}:${key}`) ?? (key === plainKey(key) ? undefined : this.shownClear(lang, key))
  }

  /**
   * Played as a screenshot of *which video game*. Neither a logo nor a poster: the answer can be read on
   * them. A silhouette has its colours.
   */
  private shownClear(lang: string, key: string): GameQuestion | undefined {
    const known = this.clear.get(`${lang}:${key}`)
    if (known) return known
    const question = this.get(lang, plainKey(key))
    if (question?.type !== 'picture' || question.effect === 'brand') return undefined
    if (question.tmdb !== undefined || question.poster) return undefined
    const shown: GameQuestion = { ...question, key, type: 'game', shows: 'picture' }
    this.clear.set(`${lang}:${key}`, shown)
    return shown
  }

  /** The sound, the video or the picture of a question, when it is on the server. */
  file(lang: string, key: string): string | null {
    const question = this.get(lang, plainKey(key))
    if (question?.type !== 'audio' && question?.type !== 'picture' && question?.type !== 'game' && !filmed(question)) return null
    const { media, file } = question as Partial<Pick<GameQuestion, 'media' | 'file'>>
    const name = media ?? file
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

  /**
   * What two tracks, or two clips, of the same title have in common, whatever their source and their
   * names. The answer of the other videos is not their title: the same video is.
   */
  titleOf(lang: string, question: PlayedQuestion): string {
    let title = this.titles.get(question)
    if (title === undefined) {
      const name = titled(question) ? trackName(lang, question) : `video|${question.youtube ?? question.media}`
      this.titles.set(question, (title = this.tracks.get(name)?.key ?? name))
    }
    return title
  }

  /** The languages in which a track is known, and its level, when a pack describes it. */
  known(lang: string, question: TitledQuestion): { langs: string; difficulty: number } | null {
    const shown = question.type === 'game' && question.shows === 'picture'
    const described = shown ? question : this.tracks.get(trackName(lang, question))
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
    const levels = everyLevel(kind) ? null : within
    const wanted = this.wanted(settings)
    return this.packs
      .filter((pack) => settings.packs.includes(pack.name))
      .flatMap((pack) => pack.questions[settings.lang] ?? [])
      .filter(
        (question) =>
          question.type === typeOf[kind] &&
          // Zero: a track taken from a file name.
          (!levels || !question.difficulty || levels.includes(question.difficulty)) &&
          isOn(settings, mediumOf(question)) &&
          wanted(question) &&
          !used.has(question.key),
      )
  }
}
