import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readTrack } from '../shared/tracks.ts'
import type { Lang } from '../shared/types.ts'
import type { Download } from './source.ts'
import { matches, type Wanted } from './sources/deezer.ts'

/** What the tags of a sound file say. */
export interface Tags {
  artists: string[]
  title: string
  /** In seconds. */
  length: number
}
/** Writes an excerpt of a sound, from this second on. `from` is a path or an address. */
export type Cut = (from: string, start: number, to: string) => Promise<void>

/** An excerpt lasts longer than what is heard, in case the setting changes. */
export const excerpt = 30
const folders: Record<string, string> = { music: 'songs', screen: 'films', 'video-games': 'games' }

/** A name that every system accepts, and that shared/tracks.ts reads back the same. */
const clean = (name: string) =>
  name
    .replace(/["“”]/g, '')
    .replace(/\s*[:/\\|]\s*/g, ' ')
    .replace(/[<>*?]/g, '')
    .replace(/\s+[-–—]\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim()

/** Nothing for a file whose tags say too little. */
const read = (path: string, { artists, title }: Tags) => {
  if (title && artists.length > 0) return { artists, title }
  const name = readTrack(path.split('/').at(-1)!)
  return name?.artist ? { artists: [name.artist], title: name.answer } : null
}

/** A song is best known by its chorus; the theme of a film, by its first notes. */
const startOf = (song: boolean, length: number) =>
  song ? Math.max(0, Math.min(45, Math.round(length / 4), Math.floor(length) - excerpt)) : 0

export interface Prepared {
  made: number
  there: number
  failed: string[]
  missing: Wanted[]
}

/**
 * Cuts the excerpts of the titles that a library holds, into folders that the server reads. With
 * `all`, every other song of the library too.
 */
export async function prepare(
  files: string[],
  tagsOf: (path: string) => Promise<Tags | null>,
  cut: Cut,
  { out, titles, lang, all = false }: { out: string; titles: Wanted[]; lang: Lang; all?: boolean },
): Promise<Prepared> {
  const wanted = titles.filter(({ answer }) => answer[lang])
  const jobs = new Map<string, { from: string; start: number }>()
  const found = new Set<Wanted>()
  await Promise.all(
    split(files).map(async (some) => {
      for (const path of some) {
        const tags = await tagsOf(path)
        const known = tags && read(path, tags)
        if (!tags || !known) continue
        const asked = wanted.filter((one) =>
          known.artists.some((artist) => matches(one, artist, known.title)),
        )
        for (const one of asked) {
          found.add(one)
          const label = one.song
            ? `${clean(one.artist)} - ${clean(one.title)}`
            : `${clean(one.answer[lang]!)} - ${clean(one.title)}`
          const name = join(folders[one.theme]!, `${label}.mp3`)
          if (!jobs.has(name)) jobs.set(name, { from: path, start: startOf(one.song, tags.length) })
        }
        if (!all || asked.length > 0) continue
        const name = join('songs', `${clean(known.artists[0]!)} - ${clean(known.title)}.mp3`)
        if (readTrack(name)?.artist && !jobs.has(name)) {
          jobs.set(name, { from: path, start: startOf(true, tags.length) })
        }
      }
    }),
  )
  const report: Prepared = {
    made: 0,
    there: 0,
    failed: [],
    missing: wanted.filter((one) => !found.has(one)),
  }
  await Promise.all(
    split([...jobs]).map(async (some) => {
      for (const [name, { from, start }] of some) {
        const to = join(out, name)
        if (existsSync(to)) {
          report.there++
          continue
        }
        mkdirSync(dirname(to), { recursive: true })
        try {
          await cut(from, start, to)
          report.made++
        } catch {
          report.failed.push(from)
        }
      }
    }),
  )
  return report
}

/** Four at a time. */
const split = <T>(items: T[]): T[][] =>
  [0, 1, 2, 3].map((rest) => items.filter((_, i) => i % 4 === rest))

export const soundsIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(?:mp3|m4a|aac|ogg|oga|opus|flac|wav|wma)$/i.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()

// --- Anthems -------------------------------------------------------------------------------

const query = `
SELECT ?country ?anthem ?fr ?en ?titleFr ?titleEn ?audio ?links WHERE {
  ?country wdt:P31 wd:Q3624078; wdt:P85 ?anthem; wikibase:sitelinks ?links.
  ?anthem wdt:P51 ?audio.
  FILTER NOT EXISTS { ?country wdt:P576 [] }
  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "fr". ?country rdfs:label ?fr. ?anthem rdfs:label ?titleFr.
  }
  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "en". ?country rdfs:label ?en. ?anthem rdfs:label ?titleEn.
  }
} ORDER BY ?country ?anthem ?audio`

/** Those that may be used and shared again, by all, with the name of their author. */
const free = /^(?:public domain|pd\b|cc0|cc by(?:-sa)? \d)/i

interface Row {
  [name: string]: { value: string } | undefined
}
interface Page {
  title: string
  videoinfo?: {
    url: string
    descriptionurl: string
    derivatives?: { src: string; type?: string }[]
    extmetadata?: Record<string, { value: string }>
  }[]
}

const text = (html = '') =>
  html
    // Each part after a "<" starts with the rest of the tag: no "<" can be left.
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1))
    .join('')
    .replace(/&amp;/g, '&')
    .replace(/&\w+;|&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Makes a pack of the anthems whose recording is free, from Wikidata and Wikimedia Commons. */
export async function anthems(out: string, download: Download, cut: Cut) {
  const reply = await download('https://query.wikidata.org/sparql', { query, format: 'json' })
  const rows = (JSON.parse(reply) as { results: { bindings: Row[] } }).results.bindings
  const files = new Map<string, Row>()
  const countries = new Set<string>()
  for (const row of rows) {
    // One recording by country, and one country by recording.
    const file = decodeURIComponent(row['audio']!.value.split('/').at(-1)!)
    if (countries.has(row['fr']!.value) || files.has(file)) continue
    countries.add(row['fr']!.value)
    files.set(file, row)
  }
  const pages = new Map<string, Page>()
  const names = [...files.keys()]
  for (let i = 0; i < names.length; i += 25) {
    const titles = names.slice(i, i + 25).map((name) => `File:${name}`)
    const about = await download(
      'https://commons.wikimedia.org/w/api.php?' +
        new URLSearchParams({
          action: 'query',
          format: 'json',
          formatversion: '2',
          prop: 'videoinfo',
          viprop: 'url|derivatives|extmetadata',
          viextmetadatafilter: 'LicenseShortName|Artist',
          titles: titles.join('|'),
        }),
    )
    const { query } = JSON.parse(about) as { query: { pages: Page[] } }
    for (const page of query.pages) pages.set(page.title.replace(/^File:/, ''), page)
  }

  mkdirSync(join(out, 'media'), { recursive: true })
  const questions: Record<Lang, object[]> = { fr: [], en: [] }
  const credits: string[] = []
  const left: string[] = []
  for (const [file, row] of files) {
    const info = pages.get(file.replaceAll('_', ' '))?.videoinfo?.[0]
    const licence = text(info?.extmetadata?.['LicenseShortName']?.value)
    const { fr, en, anthem, titleFr, titleEn, links } = row
    if (!info || !free.test(licence)) {
      left.push(`${en!.value}: ${licence || 'no licence stated'}`)
      continue
    }
    const id = `anthem-${anthem!.value.split('/').at(-1)}`
    const media = `${id}.mp3`
    const small = info.derivatives?.find(({ type }) => type?.startsWith('audio/mpeg'))
    try {
      if (!existsSync(join(out, 'media', media))) {
        await cut(small?.src ?? info.url, 0, join(out, 'media', media))
      }
    } catch {
      left.push(`${en!.value}: not downloaded`)
      continue
    }
    const author = text(info.extmetadata?.['Artist']?.value).slice(0, 200) || 'unknown author'
    credits.push(`${en!.value}: ${author}, ${licence}, excerpt of ${info.descriptionurl}`)
    // The more a country is written about, the easier its anthem.
    const known = Number(links!.value)
    for (const [lang, answer, title] of [
      ['fr', fr!.value, titleFr?.value],
      ['en', en!.value, titleEn?.value],
    ] as const) {
      questions[lang].push({
        id,
        type: 'audio',
        theme: 'geography',
        difficulty: known > 380 ? 1 : known > 350 ? 2 : known > 320 ? 3 : known > 295 ? 4 : 5,
        text: lang === 'fr' ? 'De quel pays est-ce l’hymne ?' : 'Which country has this anthem?',
        answer,
        ...(title && title.length <= 200 && { explanation: title }),
        media,
        status: 'unverified',
      })
    }
  }
  const write = (name: string, content: unknown) =>
    writeFileSync(join(out, name), `${JSON.stringify(content, null, 2)}\n`)
  write('pack.json', {
    title: 'Hymnes nationaux',
    author: 'Wikimedia Commons',
    licence: 'the one of each recording, see CREDITS.txt',
    attribution: 'National anthems: recordings of Wikimedia Commons (https://commons.wikimedia.org).',
  })
  for (const lang of ['fr', 'en'] as const) write(`questions.${lang}.json`, { questions: questions[lang] })
  writeFileSync(join(out, 'CREDITS.txt'), `${credits.join('\n')}\n`)
  return { made: credits.length, left }
}
