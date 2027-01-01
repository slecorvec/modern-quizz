import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Clue, Lang } from '../shared/types.ts'

/** A question as written in a pack, before the schema has checked it. */
export interface Draft {
  id: string
  type: 'choice' | 'truefalse' | 'estimate' | 'order' | 'audio' | 'clip' | 'year' | 'picture' | 'game' | 'list'
  theme: string
  subtheme?: string
  difficulty: number
  text: string
  /** Absent from a timeline. */
  answer?: string | boolean | number
  wrong?: string[]
  accept?: string[]
  /** Blind test. */
  artist?: string
  acceptArtist?: string[]
  deezer?: number
  /** Video rounds. */
  youtube?: string
  /** Hidden picture: an address, or a film of TMDB. */
  url?: string
  tmdb?: number
  effect?: 'blur' | 'silhouette'
  credit?: string
  /** Which video game. */
  shows?: Clue
  typed?: boolean
  unit?: string
  tolerance?: number
  direction?: string
  items?: { label: string; value: string }[]
  /** Avoid the intruder. */
  fits?: string[]
  intruder?: string
  explanation?: string
  source?: string
  status: 'unverified'
}

/** Content of pack.json. */
export interface About {
  title: string
  author: string
  licence: string
  attribution?: string
  version?: string
  /** Date on which the questions were taken from the source: 2026-12-28. */
  extracted?: string
  /** Identifiers or texts of questions removed or rewritten here: no import brings them back. */
  skip?: string[]
}

export type Download = (url: string, form?: Record<string, string>) => Promise<string>

/** One place where questions come from. Adding one: a file in sources/, a line in import.ts. */
export interface Source {
  about: About
  /** Folder of the pack that it completes, when that is not its own name. */
  pack?: string
  load(download: Download): Promise<Partial<Record<Lang, Draft[]>>>
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Downloads politely, one request at a time, and keeps each answer: an import can be resumed. */
export function downloader(cache: string, pause = 300): Download {
  mkdirSync(cache, { recursive: true })
  let last = Promise.resolve()
  const send = async (url: string, form?: Record<string, string>) => {
    for (let attempt = 1; ; attempt++) {
      await wait(pause * attempt ** 3)
      try {
        const reply = await fetch(url, {
          headers: {
            'user-agent': 'knowledge-party-import/1.0',
            accept: 'application/sparql-results+json, application/json, */*',
          },
          signal: AbortSignal.timeout(70_000),
          ...(form && { method: 'POST', body: new URLSearchParams(form) }),
        })
        if (reply.ok) return await reply.text()
        const fault = `${url}: ${reply.status} ${reply.statusText}`
        // Refused for good, except "too many requests": asking again would change nothing.
        if (reply.status < 500 && reply.status !== 429) attempt = 4
        throw new Error(fault)
      } catch (error) {
        if (attempt >= 4) throw error
      }
    }
  }
  return (url, form) => {
    const name = createHash('sha256').update(JSON.stringify([url, form])).digest('hex')
    const file = join(cache, name.slice(0, 32))
    const turn = last.then(async () => {
      try {
        return readFileSync(file, 'utf8')
      } catch {
        const text = await send(url, form)
        writeFileSync(file, text)
        return text
      }
    })
    last = turn.then(
      () => undefined,
      () => undefined,
    )
    return turn
  }
}

/** Same seed, same order: importing twice gives the same questions. */
export function shuffled<T>(items: readonly T[], seed: string, name: (item: T) => string): T[] {
  const rank = (item: T) => createHash('sha256').update(`${seed}|${name(item)}`).digest('hex')
  return items
    .map((item) => ({ item, key: rank(item) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ item }) => item)
}

/** First sentences of a text, up to the 200 characters of an explanation. */
export function shorten(text: string, limit = 200): string | undefined {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= limit) return clean || undefined
  const cut = clean.slice(0, limit)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return end > 40 ? cut.slice(0, end + 1) : undefined
}
