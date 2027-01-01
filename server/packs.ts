import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Ajv } from 'ajv'
import { allowedPicture } from '../shared/pictures.ts'
import { readTrack, trackQuestion } from '../shared/tracks.ts'
import { normalise } from '../shared/typed.ts'
import {
  isSound,
  langs,
  type AudioQuestion,
  type GameQuestion,
  type ListQuestion,
  type OrderQuestion,
  type PairQuestion,
  type PictureQuestion,
  type Question,
  type WitnessQuestion,
} from '../shared/types.ts'
import { Library, type Pack, type Theme } from './library.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))

const schemas = fileURLToPath(new URL('../packs/schema/', import.meta.url))
/** 2026-12-28, and a day that exists. */
const date = (text: string) => {
  const time = Date.parse(`${text}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(`${text}T`)
}
const ajv = new Ajv({ allErrors: true, discriminator: true, formats: { date } })
const validPack = ajv.compile<Omit<Pack, 'name' | 'questions'>>(
  read(join(schemas, 'pack.schema.json')) as object,
)
const validQuestion = ajv.compile(read(join(schemas, 'question.schema.json')) as object)
const explain = (errors: typeof ajv.errors) =>
  (errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`).join(', ')
/** What the format refuses in a question, if anything. */
export function questionFault(question: unknown): string | undefined {
  if (!validQuestion(question)) return explain(validQuestion.errors)
  const { items = [] } = question as Partial<OrderQuestion>
  for (const field of ['label', 'value'] as const) {
    if (new Set(items.map((item) => item[field])).size < items.length) {
      return `/items must have different ${field}s`
    }
  }
  const { type } = question as Question
  if (type === 'list') {
    const { fits, intruder } = question as ListQuestion
    if (new Set([...fits, intruder].map(normalise)).size <= fits.length) {
      return '/fits and /intruder must all be different'
    }
  }
  if (type === 'audio') {
    const { media, deezer } = question as Partial<AudioQuestion>
    if ((media === undefined) === (deezer === undefined)) return '/ needs either media or deezer'
  }
  if (type === 'game') {
    const { shows, media, deezer, file, url, credit } = question as GameQuestion
    const [own, others] = isSound(shows) ? [[media, deezer], [file, url]] : [[file, url], [media, deezer]]
    if (own.filter((source) => source !== undefined).length !== 1 || others.some((source) => source !== undefined)) {
      return `/ needs one of ${isSound(shows) ? 'media and deezer' : 'file and url'}`
    }
    if (file !== undefined && !credit) return '/ needs the credit of its file'
    if (url !== undefined && !allowedPicture(url)) return '/url is not on an allowed site'
  }
  if ((question as { type: string }).type === 'picture') {
    const { file, url, tmdb, credit } = question as Partial<PictureQuestion>
    if ([file, url, tmdb].filter((source) => source !== undefined).length !== 1) {
      return '/ needs one of file, url and tmdb'
    }
    if (file !== undefined && !credit) return '/ needs the credit of its file'
    if (url !== undefined && !allowedPicture(url)) return '/url is not on an allowed site'
  }
  if ((question as { type: string }).type === 'witness') {
    const { start, cut, end } = question as WitnessQuestion
    const [scene, sequel] = [cut - start, end - cut]
    if (scene < 8 || scene > 45) return '/cut must come 8 to 45 seconds after start'
    if (sequel < 2 || sequel > 30) return '/end must come 2 to 30 seconds after cut'
  }
  return
}

export interface LoadReport {
  library: Library
  /** What was left out, and why: shown at startup, checked by the tests. */
  problems: string[]
}

/**
 * Loads every pack of the given folders, and the folder of music when there is one. A bad question is
 * left out, never fatal. `posters`: the server can ask TMDB for them; without it, the questions that need
 * one do not exist.
 */
export function loadLibrary(folders: string[], music?: string, posters = false): LoadReport {
  const problems: string[] = []
  const themes = new Map<string, Theme>()
  const packs = new Map<string, Pack>()
  for (const folder of folders) {
    let names: string[]
    try {
      names = readdirSync(folder).sort()
    } catch (error) {
      // No folder: the host has no pack of their own.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') problems.push((error as Error).message)
      continue
    }
    if (names.includes('themes.json')) {
      for (const theme of read(join(folder, 'themes.json')) as Theme[]) themes.set(theme.id, theme)
    }
    for (const name of names) {
      const path = join(folder, name)
      if (name.endsWith('.zip')) problems.push(`${name}: unzip it, only folders are read`)
      if (name === 'schema' || name.startsWith('.') || !statSync(path).isDirectory()) continue
      try {
        const pack = loadPack(path, name, problems)
        if (packs.has(name)) problems.push(`${name}: replaced by the one in ${folder}`)
        packs.set(name, pack)
      } catch (error) {
        problems.push(`${name}: pack left out: ${(error as Error).message}`)
      }
    }
  }
  const own = music && loadMusic(music, problems)
  if (own) packs.set(own.name, own)
  for (const pack of packs.values()) {
    for (const [lang, questions] of Object.entries(pack.questions)) {
      pack.questions[lang] = questions.filter((question) => {
        const { key, theme } = question
        if (!posters && question.type === 'picture' && question.tmdb !== undefined) return false
        if (themes.has(theme)) return true
        problems.push(`${key}: unknown theme "${theme}"`)
        return false
      })
    }
  }
  const library = new Library([...themes.values()], [...packs.values()])
  if (!own) return { library, problems }
  for (const [lang, questions] of Object.entries(own.questions)) {
    own.questions[lang] = questions.map((one) => library.withNames(lang, one as AudioQuestion))
  }
  return { library: new Library(library.themes, library.packs), problems }
}

/** Sound files simply put in a folder: their names say what they are. */
function loadMusic(folder: string, problems: string[]): Pack | null {
  let files: string[]
  try {
    files = readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => !entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
      // The explanations, and what tools/music.ts did not find.
      .filter((path) => !/\.(?:md|txt)$/.test(path))
      .sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') problems.push((error as Error).message)
    return null
  }
  const name = 'my-music'
  const known = files.map((path) => ({ path, track: readTrack(path) }))
  const ignored = known.filter(({ track }) => !track)
  if (ignored.length > 0) {
    problems.push(`${name}: ${ignored.length} files left out, for example ${ignored[0]!.path}`)
  }
  if (ignored.length === known.length) return null
  const questions = (lang: (typeof langs)[number]) =>
    known.flatMap(({ path, track }) =>
      track ? [{ ...trackQuestion(track, `${name}/${path}`, lang), media: path }] : [],
    )
  return {
    name,
    title: 'My music',
    author: '',
    licence: '',
    media: folder,
    questions: Object.fromEntries(langs.map((lang) => [lang, questions(lang)])),
  }
}

function loadPack(path: string, name: string, problems: string[]): Pack {
  const about = read(join(path, 'pack.json'))
  if (!validPack(about)) throw new Error(`pack.json: ${explain(validPack.errors)}`)
  const media = join(path, 'media')
  const pack: Pack = { ...about, name, media, questions: {} }
  for (const file of readdirSync(path)) {
    const lang = /^questions\.([a-z]{2})\.json$/.exec(file)?.[1]
    if (!lang) continue
    const content = read(join(path, file)) as { questions?: unknown }
    if (!Array.isArray(content.questions)) throw new Error(`${file}: "questions" is missing`)
    const seen = new Set<string>()
    const groups = new Map<string, string>()
    pack.questions[lang] = content.questions.flatMap((entry: unknown, i): Question[] => {
      const fault = questionFault(entry)
      if (fault) {
        problems.push(`${name}/${file}[${i}]: ${fault}`)
        return []
      }
      const { id, media: sound, file: picture } = entry as { id: string; media?: string; file?: string }
      const needed = sound ?? picture
      if (needed && !statSync(join(media, needed), { throwIfNoEntry: false })?.isFile()) {
        problems.push(`${name}/${file}[${i}]: ${needed} is not in the media folder`)
        return []
      }
      if (seen.has(id)) {
        problems.push(`${name}/${file}[${i}]: identifier "${id}" used twice`)
        return []
      }
      if ((entry as Question).type === 'pair') {
        const { theme, subtheme, options } = entry as PairQuestion
        const [group, own] = [`${theme}/${subtheme}`, options.join(' / ')]
        if ((groups.get(group) ?? own) !== own) {
          problems.push(`${name}/${file}[${i}]: not the options of its group, "${subtheme}"`)
          return []
        }
        groups.set(group, own)
      }
      seen.add(id)
      return [{ ...(entry as Question), key: `${name}/${id}` }]
    })
  }
  return pack
}
