import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { normalise } from '../shared/typed.ts'
import { filmed, langs, type Lang, type Question } from '../shared/types.ts'

/** A question of a pack, as it is written there. */
type Entry = Question & { id: string }

/** The questions of these packs that are wanted, once each, with their names in every language. */
function questionsOf(packs: string, wanted: (question: Entry) => boolean) {
  const found = new Map<string, { entry: Entry; names: string[] }>()
  for (const pack of readdirSync(packs).sort()) {
    for (const lang of langs) {
      const path = join(packs, pack, `questions.${lang}.json`)
      if (!existsSync(path)) continue
      for (const entry of (JSON.parse(readFileSync(path, 'utf8')) as { questions: Entry[] }).questions) {
        if (!wanted(entry)) continue
        const { answer, accept = [] } = entry as { answer: unknown; accept?: string[] }
        const one = found.get(entry.id) ?? { entry, names: [] }
        one.names.push(String(answer), ...accept)
        found.set(entry.id, one)
      }
    }
  }
  return [...found.values()]
}

export interface Report {
  made: number
  there: number
  failed: string[]
  /** One line for each file that would take the place of something online, with what it must show. */
  missing: string[]
}

// --- Videos --------------------------------------------------------------------------------

/** An excerpt lasts longer than what is seen, in case the setting changes. */
export const excerpt = 30
/** Far from the title at the start, and from the end of the story. */
const share = 0.3

export const filmsIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:mkv|mp4|m4v|avi|mov|webm)$/i.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()

/** "Alien (1979) - 1080p", "Alien.1979" and "Alien" are all called "Alien". */
const titleOf = (name: string) =>
  normalise(name.replace(/[._]/g, ' ').replace(/(.)[([ ]+(?:19|20)\d\d(?:[)\] ].*)?$/, '$1'))

/** The films by title: the name of the file, else that of its folder when it holds no other video. */
function titled(films: string[]) {
  const byTitle = new Map<string, string>()
  const add = (title: string, path: string) => title && !byTitle.has(title) && byTitle.set(title, path)
  for (const path of films) add(titleOf(basename(path, extname(path))), path)
  for (const [folder, [path, ...others]] of Map.groupBy(films, dirname)) {
    if (others.length === 0) add(titleOf(basename(folder)), path!)
  }
  return byTitle
}

const round = (seconds: number) => Math.round(seconds * 10) / 10
const subjectOf = (entry: Entry) => {
  if (entry.type === 'clip') return entry.answer
  const about = entry.explanation ?? entry.text
  if (entry.type !== 'witness') return about
  const { start, cut, end } = entry
  return `${about} (the scene lasts ${round(cut - start)} s, then its sequel ${round(end - cut)} s)`
}

/** Cuts an excerpt of each film of *film clips* that a library holds, under the name that the server reads. */
export async function cutFilms(
  films: string[],
  lengthOf: (path: string) => Promise<number>,
  cut: (from: string, start: number, to: string) => Promise<void>,
  { packs, out }: { packs: string; out: string },
): Promise<Report> {
  const report: Report = { made: 0, there: 0, failed: [], missing: [] }
  const byTitle = titled(films)
  mkdirSync(out, { recursive: true })
  for (const { entry, names } of questionsOf(packs, (one) => filmed(one) && one.youtube !== undefined)) {
    if (['mp4', 'm4v', 'webm'].some((type) => existsSync(join(out, `${entry.id}.${type}`)))) {
      report.there++
      continue
    }
    const from = entry.type === 'clip' ? names.map((name) => byTitle.get(normalise(name))).find(Boolean) : undefined
    if (!from) {
      report.missing.push(`${entry.id}.mp4: ${subjectOf(entry)}`)
      continue
    }
    try {
      const length = await lengthOf(from)
      if (!(length > 2 * excerpt)) throw new Error('too short')
      await cut(from, Math.floor(length * share), join(out, `${entry.id}.mp4`))
      report.made++
    } catch {
      report.failed.push(from)
    }
  }
  return report
}

// --- Pictures ------------------------------------------------------------------------------

const types: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const wikimedia = /^https:\/\/\w+\.wikimedia\.org\//

export interface Fetched {
  status: number
  type: string
  body: Uint8Array
}
interface Where {
  packs: string
  out: string
  lang: Lang
  /** Those of Wikimedia too: they are free, and stay online by default. */
  all?: boolean
  /** The address of the poster of a film of TMDB; absent without a key. */
  poster?: (film: number, lang: Lang) => Promise<string | null>
}

/** Copies the pictures of which the packs only hold the address, one at a time. */
export async function copyPictures(
  ask: (url: string) => Promise<Fetched>,
  { packs, out, lang, all = false, poster }: Where,
): Promise<Report> {
  const report: Report = { made: 0, there: 0, failed: [], missing: [] }
  const placeOf = (entry: Entry) => entry as { url?: string; tmdb?: number }
  const wanted = (entry: Entry) => {
    const { url, tmdb } = placeOf(entry)
    if (entry.type !== 'picture' && entry.type !== 'game') return false
    return url === undefined ? tmdb !== undefined : all || !wikimedia.test(url)
  }
  let refused = 0
  mkdirSync(out, { recursive: true })
  for (const { entry, names } of questionsOf(packs, wanted)) {
    if (['jpeg', ...Object.values(types)].some((type) => existsSync(join(out, `${entry.id}.${type}`)))) {
      report.there++
      continue
    }
    const { url, tmdb } = placeOf(entry)
    const address = refused < 2 ? (url ?? (await poster?.(tmdb!, lang))) : null
    if (!address) {
      report.missing.push(`${entry.id}.jpg: ${names[0]}`)
      continue
    }
    const { status, type, body } = await ask(address).catch(() => ({ status: 0, type: '', body: new Uint8Array() }))
    const kind = types[type.split(';')[0]!.trim()]
    if (status === 200 && kind && body.length > 0) {
      writeFileSync(join(out, `${entry.id}.${kind}`), body)
      report.made++
      continue
    }
    report.failed.push(`${entry.id}: ${status} ${address}`)
    // Asked to slow down, twice: nothing more is asked.
    if (status === 403 || status === 429) refused++
  }
  return report
}
