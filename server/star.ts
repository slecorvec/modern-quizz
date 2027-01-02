import { hasRankings } from '../shared/star.ts'
import { levelsOf } from '../shared/plan.ts'
import type { Rules } from '../shared/rules.ts'
import { normalise } from '../shared/typed.ts'
import type { PictureQuestion, Settings } from '../shared/types.ts'
import { shuffle } from './random.ts'
import type { Library, Pack } from './library.ts'

/** What a side proposed at a ranking. */
export interface Named {
  side: string
  by: string
  /** Of who proposed it, who may leave. */
  nick: string
  text: string
}

/** The mystery star of a game. */
export interface Star {
  /** The question that has its picture. */
  key: string
  /** The number of the picture, from 1: another one takes its place when the server cannot have it. */
  id: number
  /** The tiles, in the order in which they leave. */
  order: number[]
  /** The last ranking, by its round, and what was proposed there. */
  round?: number
  named: Named[]
  found?: { round: number; sides: string[]; points: number }
  /** The screens have shown it whole, or it was never found. */
  over?: true
}

/** People, paintings and places: neither a dish nor an animal is a star. */
const themes = ['people', 'general', 'geography']
/** The only site whose pictures may go through the server: they are free. */
const site = 'https://upload.wikimedia.org/'
const mostTries = 3

const free = ({ url }: PictureQuestion) => !!url?.startsWith(site)

/** Those of a pack that can be a star. */
export const starsOf = ({ questions, media }: Pack, lang: string): PictureQuestion[] =>
  (questions[lang] ?? []).flatMap((one) =>
    one.type === 'picture' && themes.includes(one.theme) && (free(one) || (one.file && media)) ? one : [],
  )

const names = ({ answer, accept = [] }: PictureQuestion) => [answer, ...accept].map(normalise)

/** The keys of every picture of the same subject. */
export function sameSubject(library: Library, lang: string, star: PictureQuestion): string[] {
  const known = new Set(names(star))
  return library.packs
    .flatMap(({ questions }) => questions[lang] ?? [])
    .flatMap((one) =>
      one.type === 'picture' && ((one.url !== undefined && one.url === star.url) || names(one).some((name) => known.has(name))) ? one.key : [],
    )
}

/** `used`: what the game must not show again, its own star included. Null when there is none to show. */
export function drawStar(
  library: Library,
  rules: Rules,
  settings: Settings,
  rounds: number,
  used: string[],
  id = 1,
): { star: Star; keys: string[] } | null {
  if (!settings.star || !hasRankings(rules, rounds) || id > mostTries) return null
  const gone = new Set(used)
  const all = library.packs
    .filter(({ name }) => settings.packs.includes(name))
    .flatMap((pack) => starsOf(pack, settings.lang))
    .filter(({ key }) => !gone.has(key))
  const levels = levelsOf(rules, settings)
  const near = all.filter(({ difficulty }) => levels.includes(difficulty))
  const [question] = shuffle(near.length > 0 ? near : all)
  if (!question) return null
  const order = shuffle([...Array(rules.star.tiles).keys()])
  return { star: { key: question.key, id, order, named: [] }, keys: sameSubject(library, settings.lang, question) }
}

const types = ['image/jpeg', 'image/png', 'image/webp']
/** A photo 960 px wide weighs ten times less. */
const heaviest = 4 * 1024 * 1024
/** A few games at the same time. */
const mostKept = 20

/** The pictures of Commons that the server asks for: the screens must not know their address. */
export class StarPictures {
  private readonly known = new Map<string, Promise<Buffer | null>>()

  /** Null when it is not a free picture, or cannot be had. */
  get(url: string): Promise<Buffer | null> {
    const known = this.known.get(url)
    if (known) return known
    const asked = this.ask(url).catch(() => null)
    const [oldest] = this.known.keys()
    if (this.known.size >= mostKept) this.known.delete(oldest!)
    this.known.set(url, asked)
    void asked.then((picture) => picture ?? this.known.delete(url))
    return asked
  }

  private async ask(url: string): Promise<Buffer | null> {
    if (!url.startsWith(site)) return null
    const answer = await fetch(url, {
      headers: { accept: types.join(), 'user-agent': 'knowledge-party/1.0' },
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    })
    const type = answer.headers.get('content-type')?.split(';')[0] ?? ''
    if (!answer.ok || !types.includes(type) || !answer.body) return null
    const parts: Uint8Array[] = []
    let size = 0
    for await (const part of answer.body) {
      size += part.length
      // Leaving the loop drops the connection.
      if (size > heaviest) return null
      parts.push(part)
    }
    return size > 0 ? Buffer.concat(parts) : null
  }
}
