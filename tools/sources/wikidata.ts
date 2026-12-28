import { normalise } from '../../shared/typed.ts'
import type { Lang } from '../../shared/types.ts'
import { shuffled, type Download, type Draft, type Source } from '../source.ts'

/**
 * Questions written from facts. Each table is one request; the more Wikipedias talk about an item,
 * the better known it is, hence the difficulty.
 */
export interface Row {
  id: string
  name: Text
  links: number
  /** Author, capital, developer…: absent from the tables of dates. */
  value?: { id: string; name: Text }
  year?: number
  /** Rows of the same group make credible wrong choices for each other. */
  group?: string
}
type Text = Record<Lang, string>
type Write = Record<Lang, (...names: string[]) => string>

const bothNames = (item: string, name: string) =>
  (['fr', 'en'] as const)
    .map((lang) => `${item} rdfs:label ?${name}_${lang} FILTER(LANG(?${name}_${lang}) = "${lang}")`)
    .join('\n')

interface Query {
  /** What the item is, on `?item`; may bind `?value`, `?literal`, `?date` and `?group`. */
  where: string
  links: number
  value?: boolean
  date?: boolean
}

export function sparql({ where, links, value, date }: Query): string {
  const extra = [
    value && '?value ?value_fr ?value_en',
    date && '(MIN(YEAR(?date)) AS ?year)',
    where.includes('?group') && '(MIN(?group) AS ?set)',
    where.includes('?literal') && '(SAMPLE(?literal) AS ?word) (COUNT(DISTINCT ?literal) AS ?words)',
  ]
  return `SELECT ?item ?item_fr ?item_en ?links ${extra.filter(Boolean).join(' ')} WHERE {
${where} .
?item wikibase:sitelinks ?links FILTER(?links > ${links})
${bothNames('?item', 'item')}
${value ? bothNames('?value', 'value') : ''}
} GROUP BY ?item ?item_fr ?item_en ?links ${value ? '?value ?value_fr ?value_en' : ''}`
}

type Binding = Record<string, { value: string } | undefined>

/** Rows of an answer, best known first. An item with two values has no single right answer: out. */
export function readRows(json: string): Row[] {
  const { results } = JSON.parse(json) as { results: { bindings: Binding[] } }
  const rows = new Map<string, Row | null>()
  const id = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1)
  for (const entry of results.bindings) {
    const get = (name: string) => entry[name]?.value ?? ''
    const item = id(get('item'))
    const name = { fr: get('item_fr'), en: get('item_en') }
    if (/[([]/.test(name.fr + name.en)) continue
    const row: Row = { id: item, name, links: Number(get('links')) }
    if (entry['value']) {
      row.value = { id: id(get('value')), name: { fr: get('value_fr'), en: get('value_en') } }
    }
    const word = get('word')
    if (word) row.value = { id: word, name: { fr: word, en: word } }
    if (entry['year']) row.year = Number(get('year'))
    if (entry['set']) row.group = id(get('set'))
    rows.set(item, rows.has(item) || Number(get('words')) > 1 ? null : row)
  }
  return [...rows.values()]
    .filter((row): row is Row => row !== null)
    .sort((a, b) => b.links - a.links || (a.id < b.id ? -1 : 1))
}

/** Best known third: easy. Last quarter: hard. */
const difficulty = (rows: Row[], row: Row) => {
  const share = rows.indexOf(row) / rows.length
  return share < 0.35 ? 2 : share < 0.75 ? 3 : 4
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const page = (id: string) => `https://www.wikidata.org/wiki/${id}`

/** Credible wrong choices: same group, else same period, else any. */
function neighbours(rows: Row[], row: Row): Row[] {
  const group = rows.filter((other) => row.group && other.group === row.group)
  if (group.length > 8) return group
  if (row.year === undefined) return rows
  const gap = ({ year = Infinity }: Row) => Math.abs(year - row.year!)
  return rows.toSorted((a, b) => gap(a) - gap(b)).slice(0, 24)
}

type Both = Record<Lang, Draft[]>
const langs = ['fr', 'en'] as const

interface Kind {
  name: string
  theme: string
  count: number
  text: Write
}
const base = (kind: Kind, id: string, level: number, source: string) => ({
  id: `wd-${kind.name}-${id}`,
  theme: kind.theme,
  difficulty: Math.min(level, 5),
  source,
  status: 'unverified' as const,
})

/** "Who made this?": the answer is the value, or the item itself when `reverse`. */
export function choices(rows: Row[], kind: Kind & { reverse?: boolean }): Both {
  const result: Both = { fr: [], en: [] }
  for (const row of rows) {
    if (result.fr.length === kind.count) break
    if (!row.value) continue
    const asked = kind.reverse ? row.value.name : row.name
    const answer = kind.reverse ? row.name : row.value.name
    const others = new Map<string, Text>()
    for (const other of shuffled(neighbours(rows, row), row.id, ({ id }) => id)) {
      if (other.value!.id === row.value.id) continue
      others.set(kind.reverse ? other.id : other.value!.id, kind.reverse ? other.name : other.value!.name)
      if (others.size === 3) break
    }
    if (others.size < 3 || langs.some((lang) => givesAway(asked[lang], answer[lang]))) continue
    for (const lang of langs) {
      result[lang].push({
        ...base(kind, row.id, difficulty(rows, row), page(row.id)),
        type: 'choice',
        text: kind.text[lang](capital(asked[lang]), String(row.year ?? '')),
        answer: capital(answer[lang]),
        wrong: [...others.values()].map((name) => capital(name[lang])),
      })
    }
  }
  return result
}

/** "In which year?": the wrong choices are close, without being closer than two years. */
export function years(rows: Row[], kind: Kind): Both {
  const result: Both = { fr: [], en: [] }
  // "The 1973 oil crisis" gives its year away.
  const asked = rows.filter(({ year, name }) => year! > 0 && !/\d{3}/.test(name.fr + name.en))
  for (const row of asked.slice(0, kind.count)) {
    const year = row.year!
    const gaps = shuffled([-23, -14, -8, -5, -3, 3, 5, 8, 14, 23], row.id, String)
    const wrong = gaps.map((gap) => year + gap).filter((other) => other <= new Date().getFullYear())
    for (const lang of langs) {
      result[lang].push({
        ...base(kind, row.id, difficulty(rows, row) + 1, page(row.id)),
        type: 'choice',
        text: kind.text[lang](capital(row.name[lang])),
        answer: String(year),
        wrong: wrong.slice(0, 3).map(String),
      })
    }
  }
  return result
}

/** "This one made that one": one time in two with the value of another item. */
export function statements(rows: Row[], kind: Kind & { why: Write }): Both {
  const result: Both = { fr: [], en: [] }
  for (const [i, row] of shuffled(rows, kind.name, ({ id }) => id).slice(0, kind.count).entries()) {
    const answer = i % 2 === 0
    const other = shuffled(neighbours(rows, row), row.id, ({ id }) => id).find(
      ({ value }) => value!.id !== row.value!.id,
    )
    const said = answer ? row.value! : other!.value!
    for (const lang of langs) {
      result[lang].push({
        ...base(kind, row.id, difficulty(rows, row), page(row.id)),
        type: 'truefalse',
        text: capital(kind.text[lang](capital(row.name[lang]), said.name[lang])),
        answer,
        ...(!answer && { explanation: capital(kind.why[lang](row.value!.name[lang])) }),
      })
    }
  }
  return result
}

/** "This came before that": the closer the dates, the harder. */
export function orders(rows: Row[], kind: Kind): Both {
  const result: Both = { fr: [], en: [] }
  const dated = rows.filter(({ year }) => year! > 0)
  const mixed = shuffled(dated, kind.name, ({ id }) => id)
  for (let i = 0; i + 1 < mixed.length && result.fr.length < kind.count; i += 2) {
    const [first, second] = [mixed[i]!, mixed[i + 1]!]
    const gap = Math.abs(first.year! - second.year!)
    if (gap < 3) continue
    const level = Math.max(difficulty(rows, first), difficulty(rows, second)) + (gap < 10 ? 1 : 0)
    for (const lang of langs) {
      const names = [first, second].map(({ name }) => capital(name[lang]))
      const colon = lang === 'fr' ? ' : ' : ': '
      const dates = [first, second].map(({ year }, n) => `${names[n]}${colon}${year}.`).join(' ')
      result[lang].push({
        ...base(kind, `${first.id}-${second.id}`, level, page(first.id)),
        type: 'truefalse',
        text: kind.text[lang](...names),
        answer: first.year! < second.year!,
        ...(dates.length <= 200 && { explanation: dates }),
      })
    }
  }
  return result
}

/** "These two countries touch": the false pairs have a neighbour in common. */
export function borders(countries: Row[], touching: Set<string>, kind: Kind): Both {
  const result: Both = { fr: [], en: [] }
  const touch = (a: Row, b: Row) => touching.has(`${a.id}-${b.id}`) || touching.has(`${b.id}-${a.id}`)
  for (const [i, country] of countries.slice(0, kind.count).entries()) {
    const answer = i % 2 === 0
    const next = countries.filter((row) => row !== country && touch(country, row))
    const other = shuffled(countries, country.id, ({ id }) => id).find((row) =>
      answer
        ? next.includes(row)
        : row !== country && !next.includes(row) && next.some((common) => touch(common, row)),
    )
    if (!other) continue
    for (const lang of langs) {
      result[lang].push({
        ...base(kind, `${country.id}-${other.id}`, difficulty(countries, country), page(country.id)),
        type: 'truefalse',
        text: kind.text[lang](capital(country.name[lang]), capital(other.name[lang])),
        answer,
      })
    }
  }
  return result
}

/** "Algiers" gives "Algeria" away, and an album may bear the name of its singer. */
function givesAway(asked: string, answer: string): boolean {
  const [a, b] = [normalise(asked), normalise(answer)]
  return a.includes(b) || b.includes(a) || a.slice(0, 4) === b.slice(0, 4)
}

const state = `?item wdt:P31 wd:Q3624078 MINUS { ?item wdt:P576 [] }`
const born = (occupation: string, links: number): Query => ({
  where: `?item wdt:P106 wd:${occupation}; p:P569/psv:P569 ?birth.
?birth wikibase:timePrecision ?precision; wikibase:timeValue ?date FILTER(?precision >= 9)`,
  links,
  date: true,
})
const birth: Write = {
  fr: (a, b) => `${a} a vu le jour avant ${b}.`,
  en: (a, b) => `${a} was born before ${b}.`,
}
const released: Write = {
  fr: (a, b) => `« ${a} » est sorti avant « ${b} ».`,
  en: (a, b) => `“${a}” came out before “${b}”.`,
}

/** The request of each table. */
const tables = {
  countries: {
    where: `${state} ?item wdt:P36 ?value; wdt:P30 ?group`,
    links: 100,
    value: true,
  },
  films: {
    where: `?item wdt:P31 wd:Q11424; wdt:P57 ?value; wdt:P577 ?date`,
    links: 60,
    value: true,
    date: true,
  },
  games: {
    where: `?item wdt:P31 wd:Q7889; wdt:P178 ?value; wdt:P577 ?date`,
    links: 35,
    value: true,
    date: true,
  },
  // By literary form (novel, play, short story, novella, poem): by class, the request is too slow.
  books: {
    where: `VALUES ?form { wd:Q8261 wd:Q25379 wd:Q49084 wd:Q149537 wd:Q5185279 }
?item wdt:P7937 ?form; wdt:P50 ?value; wdt:P577 ?date`,
    links: 45,
    value: true,
    date: true,
  },
  albums: {
    where: `?item wdt:P31 wd:Q482994; wdt:P175 ?value; wdt:P577 ?date`,
    links: 33,
    value: true,
    date: true,
  },
  elements: {
    where: `?item wdt:P31 wd:Q11344; wdt:P1086 ?number; wdt:P246 ?literal FILTER(?number <= 94)`,
    links: 60,
  },
  events: {
    where: `VALUES ?type { wd:Q178561 wd:Q198 wd:Q131569 wd:Q10931 wd:Q13418847 wd:Q188055 }
?item wdt:P31 ?type { ?item wdt:P585 ?date } UNION { ?item wdt:P580 ?date }`,
    links: 60,
    date: true,
  },
  gods: {
    where: `VALUES (?type ?literal) { (wd:Q22989102 "greek") (wd:Q11688446 "roman")
(wd:Q146083 "egyptian") (wd:Q16513881 "norse") (wd:Q979507 "hindu") } ?item wdt:P31 ?type`,
    links: 35,
  },
  singers: born('Q177220', 110),
  physicists: born('Q169470', 120),
} satisfies Record<string, Query>

export const wikidata: Source = {
  about: {
    title: 'Wikidata',
    author: 'Wikidata contributors',
    licence: 'CC0-1.0',
    attribution: 'Questions written from the facts of Wikidata (https://www.wikidata.org), CC0.',
    version: '1',
  },
  load: async (download) => build(await loadTables(download)),
}

type Tables = Record<keyof typeof tables, Row[]> & { borders: Set<string> }

async function loadTables(download: Download): Promise<Tables> {
  const ask = (query: string) => download('https://query.wikidata.org/sparql', { query })
  const rows = {} as Record<keyof typeof tables, Row[]>
  for (const [name, query] of Object.entries(tables) as [keyof typeof tables, Query][]) {
    rows[name] = readRows(await ask(sparql(query)))
  }
  const pairs = JSON.parse(
    await ask(`SELECT (CONCAT(STRAFTER(STR(?item), "/Q"), "-", STRAFTER(STR(?other), "/Q")) AS ?pair)
WHERE { ${state} ?item wdt:P47 ?other. ?other wdt:P31 wd:Q3624078 }`),
  ) as { results: { bindings: Binding[] } }
  const name = (pair = '') => pair.replace(/\d+/g, 'Q$&')
  return {
    ...rows,
    borders: new Set(pairs.results.bindings.map(({ pair }) => name(pair?.value))),
  }
}

const mythologies: Record<string, Text> = {
  greek: { fr: 'grecque', en: 'Greek' },
  roman: { fr: 'romaine', en: 'Roman' },
  egyptian: { fr: 'égyptienne', en: 'Egyptian' },
  norse: { fr: 'nordique', en: 'Norse' },
  hindu: { fr: 'hindoue', en: 'Hindu' },
}

/** Every question of the pack. The counts keep any table from filling a whole evening. */
export function build(tables: Tables): Both {
  const { countries, films, games, books, albums, elements, events } = tables
  const gods = tables.gods.map((row) => ({
    ...row,
    value: { id: row.value!.id, name: mythologies[row.value!.id]! },
  }))
  const only = (fr: (name: string) => string, en: (name: string) => string): Write => ({ fr, en })
  const parts = [
    choices(countries, {
      name: 'capital',
      theme: 'geography',
      count: 80,
      reverse: true,
      text: only(
        (name) => `Quel pays a pour capitale ${name} ?`,
        (name) => `Which country has ${name} as its capital?`,
      ),
    }),
    borders(countries, tables.borders, {
      name: 'border',
      theme: 'geography',
      count: 60,
      text: {
        fr: (a, b) => `Ces deux pays ont une frontière terrestre commune : ${a} et ${b}.`,
        en: (a, b) => `These two countries share a land border: ${a} and ${b}.`,
      },
    }),
    choices(films, {
      name: 'director',
      theme: 'screen',
      count: 60,
      text: {
        fr: (name, year) => `Qui a réalisé le film « ${name} » (${year}) ?`,
        en: (name, year) => `Who directed the film “${name}” (${year})?`,
      },
    }),
    orders(films, { name: 'films', theme: 'screen', count: 60, text: released }),
    choices(games, {
      name: 'studio',
      theme: 'video-games',
      count: 40,
      text: only(
        (name) => `Qui a développé le jeu « ${name} » ?`,
        (name) => `Who developed the game “${name}”?`,
      ),
    }),
    orders(games, { name: 'games', theme: 'video-games', count: 40, text: released }),
    choices(books, {
      name: 'author',
      theme: 'books',
      count: 70,
      text: only(
        (name) => `Qui a écrit « ${name} » ?`,
        (name) => `Who wrote “${name}”?`,
      ),
    }),
    statements(books, {
      name: 'written',
      theme: 'books',
      count: 40,
      text: {
        fr: (name, author) => `« ${name} » a été écrit par ${author}.`,
        en: (name, author) => `“${name}” was written by ${author}.`,
      },
      why: only(
        (author) => `Auteur ou autrice : ${author}.`,
        (author) => `Author: ${author}.`,
      ),
    }),
    choices(albums, {
      name: 'album',
      theme: 'music',
      count: 50,
      text: {
        fr: (name, year) => `Quel artiste ou groupe a sorti l’album « ${name} » (${year}) ?`,
        en: (name, year) => `Which artist or band released the album “${name}” (${year})?`,
      },
    }),
    orders(tables.singers, { name: 'singers', theme: 'music', count: 40, text: birth }),
    choices(elements, {
      name: 'element',
      theme: 'science',
      count: 25,
      reverse: true,
      text: only(
        (symbol) => `Quel élément chimique a pour symbole ${symbol} ?`,
        (symbol) => `Which chemical element has the symbol ${symbol}?`,
      ),
    }),
    statements(elements, {
      name: 'symbol',
      theme: 'science',
      count: 25,
      text: {
        fr: (name, symbol) => `${symbol} est le symbole de cet élément chimique : ${name}.`,
        en: (name, symbol) => `${symbol} is the symbol of this chemical element: ${name}.`,
      },
      why: only(
        (symbol) => `Son symbole est ${symbol}.`,
        (symbol) => `Its symbol is ${symbol}.`,
      ),
    }),
    orders(tables.physicists, { name: 'physicists', theme: 'science', count: 30, text: birth }),
    years(events, {
      name: 'year',
      theme: 'history',
      count: 40,
      text: only(
        (name) => `En quelle année commence cet événement : ${name} ?`,
        (name) => `In which year did this event start: ${name}?`,
      ),
    }),
    orders(events, {
      name: 'events',
      theme: 'history',
      count: 50,
      text: {
        fr: (a, b) => `Dans l’ordre chronologique : ${a}, puis ${b}.`,
        en: (a, b) => `In chronological order: ${a}, then ${b}.`,
      },
    }),
    statements(gods, {
      name: 'myth',
      theme: 'myths',
      count: 60,
      text: {
        fr: (name, myth) => `${name} est une divinité de la mythologie ${myth}.`,
        en: (name, myth) => `${name} is a deity of ${myth} mythology.`,
      },
      why: only(
        (myth) => `C’est la mythologie ${myth}.`,
        (myth) => `It is ${myth} mythology.`,
      ),
    }),
  ]
  return { fr: parts.flatMap(({ fr }) => fr), en: parts.flatMap(({ en }) => en) }
}
