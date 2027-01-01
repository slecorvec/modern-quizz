import { normalise } from '../../shared/typed.ts'
import { langs, type Lang } from '../../shared/types.ts'
import type { About, Download, Draft, Source } from '../source.ts'

/**
 * Film trailers and songs: Wikidata says which video of YouTube belongs to which work, YouTube
 * whether it can still be played inside another page. Nothing is downloaded from it.
 */
type Text = Record<Lang, string>
type Binding = Record<string, { value: string } | undefined>
type Both = Record<Lang, Draft[]>

interface Work {
  id: string
  links: number
  name: Text
  /** Candidate videos, the best one first. */
  videos: string[]
}
export interface Film extends Work {
  /** Other names the film goes by, accepted when they name no other. */
  also?: string[]
}
export interface Song extends Work {
  year: number
  /** Performers, covers included until a video says who it shows. */
  artists: Text[]
  french: boolean
}

/** How many questions of each pack and language. */
const size = 200
/** Songs of one performer in a pack: a round is not about one singer. */
const most = 5
/** Longest title: the one of a choice in the format. */
const longest = 60

const id = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1)
/** Misspelled or cut short in Wikidata's labels. */
const spelling = new Map([
  ['Billie Eillish', 'Billie Eilish'],
  ['Miley', 'Miley Cyrus'],
])
/** "mul" is the label Wikidata gives to a title that is the same in every language. */
const label = (entry: Binding, prefix = ''): Text => {
  const [fr, en, mul] = ['fr', 'en', 'mul'].map((lang) => entry[`${prefix}${lang}`]?.value ?? '')
  const spelt = (text: string) => spelling.get(text) ?? text
  return { fr: spelt(fr! || mul!), en: spelt(en! || mul!) }
}
const named = (name: Text) => langs.every((lang) => name[lang] !== '')
const labels = (item: string, prefix = '') =>
  ['fr', 'en', 'mul']
    .map((lang) => `OPTIONAL { ${item} rdfs:label ?${prefix}${lang} FILTER(LANG(?${prefix}${lang}) = "${lang}") }`)
    .join('\n')

/** The bindings of an answer, by item, the best known first. */
function byItem(json: string): [string, Binding[]][] {
  const { results } = JSON.parse(json) as { results: { bindings: Binding[] } }
  const items = Map.groupBy(results.bindings, (entry) => id(entry['item']!.value))
  const links = (entries: Binding[]) => Number(entries[0]!['links']!.value)
  return [...items].sort(([a, x], [b, y]) => links(y) - links(x) || (a < b ? -1 : 1))
}

/** Preferred statements first, then a video in English, in French, or with no language said. */
const spoken = ['Q1860', 'Q150', '']
function videosOf(entries: Binding[]): string[] {
  const rank = (entry: Binding) => {
    const language = spoken.indexOf(id(entry['language']?.value ?? ''))
    return `${entry['rank']!.value.endsWith('PreferredRank') ? 0 : 1}${language < 0 ? 9 : language}`
  }
  const sorted = entries
    .filter((entry) => !entry['language'] || spoken.includes(id(entry['language'].value)))
    .map((entry) => ({ video: entry['video']!.value, key: rank(entry) + entry['video']!.value }))
    .filter(({ video }) => /^[A-Za-z0-9_-]{11}$/.test(video))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
  return [...new Set(sorted.map(({ video }) => video))]
}

const article = (lang: Lang) =>
  `OPTIONAL { ?${lang}page schema:about ?item; schema:isPartOf <https://${lang}.wikipedia.org/>; schema:name ?${lang}title }`

export const filmQuery = `SELECT ?item ?links ?video ?rank ?language ?fr ?en ?mul ?frtitle ?entitle WHERE {
?item p:P1651 ?statement . ?statement pq:P3831 wd:Q622550; ps:P1651 ?video; wikibase:rank ?rank
FILTER(?rank != wikibase:DeprecatedRank)
?item wikibase:sitelinks ?links FILTER(?links >= 20)
FILTER EXISTS { ?item wdt:P31/wdt:P279* wd:Q11424 }
OPTIONAL { ?statement pq:P407 ?language }
${labels('?item')}
${langs.map(article).join('\n')}
}`

/**
 * The films known enough, video or not, that bear one of these names: "Predator" names one, so it
 * names no sequel of it.
 */
export const namesQuery = (names: string[]) => `SELECT ?item ?links ?fr ?en ?mul WHERE {
VALUES ?said { ${names.flatMap((name) => ['fr', 'en', 'mul'].map((lang) => `${JSON.stringify(name)}@${lang}`)).join(' ')} }
?item rdfs:label ?said; wdt:P31 wd:Q11424; wikibase:sitelinks ?links FILTER(?links >= 20)
${labels('?item')}
}`
/** The films known enough whose title has a colon: what comes before it often names a series. */
export const subtitledQuery = `SELECT ?item ?links ?fr ?en ?mul WHERE {
?item wikibase:sitelinks ?links FILTER(?links >= 20)
?item wdt:P31 wd:Q11424; rdfs:label ?said FILTER(LANG(?said) IN ("fr", "en", "mul") && CONTAINS(?said, ":"))
${labels('?item')}
}`
export const readNames = (json: string) =>
  byItem(json).map(([item, entries]) => ({ id: item, name: label(entries[0]!) }))

/** National and other anthems, carols, children's songs, nursery rhymes and traditional songs. */
const traditional = ['Q23691', 'Q484692', 'Q541947', 'Q493169', 'Q503354', 'Q943929', 'Q1123037']

/** A song with its video, its performers, and every date Wikidata gives it. */
export const songQuery = (which: string) => `SELECT DISTINCT ?item ?links ?video ?rank ?language ?fr ?en ?mul
?performer ?artist_fr ?artist_en ?artist_mul ?date ?precision ?made ?french WHERE {
${which}
VALUES ?type { wd:Q7366 wd:Q134556 wd:Q105543609 } ?item wdt:P31 ?type .
MINUS { VALUES ?no { ${traditional.map((one) => `wd:${one}`).join(' ')} } ?item wdt:P31|wdt:P136 ?no }
?item p:P1651 ?statement . ?statement ps:P1651 ?video; wikibase:rank ?rank FILTER(?rank != wikibase:DeprecatedRank)
OPTIONAL { ?statement pq:P407 ?language }
?item wdt:P175 ?performer .
?item p:P577 ?published . ?published wikibase:rank ?kept; psv:P577 ?time FILTER(?kept != wikibase:DeprecatedRank)
?time wikibase:timeValue ?date; wikibase:timePrecision ?precision .
OPTIONAL { ?item wdt:P571 ?made }
BIND(EXISTS { ?item wdt:P407 wd:Q150 } && !EXISTS { ?item wdt:P407 wd:Q1860 } AS ?french)
${labels('?item')}
${labels('?performer', 'artist_')}
}`
const known = songQuery('?item wikibase:sitelinks ?links FILTER(?links >= 20)')
const inFrench = songQuery('?item wdt:P407 wd:Q150; wikibase:sitelinks ?links FILTER(?links >= 3)')

/** The title of an article, without what tells it apart from its namesakes: "(film, 2025)". */
const titled = (entry: Binding, lang: Lang) =>
  entry[`${lang}title`]?.value.replace(/\s*\((?:[^()]*\bfilm\b[^()]*|\d{4})\)$/i, '') ?? ''

export function readFilms(json: string): Film[] {
  return byItem(json).flatMap(([item, entries]) => {
    const said = label(entries[0]!)
    // In French, the label is often a working or an English title: the article has the released one.
    // In English the label is right, and the article only gives one more way to say it.
    const name = { fr: titled(entries[0]!, 'fr') || said.fr, en: said.en }
    const also = [said.fr, titled(entries[0]!, 'en')].filter((one) => one !== '')
    const videos = videosOf(entries)
    if (!named(name) || langs.some((lang) => name[lang].length > longest) || videos.length === 0) return []
    return [{ id: item, links: Number(entries[0]!['links']!.value), name, also, videos }]
  })
}

/**
 * The other dates that bear on the year of a song: of an album that holds it and of a video, which
 * may show it was out before, and of the singles its performer released before and after it.
 */
export const datesQuery = (items: string[]) => `SELECT ?item ?kind (MIN(?at) AS ?date) WHERE {
VALUES ?item { ${items.map((item) => `wd:${item}`).join(' ')} }
{ { ?item wdt:P361 ?other } UNION { ?other wdt:P658 ?item } BIND("out" AS ?kind)
  ?item wdt:P175 ?performer . ?other wdt:P175 ?performer; wdt:P577 ?at }
UNION { ?item p:P1651 ?other . ?other pq:P577 ?at BIND("out" AS ?kind) }
UNION { { ?item wdt:P155 ?other BIND("previous" AS ?kind) } UNION { ?item wdt:P156 ?other BIND("next" AS ?kind) }
  ?item wdt:P175 ?performer . ?other wdt:P175 ?performer; wdt:P577 ?at }
} GROUP BY ?item ?other ?kind`

const year = (date: string) => Number(/^\d+/.exec(date)?.[0])

/** Songs whose year the other dates of Wikidata do not contradict. */
export function undisputed(songs: Song[], json: string): Song[] {
  const { results } = JSON.parse(json) as { results: { bindings: Binding[] } }
  const disputed = new Set<string>()
  const years = new Map(songs.map((song) => [song.id, song.year]))
  for (const entry of results.bindings) {
    const item = id(entry['item']!.value)
    const gap = year(entry['date']!.value) - years.get(item)!
    const kind = entry['kind']!.value
    // A date it was out on may be no later; its neighbours may be a year off, not more.
    if (kind === 'out' ? gap < 0 : kind === 'previous' ? gap > 1 : gap < -1) disputed.add(item)
  }
  return songs.filter((song) => !disputed.has(song.id))
}

/** Only songs with one single year of release: several, or a vague one, make a disputed answer. */
export function readSongs(json: string): Song[] {
  return byItem(json).flatMap(([item, entries]) => {
    const name = label(entries[0]!)
    const videos = videosOf(entries)
    const years = new Set(entries.map((entry) => year(entry['date']!.value)))
    // A work written one year and released in another has two answers too.
    for (const { made } of entries) if (made) years.add(year(made.value))
    const vague = entries.some((entry) => Number(entry['precision']!.value) < 9)
    const performers = new Map(
      entries.map((entry) => [entry['performer']!.value, label(entry, 'artist_')]),
    )
    const [first = 0] = years
    const artists = [...performers].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, artist]) => artist)
    // Sung by more than three: a standard, and nobody knows whose video it is.
    if (!named(name) || vague || years.size !== 1 || first < 1900 || videos.length === 0) return []
    if (artists.length > 3 || !artists.every(named)) return []
    const french = entries[0]!['french']?.value === 'true'
    return [
      { id: item, links: Number(entries[0]!['links']!.value), name, videos, year: first, artists, french },
    ]
  })
}

interface Video {
  title: string
  author_name: string
}

/** What YouTube says of a video, or nothing when it is gone or cannot be played in another page. */
export async function embeddable(video: string, download: Download): Promise<Video | undefined> {
  const page = encodeURIComponent(`https://www.youtube.com/watch?v=${video}`)
  try {
    return JSON.parse(await download(`https://www.youtube.com/oembed?format=json&url=${page}`)) as Video
  } catch (error) {
    // Refused (401, 403, 404…); anything else is our trouble, not the video's: stop.
    if (/: 4(?!29)\d\d /.test((error as Error).message)) return undefined
    throw error
  }
}

/** Channels that sell whole films, not trailers. */
const shop = /^(?:youtube (?:movies?|films?)(?: ?(?:&|and|et) ?(?:tv|shows|séries))?|films? youtube|movies)$/i

/** Neither a film for sale, nor the advertisement of a channel for its own broadcast. */
export const trailer = ({ title, author_name }: Video) =>
  !shop.test(author_name.trim()) && !/(?<!\p{L})promo/iu.test(title) && !/\.(?:mp4|avi)$/i.test(title)

/** Letters and digits only: "The Beatles" is in "TheBeatlesVEVO". */
const squeezed = (text: string) => normalise(text).replace(/[^\p{L}\p{N}]/gu, '')
const others =
  /(?<![\p{L}])(?:live|cover(?:ed)?|karaoke|karaoké|reprise|tribute|instrumental|remix|concert|en public|parody|parodie)(?![\p{L}])/iu

/**
 * The performers in the order the video names them; none when it is not the song itself: its title
 * names the song, its title or its channel every performer, and it shows neither a year nor another
 * version.
 */
export function singers({ name, artists }: Song, { title, author_name }: Video): Text[] {
  if (/(?<!\d)(?:19|20)\d\d(?!\d)/.test(title)) return []
  const shown = squeezed(title)
  const song = langs.map((lang) => name[lang]).find((one) => shown.includes(squeezed(one)))
  // "Live and Let Die" is a title, not a concert.
  if (song === undefined || others.test(title.toLowerCase().replace(song.toLowerCase(), ' '))) return []
  const by = squeezed(`${title} ${author_name}`)
  const at = (artist: Text) => {
    const found = langs.map((lang) => by.indexOf(squeezed(artist[lang])))
    return Math.min(...found.filter((index) => index >= 0))
  }
  // A performer it does not name: one of the two is a cover, and the year may be the other's.
  if (artists.some((artist) => at(artist) === Infinity)) return []
  return artists.toSorted((a, b) => at(a) - at(b))
}

/** Keeps the songs whose video fits, no more than a few by the same performer. */
export function varied() {
  const sung = new Map<string, number>()
  return (song: Song, video: Video): Song | undefined => {
    const artists = singers(song, video)
    if (artists.length === 0 || artists.some(({ en }) => sung.get(en) === most)) return undefined
    for (const { en } of artists) sung.set(en, (sung.get(en) ?? 0) + 1)
    return { ...song, artists }
  }
}

/** The first works, in the given order, that have a video worth playing. One video, one work. */
async function playable<T extends Work>(
  works: T[],
  count: number,
  download: Download,
  /** The work as this video shows it, or nothing to refuse the video. */
  fits: (work: T, video: Video) => T | undefined,
  taken = new Set<string>(),
): Promise<(T & { video: string })[]> {
  const kept: (T & { video: string })[] = []
  for (const work of works) {
    if (kept.length === count) break
    // The same title twice (a remake, a cover) would make two identical choices: the best known only.
    const titles = langs.map((lang) => `${lang} ${normalise(work.name[lang])}`)
    if (titles.some((title) => taken.has(title))) continue
    for (const video of work.videos) {
      if (taken.has(video)) continue
      const found = await embeddable(video, download)
      const fitting = found && fits(work, found)
      if (!fitting) continue
      for (const key of [video, ...titles]) taken.add(key)
      kept.push({ ...fitting, video })
      break
    }
  }
  return kept
}

/** As in wikidata.ts: the best known third is easy, the last quarter hard. */
const difficulty = (index: number, count: number) => {
  const share = index / count
  return share < 0.35 ? 2 : share < 0.75 ? 3 : 4
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const numbered =
  '(?:\\d+(?:st|nd|rd|th|er|re|ère|e|ème)?|[ivxl]+|one|two|three|four|five|six|seven|eight|nine|ten|' +
  'un|une|deux|trois|quatre|cinq|sept|huit|neuf|dix|first|second|third|fourth|fifth|final|last|' +
  'première?|deuxième|seconde|troisième|quatrième|cinquième|dernière?|finale?)'
const piece = '(?:part|partie|chapter|chapitre|episode|épisode|volume|vol|tome)'
const onlyNumber = new RegExp(`^(?:(?:the|la|le) )?(?:${piece}(?: ${numbered})?|${numbered} ${piece})$`)
/** "Part Three", "2e partie", "Episode VIII": the place in a series, which names no film. */
const place = (text: string) => onlyNumber.test(text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim())
const firstPart = /[\s,:–—-]+(?:(?:part|chapter) (?:one|1|i)|(?:partie|chapitre) (?:une?|1|i)|(?:1re|1ère|première) partie)$/i

/**
 * What a film may also be called by: "Terminator 2" or "Judgment Day"; "Fallout" after the dash of
 * "Mission: Impossible – Fallout", whose colon belongs to the name of the series.
 */
const parts = (title: string) => {
  const whole = title.replace(/mission\s*:\s*impossible/i, 'Mission impossible')
  const colon = whole.split(/\s*:\s+|\s+:\s*/)
  const dash = whole.split(/\s+[–—-]\s+/)
  const rest = colon.slice(1).join(': ')
  const before = colon.length > 1 && !/ [–—-] /.test(rest) ? [colon[0]!] : []
  const after = [...(before.length > 0 ? [rest] : []), ...(dash.length > 1 ? [dash.at(-1)!] : [])]
  // "Dead Reckoning" for "Dead Reckoning Part One", as long as no other part bears the name.
  const shortened = [whole, ...after].filter((one) => firstPart.test(one)).map((one) => one.replace(firstPart, ''))
  return [...before, ...after, ...shortened.filter((one) => one !== dash[0])].filter((one) => !place(one))
}
/** What stands before the colon, whatever follows: the series, for all but its first film. */
const head = (title: string) => {
  const [first = '', ...rest] = title.replace(/mission\s*:\s*impossible/i, 'Mission impossible').split(/\s*:\s+|\s+:\s*/)
  return rest.length > 0 ? [first] : []
}
/**
 * The series, not the film: "Mission: Impossible" when the film is also "Mission: Impossible –
 * Fallout", "Avatar" when "Avatar: Fire and Ash" is also "Avatar 3".
 */
const series = (part: string, names: string[]) => {
  const short = normalise(part)
  return names.some((name) => {
    const whole = name.replace(/mission\s*:\s*impossible/i, 'Mission impossible')
    const [before = '', ...after] = whole.split(/\s+[–—-]\s+/)
    const long = normalise(name)
    return (
      (after.length > 0 && normalise(before) === short) ||
      (long !== short && long.startsWith(short) && /\d$/.test(long))
    )
  })
}
/** "Guardians of the Galaxy Vol. 2" is also typed without "Vol.". */
const unnumbered = (title: string) => title.replace(/\s+vol(?:ume|\.)?\s*(?=(?:\d+|[IVX]+)\b)/i, ' ')

const filmText: Text = {
  fr: 'De quel film vient cet extrait ?',
  en: 'Which film is this clip from?',
}

/** `all`: the films, in the pack or not, whose titles a part of title or another name must not be. */
export function filmDrafts(
  films: (Film & { video: string })[],
  all: Pick<Film, 'id' | 'name' | 'also'>[] = [],
): Both {
  const result: Both = { fr: [], en: [] }
  for (const lang of langs) {
    const other = lang === 'fr' ? 'en' : 'fr'
    // Every title and part of title, with the films that bear it.
    const bearers = new Map<string, Set<string>>()
    for (const film of [...films, ...all]) {
      for (const title of [...langs.map((one) => film.name[one]), ...(film.also ?? [])]) {
        for (const text of [title, ...parts(title), ...head(title)]) {
          const key = normalise(text)
          bearers.set(key, (bearers.get(key) ?? new Set()).add(film.id))
        }
      }
    }
    const own = (text: string) => (bearers.get(normalise(text))?.size ?? 1) === 1
    for (const [i, film] of films.entries()) {
      const answer = capital(film.name[lang])
      const accept = new Map<string, string>()
      const names = [answer, capital(film.name[other])]
      const also = (film.also ?? []).filter(own)
      const short = [...names, ...also]
        .flatMap(parts)
        .filter((part) => own(part) && !series(part, [...names, ...also]))
      const titles = [...names, ...also, ...short]
      for (const text of [...titles, ...titles.map(unnumbered)]) {
        const key = normalise(text)
        // "II" or "2" alone name no film.
        if (key.length > 2 && text.length <= longest) accept.set(key, capital(text))
      }
      accept.delete(normalise(answer))
      result[lang].push({
        id: `yt-${film.video}`,
        type: 'clip',
        theme: 'screen',
        difficulty: difficulty(i, films.length),
        text: filmText[lang],
        answer,
        ...(accept.size > 0 && { accept: [...accept.values()] }),
        youtube: film.video,
        source: `https://www.wikidata.org/wiki/${film.id}`,
        status: 'unverified',
      })
    }
  }
  return result
}

const yearText: Text = {
  fr: 'En quelle année est sortie cette chanson ?',
  en: 'In which year did this song come out?',
}

function songDraft(song: Song & { video: string }, lang: Lang, level: number): Draft {
  const artists = song.artists.map((artist) => artist[lang]).join(', ')
  const explanation = `${artists} — ${song.name[lang]}`
  return {
    id: `yt-${song.video}`,
    type: 'year',
    theme: 'music',
    difficulty: level,
    text: yearText[lang],
    answer: song.year,
    youtube: song.video,
    ...(explanation.length <= 200 && { explanation }),
    source: `https://www.wikidata.org/wiki/${song.id}`,
    status: 'unverified',
  }
}

/** A French song that few Wikipedias talk about is one level harder. */
const ranked = (songs: (Song & { video: string })[], lang: Lang) =>
  songs.map((song, i) => songDraft(song, lang, difficulty(i, songs.length) + (song.links < 10 ? 1 : 0)))

const about = (title: string, attribution: string): About => ({
  title,
  author: 'Knowledge Party',
  licence: 'CC0-1.0',
  attribution,
  version: '1',
})
const played =
  'Facts: Wikidata (https://www.wikidata.org), CC0. The videos are played by YouTube ' +
  '(https://www.youtube.com) and belong to their owners.'

export const youtubeFilms: Source = {
  about: about(
    'YouTube: films',
    `${played} The title of the video is hidden, against the terms of YouTube: switch this pack off ` +
      'to respect them.',
  ),

  async load(download) {
    const ask = (query: string) => download('https://query.wikidata.org/sparql', { query })
    const films = readFilms(await ask(filmQuery))
    const fits = (film: Film, video: Video) => (trailer(video) ? film : undefined)
    const kept = await playable(films, size, download, fits)
    const said = kept.flatMap(({ name, also = [] }) => [...langs.map((lang) => name[lang]), ...also])
    const names = [...new Set([...said, ...said.flatMap(parts)])].sort()
    const others = [...readNames(await ask(namesQuery(names))), ...readNames(await ask(subtitledQuery))]
    return filmDrafts(kept, others)
  },
}

export const youtubeYears: Source = {
  about: about('YouTube: songs', played),

  async load(download) {
    const ask = (query: string) => download('https://query.wikidata.org/sparql', { query })
    const listed = readSongs(await ask(known))
    const spoken = readSongs(await ask(inFrench)).filter((song) => song.french)
    const items = [...new Set([...listed, ...spoken].map(({ id }) => id))].sort()
    const dates = await ask(datesQuery(items))
    const songs = undisputed(listed, dates)
    const fits = varied()
    const french = await playable(
      undisputed(spoken, dates),
      Math.round(size / 3),
      download,
      fits,
    )
    // The French pack: one third in French, two thirds among the best known of the others.
    const titles = french.flatMap((song) => [
      song.video,
      ...langs.map((lang) => `${lang} ${normalise(song.name[lang])}`),
    ])
    const foreign = await playable(
      songs.filter((song) => !song.french),
      Math.min(size - french.length, french.length * 2),
      download,
      fits,
      new Set(titles),
    )
    const all = await playable(songs, size, download, varied())
    return {
      fr: [...ranked(french, 'fr'), ...ranked(foreign, 'fr')],
      en: ranked(all, 'en'),
    }
  },
}
