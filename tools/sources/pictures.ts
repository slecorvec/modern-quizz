import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { normalise } from '../../shared/typed.ts'
import type { Lang } from '../../shared/types.ts'
import type { Draft, Download, Source } from '../source.ts'

/**
 * "What is it?", in front of a picture. The items are chosen by hand in `pictures.txt`; their names, their
 * pictures and how well known they are come from Wikidata, and who made each picture from the data of
 * Wikimedia Commons. Only the address of a picture goes into the pack.
 */

type Text = Record<Lang, string>
const langs = ['fr', 'en'] as const

interface Subject {
  theme: string
  text: Text
}
const subjects: Record<string, Subject> = {
  person: { theme: 'people', text: { fr: 'Qui est cette personne ?', en: 'Who is this?' } },
  painting: { theme: 'general', text: { fr: 'Quel est ce tableau ?', en: 'Which painting is this?' } },
  monument: { theme: 'geography', text: { fr: 'Quel est ce lieu célèbre ?', en: 'Which famous place is this?' } },
  animal: { theme: 'animals', text: { fr: 'Quel est cet animal ?', en: 'Which animal is this?' } },
  dish: { theme: 'food', text: { fr: 'Qu’est-ce qui se mange ici ?', en: 'What food is this?' } },
  film: { theme: 'screen', text: { fr: 'Quel est ce film ?', en: 'Which film is this?' } },
  game: { theme: 'video-games', text: { fr: 'Quel est ce jeu vidéo ?', en: 'Which video game is this?' } },
}
const pokemon: Subject = {
  theme: 'pokemon',
  text: { fr: 'Quel est ce Pokémon ?', en: 'Which Pokémon is this?' },
}

/** `Q780 chicken = Poule, Coq | Chicken, Hen`: the names of Wikidata are not always those that people use. */
export interface Chosen {
  id: string
  subject: string
  /** The answer, then what is accepted too. */
  names: Partial<Record<Lang, string[]>>
}
export function readChosen(file: string): Chosen[] {
  const list: Chosen[] = []
  let subject = ''
  for (const line of file.split('\n')) {
    subject = /^\[(\w+)\]$/.exec(line)?.[1] ?? subject
    const [, id, rest = ''] = /^(Q\d+)\b(.*)$/.exec(line) ?? []
    if (!id) continue
    const [fr, en] = (rest.split(' = ')[1] ?? '')
      .split('|')
      .map((names) => names.split(',').map((name) => name.trim()).filter(Boolean))
    list.push({ id, subject, names: { ...(fr?.length && { fr }), ...(en?.length && { en }) } })
  }
  return list
}

/** What Wikidata says of an item. */
interface Item {
  links: number
  names: Partial<Record<string, string>>
  others: Partial<Record<string, string[]>>
  images: string[]
  makers: Partial<Record<string, string>>
  film?: number
  steam?: number
  number?: number
}

const service = 'https://query.wikidata.org/sparql'
type Binding = Record<string, { value: string } | undefined>
const bindings = (json: string) => (JSON.parse(json) as { results: { bindings: Binding[] } }).results.bindings

/** One line per fact: an item can have many pictures and many names without multiplying them. */
const facts = (which: string) => `SELECT ?item ?links ?what ?text (LANG(?text) AS ?lang) WHERE {
${which}
?item wikibase:sitelinks ?links .
{ ?item rdfs:label ?text BIND("name" AS ?what) }
UNION { ?item skos:altLabel ?text BIND("other" AS ?what) }
UNION { ?item wdt:P18 ?text BIND("image" AS ?what) }
UNION { ?item wdt:P170/rdfs:label ?text BIND("maker" AS ?what) }
UNION { ?item wdt:P4947 ?text BIND("film" AS ?what) }
UNION { ?item wdt:P1733 ?text BIND("steam" AS ?what) }
UNION { ?item wdt:P1685 ?text BIND("number" AS ?what) }
FILTER(!isLiteral(?text) || LANG(?text) IN ("", "fr", "en", "mul"))
}`

export function readItems(json: string): Map<string, Item> {
  const items = new Map<string, Item>()
  // Whatever the order of the answer, the same pack.
  const lines = bindings(json).map((entry) => {
    const get = (name: string) => entry[name]?.value ?? ''
    return { id: get('item').split('/').at(-1)!, links: Number(get('links')), what: get('what'), text: get('text'), lang: get('lang') }
  })
  lines.sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0))
  for (const { id, links, what, text, lang } of lines) {
    const item = items.get(id) ?? { links, names: {}, others: {}, images: [], makers: {} }
    items.set(id, item)
    if (what === 'name') item.names[lang] = text
    if (what === 'other') (item.others[lang] ??= []).push(text)
    if (what === 'maker') item.makers[lang] ??= text
    if (what === 'image') item.images.push(text)
    if (what === 'film') item.film ??= Number(text)
    if (what === 'steam') item.steam ??= Number(text)
    if (what === 'number') item.number ??= Number(text)
  }
  return items
}

/** `mul`: a name that is the same in most languages. */
const nameIn = (names: Partial<Record<string, string>>, lang: Lang) => names[lang] ?? names['mul']

/** What the data of Commons says of a picture. */
interface Photo {
  width: number
  author?: string
  licence?: string
}
const commons = 'https://qlever.dev/api/wikimedia-commons'
const photos = (addresses: string[]) => `PREFIX schema: <http://schema.org/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
SELECT ?image ?width ?author ?licence ?status WHERE {
VALUES ?image { ${addresses.map((address) => `<${address}>`).join(' ')} }
?file schema:url ?image ; schema:width ?width .
OPTIONAL { ?file p:P170 ?by . ?by pq:P2093 ?author }
OPTIONAL { ?file wdt:P275 ?licence }
OPTIONAL { ?file wdt:P6216 ?status }
}`
const labels = (ids: string[]) => `SELECT ?item ?text WHERE {
VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
?item rdfs:label ?text FILTER(LANG(?text) = "en")
}`
/** "Creative Commons Attribution-ShareAlike 4.0 International": CC BY-SA 4.0. */
export const shortLicence = (name: string) =>
  name
    .replace(/^Creative Commons /, 'CC ')
    .replace(/^CC Attribution/, 'CC BY')
    .replace(/[- ]NonCommercial/i, '-NC')
    .replace(/[- ]Share[- ]?Alike/i, '-SA')
    .replace(/^CC CC0.*$|^CC Zero.*$/, 'CC0')
    .replace(/ (?:International|Unported|Generic)$/, '')

const publicDomain = 'Q19652'
/** The names of licences that people can read. */
const known = /^(?:CC BY(?:-SA)? [\d.]+|CC0|CC BY(?:-SA)?|GNU|public domain|Attribution|Free Art)/i

export function readPhotos(json: string, names: Map<string, string>): Map<string, Photo> {
  const found = new Map<string, Photo>()
  for (const entry of bindings(json)) {
    const image = entry['image']!.value
    const photo = found.get(image) ?? { width: Number(entry['width']!.value) }
    found.set(image, photo)
    const id = (name: string) => entry[name]?.value.split('/').at(-1) ?? ''
    // A picture under two licences: the lighter one, in the order of their names.
    const licence = id('status') === publicDomain ? 'public domain' : names.get(id('licence'))
    if (licence && known.test(licence) && !(photo.licence && photo.licence <= licence)) photo.licence = licence
    const author = entry['author']?.value.replace(/'{2,}/g, '').replace(/\s+/g, ' ').trim()
    if (author && author.length <= 80 && !(photo.author && photo.author <= author)) photo.author = author
  }
  return found
}

/** The widths that Commons makes for everybody. */
const widths = [960, 500]
/** Below, there is nothing to see on a large screen. */
const least = 250
/** A photo by its address: the page of the file gives its name, and its name the folder of its copies. */
export function photoOf(page: string, { width }: Photo): { url: string; file: string } | null {
  const file = decodeURIComponent(page.slice(page.lastIndexOf('/') + 1)).replaceAll(' ', '_')
  // A drawing or a map says its name, and the copy of a file with a long name has another address.
  if (width < least || !/\.(?:jpe?g|png)$/i.test(file) || Buffer.byteLength(file) > 150) return null
  const hash = createHash('md5').update(file).digest('hex')
  const name = encodeURIComponent(file)
  const wanted = widths.find((one) => one < width)
  const [folder, copy] = wanted ? ['commons/thumb', `/${wanted}px-${name}`] : ['commons', '']
  const url = `https://upload.wikimedia.org/wikipedia/${folder}/${hash[0]}/${hash.slice(0, 2)}/${name}${copy}`
  return { url, file: file.replaceAll('_', ' ') }
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const typographic = (text: string) => text.replaceAll("'", '’')

/** Without those that would be another answer of the same subject. */
function accepted(names: (string | undefined)[], answer: string, taken: Map<string, number>): string[] {
  const kept = new Map<string, string>()
  const own = normalise(answer)
  for (const name of names) {
    if (!name || name.length > 60) continue
    const key = normalise(name)
    // One or two letters are the beginning of anything.
    if (key.length < 3 || key === own || kept.has(key) || taken.has(key)) continue
    kept.set(key, typographic(name))
  }
  return [...kept.values()].slice(0, 12)
}

/** The names that are enough: "Einstein", and "Avengers" for "Avengers: Endgame". */
function short(subject: string, name: string): string | undefined {
  if (subject === 'person') {
    const last = name.split(' ').at(-1)!
    return last.length >= 4 && last !== name ? last : undefined
  }
  if (subject === 'film' || subject === 'game') return /^(.{4,}?)(?: ?:|, épisode| \u2013) /.exec(name)?.[1]
  return undefined
}

/** The best known fifth: 1. The least known one: 5. */
const levelOf = (rank: number, count: number) => 1 + Math.floor((5 * rank) / count)

type Both = Record<Lang, Draft[]>

/** One question per item that has a name in both languages and a picture, best known first. */
export function questionsOf(chosen: Chosen[], items: Map<string, Item>, about: Map<string, Photo>): Both {
  const result: Both = { fr: [], en: [] }
  for (const [name, subject] of Object.entries(subjects)) {
    const ready = new Map(
      chosen
        .filter((one) => one.subject === name)
        .flatMap((one) => {
          const item = items.get(one.id)
          const picture = item && pictureOf(name, item, about)
          const names = langs.map((lang) => one.names[lang] ?? (item && nameIn(item.names, lang)))
          return picture && names.every(Boolean) ? [[one.id, { ...one, item, picture }] as const] : []
        }),
    )
    const list = [...ready.values()].sort((a, b) => b.item.links - a.item.links || (a.id < b.id ? -1 : 1))
    for (const lang of langs) {
      const answers = list.map(({ names, item }) => typographic(capital(names[lang]?.[0] ?? nameIn(item.names, lang)!)))
      const taken = new Map<string, number>()
      const shorts = answers.map((answer) => short(name, answer))
      const count = (key: string) => taken.set(key, (taken.get(key) ?? 0) + 1)
      for (const answer of answers) count(normalise(answer))
      // "King" is neither Martin Luther nor Stephen.
      const twice = new Set(
        name === 'person' ? shorts.filter((one, i) => one && shorts.indexOf(one) !== i) : [],
      )
      for (const [i, { id, names, item, picture }] of list.entries()) {
        const answer = answers[i]!
        if (answers.indexOf(answer) !== i) continue
        const accept = accepted(
          [
            ...(names[lang]?.slice(1) ?? []),
            twice.has(shorts[i]) ? undefined : shorts[i],
            nameIn(item.names, lang),
            // The title in its own language, or the English name of a dish.
            nameIn(item.names, lang === 'fr' ? 'en' : 'fr'),
            ...(item.others[lang] ?? []),
          ],
          answer,
          taken,
        )
        const maker = nameIn(item.makers, lang)
        const by = lang === 'fr' ? 'Peint par' : 'Painted by'
        result[lang].push({
          id: `${id}-${name}`,
          type: 'picture',
          theme: subject.theme,
          difficulty: levelOf(i, list.length),
          text: typographic(subject.text[lang]),
          answer,
          ...(accept.length > 0 && { accept }),
          ...picture[lang],
          ...(name === 'painting' && maker && { explanation: `${by} ${typographic(maker)}.` }),
          source: `https://www.wikidata.org/wiki/${id}`,
          status: 'unverified',
        })
      }
    }
  }
  return result
}

type Shown = Pick<Draft, 'url' | 'tmdb' | 'credit'>
function pictureOf(subject: string, item: Item, about: Map<string, Photo>): Record<Lang, Shown> | null {
  const both = (shown: Shown) => ({ fr: shown, en: shown })
  if (subject === 'film') return item.film ? both({ tmdb: item.film }) : null
  if (subject === 'game') {
    // The widest picture of the shop, the only one without the title.
    const folder = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps'
    return item.steam ? both({ url: `${folder}/${item.steam}/library_hero.jpg` }) : null
  }
  // The first one that is large enough, or else the largest.
  const width = (page: string) => Math.min(about.get(page)?.width ?? 0, widths.at(-1)! + 1)
  for (const page of item.images.toSorted((a, b) => width(b) - width(a))) {
    const photo = about.get(page)
    const found = photo && photoOf(page, photo)
    if (!found) continue
    // The paintings are chosen among those whose painter died long ago.
    const painting = subject === 'painting'
    const credit = (free: string, maker?: string) => {
      const licence = painting || photo.licence === 'public domain' ? free : photo.licence
      // Without an author, the name of the file leads to its page, which says everything of it.
      return [maker ?? photo.author ?? found.file, licence, 'Wikimedia Commons'].filter(Boolean).join(', ')
    }
    const maker = (lang: Lang) => (painting ? nameIn(item.makers, lang) : undefined)
    return {
      fr: { url: found.url, credit: credit('domaine public', maker('fr')) },
      en: { url: found.url, credit: credit('public domain', maker('en')) },
    }
  }
  return null
}

/** The last number of each generation. */
const generations = [151, 251, 386, 493, 649, 721, 809, 905, 1025]
const perGeneration = 20
/** The first half of a generation, its best known, then the others: never easier in a later one. */
const pokemonLevels = [[1, 2], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [4, 4], [4, 5], [5, 5]]
export function pokemonOf(items: Map<string, Item>): Both {
  const result: Both = { fr: [], en: [] }
  const artwork = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork'
  const all = [...items].sort(([a, x], [b, y]) => y.links - x.links || x.number! - y.number! || (a < b ? -1 : 1))
  const seen = new Set<number>()
  for (const [index, last] of generations.entries()) {
    const own = all.filter(([, { number = 0, names }]) => {
      if (number > last || number <= (generations[index - 1] ?? 0) || seen.has(number)) return false
      if (!langs.every((lang) => nameIn(names, lang))) return false
      return seen.add(number)
    })
    for (const [i, [id, { number, names }]] of own.slice(0, perGeneration).entries()) {
      for (const lang of langs) {
        const answer = typographic(nameIn(names, lang)!)
        const other = typographic(nameIn(names, lang === 'fr' ? 'en' : 'fr')!)
        result[lang].push({
          id: `${number}-pokemon`,
          type: 'picture',
          theme: pokemon.theme,
          // The same in both languages: it is never shown, it names a group.
          subtheme: `Génération ${index + 1}`,
          difficulty: pokemonLevels[index]![i < perGeneration / 2 ? 0 : 1]!,
          text: pokemon.text[lang],
          answer,
          ...(normalise(other) !== normalise(answer) && { accept: [other] }),
          url: `${artwork}/${number}.png`,
          effect: i % 2 === 0 ? 'silhouette' : 'blur',
          source: `https://www.wikidata.org/wiki/${id}`,
          status: 'unverified',
        })
      }
    }
  }
  return result
}

async function load(download: Download): Promise<Both> {
  const chosen = readChosen(readFileSync(new URL('pictures.txt', import.meta.url), 'utf8'))
  const items = new Map<string, Item>()
  for (const subject of Object.keys(subjects)) {
    const ids = chosen.filter((one) => one.subject === subject).map(({ id }) => `wd:${id}`)
    const query = facts(`VALUES ?item { ${ids.join(' ')} }`)
    for (const [id, item] of readItems(await download(service, { query }))) items.set(id, item)
  }
  const pages = [...items.values()].flatMap(({ images }) => images)
  const about = await download(commons, { query: photos(pages) })
  const licences = new Set(bindings(about).flatMap(({ licence }) => licence?.value.split('/').at(-1) ?? []))
  const names = new Map(
    bindings(await download(service, { query: labels([...licences].sort()) })).map(
      ({ item, text }) => [item!.value.split('/').at(-1)!, shortLicence(text!.value)] as const,
    ),
  )
  const some = questionsOf(chosen, items, readPhotos(about, names))
  const numbered = 'hint:Query hint:optimizer "None" . ?item wdt:P1685 ?any .'
  const monsters = pokemonOf(readItems(await download(service, { query: facts(numbered) })))
  return { fr: [...some.fr, ...monsters.fr], en: [...some.en, ...monsters.en] }
}

export const pictures: Source = {
  about: {
    title: 'Images mystères',
    author: 'Wikidata',
    licence: 'CC0-1.0',
    attribution:
      'Hidden pictures: facts from Wikidata (CC0); photos of Wikimedia Commons, credited one by one; Pokémon from PokéAPI; games from Steam. No picture is copied: each one stays under its own licence.',
  },
  load,
}
