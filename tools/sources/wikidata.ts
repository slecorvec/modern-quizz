import { createHash } from 'node:crypto'
import { normalise } from '../../shared/typed.ts'
import type { Lang } from '../../shared/types.ts'
import { shuffled, type Download, type Draft, type Source } from '../source.ts'
import { distance, geography, loadWorld, readPoint, type Point, type World } from './wikidata-geography.ts'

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
  /** A height, a length, a count… */
  number?: number
  /** Rows of the same group make credible wrong choices for each other. */
  group?: string
  /** Where it is, for a place. */
  at?: Point
}
type Text = Record<Lang, string>
type Write = Record<Lang, (...names: string[]) => string>

const bothNames = (item: string, name: string) =>
  (['fr', 'en'] as const)
    .map((lang) => `${item} rdfs:label ?${name}_${lang} FILTER(LANG(?${name}_${lang}) = "${lang}")`)
    .join('\n')

interface Query {
  /** What the item is, on `?item`; may bind the names that `sparql` looks for. */
  where: string
  links: number
  value?: boolean
  date?: boolean
  /** From the international unit to the one of the question: metres to km, seconds to minutes. */
  per?: number
}

export function sparql({ where, links, value, date }: Query): string {
  const extra = [
    value && '?value ?value_fr ?value_en',
    date && '(MIN(YEAR(?date)) AS ?year)',
    where.includes('?number') && '(MIN(?number) AS ?least) (MAX(?number) AS ?most)',
    where.includes('?group') && '(MIN(?group) AS ?set)',
    where.includes('?place') && '(MIN(?place) AS ?at)',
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
    if (entry['least']) row.number = Number(get('least'))
    if (entry['set']) row.group = id(get('set'))
    row.at = readPoint(get('at'))
    const several = Number(get('words')) > 1 || get('least') !== get('most')
    rows.set(item, rows.has(item) || several ? null : row)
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

/** Credible wrong choices: nearby and well known, else same group, else same period, else any. */
function neighbours(rows: Row[], row: Row, most = 4): Row[] {
  const { at } = row
  if (at) {
    const far = (other: Row) => (other.at ? distance(at, other.at) / other.links : Infinity)
    const others = rows.filter((other) => other !== row)
    return others.toSorted((a, b) => far(a) - far(b)).slice(0, most)
  }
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

/** Much longer than every wrong choice, in a language. */
const standsOut = (answer: Text, wrong: Text[]) =>
  langs.some((lang) => answer[lang].length > 1.6 * Math.max(...wrong.map((name) => name[lang].length)))

/** "Who made this?": the answer is the value, or the item itself when `reverse`. */
export function choices(rows: Row[], kind: Kind & { reverse?: boolean }): Both {
  const result: Both = { fr: [], en: [] }
  for (const row of rows) {
    if (result.fr.length === kind.count) break
    if (!row.value) continue
    const asked = kind.reverse ? row.value.name : row.name
    const answer = kind.reverse ? row.name : row.value.name
    const read = (from: Row[]) =>
      new Map(
        shuffled(from, row.id, ({ id }) => id)
          .filter((other) => other.value && other.value.id !== row.value!.id)
          .map((other) => (kind.reverse ? [other.id, other.name] : [other.value!.id, other.value!.name])),
      )
    const others = new Map([...read(neighbours(rows, row))].slice(0, 3))
    // The longest choice is too often the right one: another that is nearly as long takes a place.
    if (others.size === 3 && standsOut(answer, [...others.values()])) {
      const wider = row.at ? neighbours(rows, row, 16) : rows.slice(0, Math.ceil(rows.length / 2))
      const long = [...read(neighbours(rows, row)), ...read(wider)].find(
        ([id, name]) => !others.has(id) && !standsOut(answer, [name]),
      )
      if (long) {
        others.delete([...others.keys()].at(-1)!)
        others.set(...long)
      }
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

/** The value asked for: a year, unless the table gives numbers. */
const measure = (row: Row) => row.number ?? row.year!
const measured = (rows: Row[]) =>
  rows.filter((row) =>
    row.number === undefined
      ? // "The 1973 oil crisis" and "Windows 95" give their year away.
        row.year! > 0 && !/\d{2}/.test(row.name.fr + row.name.en)
      : row.number > 0,
  )

/** "How high?", "in which year?": the older the year, the wider the tolerance. */
export function estimates(rows: Row[], kind: Kind & { unit?: Text }): Both {
  const result: Both = { fr: [], en: [] }
  for (const row of measured(rows).slice(0, kind.count)) {
    const answer = Math.round(measure(row))
    for (const lang of langs) {
      result[lang].push({
        ...base(kind, row.id, difficulty(rows, row), page(row.id)),
        type: 'estimate',
        text: kind.text[lang](capital(row.name[lang])),
        answer,
        ...(kind.unit
          ? { unit: kind.unit[lang] }
          : { tolerance: Math.max(2, Math.round((new Date().getFullYear() - answer) / 50)) }),
      })
    }
  }
  return result
}

/** Five items to put in order, as well known as one another, and far enough apart. */
export function lineups(rows: Row[], kind: Kind & { direction: Text; unit?: Text }): Both {
  const result: Both = { fr: [], en: [] }
  const short = measured(rows).filter(({ name }) => langs.every((lang) => name[lang].length <= 40))
  const apart = (a: Row, b: Row) => {
    const [low, high] = [measure(a), measure(b)].sort((x, y) => x - y) as [number, number]
    return kind.unit ? high >= low * 1.15 : high - low >= 3
  }
  const tier = Math.max(10, Math.ceil(short.length / 3))
  for (let start = 0; start < short.length; start += tier) {
    const left = shuffled(short.slice(start, start + tier), kind.name, ({ id }) => id)
    while (result.fr.length < kind.count) {
      const five: Row[] = []
      for (const row of left) {
        if (five.length < 5 && five.every((other) => apart(row, other))) five.push(row)
      }
      if (five.length < 5) break
      for (const row of five) left.splice(left.indexOf(row), 1)
      five.sort((a, b) => measure(a) - measure(b))
      const ids = createHash('sha256').update(five.map(({ id }) => id).join()).digest('hex')
      for (const lang of langs) {
        const value = (row: Row) =>
          kind.unit
            ? `${Math.round(measure(row)).toLocaleString(lang)} ${kind.unit[lang]}`
            : String(measure(row))
        result[lang].push({
          ...base(kind, ids.slice(0, 10), 2 + start / tier, page(five[0]!.id)),
          type: 'order',
          text: kind.text[lang](),
          direction: kind.direction[lang],
          items: five.map((row) => ({ label: capital(row.name[lang]), value: value(row) })),
        })
      }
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
/** The dates Wikidata holds for best, exact to the year: "the 1940s" is written 1940 there. */
const dated = (property: string) => `?item p:${property} [ a wikibase:BestRank; psv:${property} ?time ] .
?time wikibase:timePrecision ?precision; wikibase:timeValue ?date FILTER(?precision >= 9)`
/** In the unit of the international system. */
const amount = (property: string) =>
  `?item p:${property} [ a wikibase:BestRank; psn:${property}/wikibase:quantityAmount ?number ]`
const born = (occupation: string, links: number): Query => ({
  where: `?item wdt:P106 wd:${occupation} . ${dated('P569')}`,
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
    where: `${state} ?item wdt:P36 ?value; wdt:P30 ?group; wdt:P625 ?place`,
    links: 100,
    value: true,
  },
  films: {
    where: `?item wdt:P31 wd:Q11424; wdt:P57 ?value . ${dated('P577')}`,
    links: 60,
    value: true,
    date: true,
  },
  games: {
    where: `?item wdt:P31 wd:Q7889; wdt:P178 ?value . ${dated('P577')}`,
    links: 35,
    value: true,
    date: true,
  },
  // By literary form (novel, play, short story, novella, poem): by class, the request is too slow.
  // For the same reason its dates are not checked: no question shows them.
  books: {
    where: `VALUES ?form { wd:Q8261 wd:Q25379 wd:Q49084 wd:Q149537 wd:Q5185279 }
?item wdt:P7937 ?form; wdt:P50 ?value; wdt:P577 ?date`,
    links: 45,
    value: true,
    date: true,
  },
  albums: {
    where: `?item wdt:P31 wd:Q482994; wdt:P175 ?value . ${dated('P577')}`,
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
?item wdt:P31 ?type { ${dated('P585')} } UNION { ${dated('P580')} }`,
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
  mountains: { where: `?item wdt:P31 wd:Q8502 . ${amount('P2044')}`, links: 60 },
  rivers: { where: `?item wdt:P31 wd:Q4022 . ${amount('P2043')}`, links: 70, per: 1000 },
  durations: {
    where: `?item wdt:P31 wd:Q11424 . ${amount('P2047')}`,
    links: 60,
    per: 60,
  },
  // Finished ones only: their number of episodes does not change any more.
  series: {
    where: `?item wdt:P31 wd:Q5398426; wdt:P1113 ?number; wdt:P582 []`,
    links: 50,
  },
  anime: {
    where: `?item wdt:P31 wd:Q63952888; wdt:P1113 ?number; wdt:P582 []`,
    links: 12,
  },
  volumes: { where: `?item wdt:P31 wd:Q21198342; wdt:P2635 ?number; wdt:P582 []`, links: 18 },
  manga: {
    where: `?item wdt:P31 wd:Q21198342; wdt:P50 ?value . ${dated('P580')}`,
    links: 18,
    value: true,
    date: true,
  },
  // By the date of the work where they first appear.
  heroes: {
    where: `?item wdt:P1080 []; wdt:P4584 ?first . ${dated('P577').replaceAll('?item', '?first')}`,
    links: 38,
    date: true,
  },
  scifi: {
    where: `?item wdt:P31 wd:Q11424; wdt:P136 wd:Q471839 . ${dated('P577')}`,
    links: 45,
    date: true,
  },
  languages: {
    where: `?item wdt:P31/wdt:P279* wd:Q9143 . ${dated('P571')}`,
    links: 28,
    date: true,
  },
  sites: {
    where: `?item wdt:P31 wd:Q35127 . ${dated('P571')}`,
    links: 60,
    date: true,
  },
  // Novelists: there are too many writers for one request.
  writers: born('Q6625963', 100),
  // On film: "actor" holds Louis XIV.
  actors: born('Q10800557', 110),
  footballers: born('Q937857', 90),
  rulers: born('Q116', 100),
} satisfies Record<string, Query>

export const wikidata: Source = {
  about: {
    title: 'Wikidata',
    author: 'Wikidata contributors',
    licence: 'CC0-1.0',
    attribution: 'Questions written from the facts of Wikidata (https://www.wikidata.org), CC0.',
    version: '1',
  },
  load: async (download) => build(await loadTables(download), await loadWorld(download)),
}

type Tables = Record<keyof typeof tables, Row[]>

async function loadTables(download: Download): Promise<Tables> {
  const ask = (query: string) => download('https://query.wikidata.org/sparql', { query })
  const rows = {} as Record<keyof typeof tables, Row[]>
  for (const [name, query] of Object.entries(tables) as [keyof typeof tables, Query][]) {
    rows[name] = readRows(await ask(sparql(query)))
      .filter(({ id }) => !excluded.has(id))
      .map((row) => (row.number && query.per ? { ...row, number: row.number / query.per } : row))
  }
  return rows
}

/** Read by hand: Wikidata is wrong or doubtful about them, or their name is ambiguous. */
const excluded = new Set([
  // Dates of characters: Mickey Mouse, Bugs Bunny, Tarzan, Obelix, Darth Vader, Sirius Black.
  ...['Q11934', 'Q183102', 'Q170241', 'Q715597', 'Q12206942', 'Q713701'],
  // Not characters: Hogwarts, Order of the Phoenix, Dumbledore's Army, horcrux, Sith, Force,
  // TARDIS, warp drive, Death Eater, lightsaber, Muggle, Death Star.
  ...['Q174097', 'Q178453', 'Q190125', 'Q10298203', 'Q51771', 'Q1093766'],
  ...['Q35684', 'Q81397', 'Q181291', 'Q19873', 'Q154224', 'Q19907'],
  // Dates of works: Claymore, Mob Psycho 100, Edens Zero, Mario Bros., Saw, Passengers, and
  // films too recent to be sure of: Spider-Man: Brand New Day, Avengers: Doomsday.
  ...['Q476230', 'Q11344543', 'Q54667228', 'Q610968', 'Q486239', 'Q1145690', 'Q254470'],
  ...['Q20962283', 'Q113244935', 'Q113244839'],
  // No science fiction: Midnight in Paris, Groundhog Day, Looney Tunes: Back in Action. Wrong
  // French title: Captain America: Brave New World. Number of episodes: Teletubbies, Calimero.
  ...['Q206124', 'Q488655', 'Q834165', 'Q112322116', 'Q41403', 'Q128969'],
  // American Revolution, Soviet–Afghan War, First Sino-Japanese War, battle of Tours.
  ...['Q192769', 'Q83085', 'Q178687', 'Q201692', 'Q173077'],
  // GNU Octave, Scratch. Not sites, or the date of something else: Netflix, Nupedia, Forbes,
  // Guinness World Records, Time, ABS-CBN, St. Augustine, The Economist, Vogue, TED, RT, AFP.
  ...['Q223679', 'Q275131', 'Q907311', 'Q17458', 'Q25161472', 'Q41675'],
  ...['Q43297', 'Q287617', 'Q487988', 'Q180089', 'Q154008', 'Q189021', 'Q22868', 'Q40464'],
])

/** Right, but out of place in the statements where they would come. */
const misplaced = new Set([
  // Novelists best known for something else: Carrie Fisher, Whoopi Goldberg, Jimmy Carter, Carl
  // Sagan, Georges Clemenceau, Saddam Hussein, Leonard Cohen.
  ...['Q108941', 'Q49001', 'Q23685', 'Q410', 'Q171730', 'Q1316', 'Q1276'],
  // Actors: Franco, Dalí, Gorbachev, Dawkins, Mayakovsky, Kim Jong-il, Pelé, Castro, Pope Francis,
  // Brezhnev, and three who are unknown in France.
  ...['Q29179', 'Q5577', 'Q30487', 'Q44461', 'Q132964', 'Q10665', 'Q12897', 'Q11256', 'Q450675'],
  ...['Q765165', 'Q6105', 'Q512', 'Q32927'],
  // Footballers: Elie Wiesel, Sean Connery, Albert Camus, Viktor Orbán, Jason Statham, Javier Milei.
  ...['Q18391', 'Q4573', 'Q34670', 'Q57641', 'Q169963', 'Q52395487'],
  // Several rulers have this name: Charles I, Alexander I and II, William II, Henry IV, Victoria.
  ...['Q81506', 'Q15193', 'Q83171', 'Q2677', 'Q936976', 'Q9439'],
  // Languages: VisiCalc, Make, Ant, Mathematica and Maple are programs; the date of ABC is doubtful,
  // and the name of Brainfuck is not for children.
  ...['Q725401', 'Q300867', 'Q81294', 'Q139380', 'Q1057802', 'Q244627', 'Q385970'],
])

const oldest: Text = {
  fr: 'Du plus ancien au plus récent',
  en: 'From the oldest to the newest',
}
const episodes: Text = { fr: 'épisodes', en: 'episodes' }
/** The two texts of a timeline of dates. */
const ofDates = (fr: string, en: string) => ({
  direction: oldest,
  text: { fr: () => `Range ces ${fr} par date.`, en: () => `Put these ${en} in order of date.` },
})
const ofBirths = {
  direction: oldest,
  text: {
    fr: () => 'Range ces personnes selon leur date de naissance.',
    en: () => 'Put these people in order of birth.',
  },
}

const mythologies: Record<string, Text> = {
  greek: { fr: 'grecque', en: 'Greek' },
  roman: { fr: 'romaine', en: 'Roman' },
  egyptian: { fr: 'égyptienne', en: 'Egyptian' },
  norse: { fr: 'nordique', en: 'Norse' },
  hindu: { fr: 'hindoue', en: 'Hindu' },
}

/**
 * The questions to add to the pack. The counts keep any table from filling a whole evening. Those
 * about borders were checked by hand and stay in the pack, with no table here: Wikidata counts the
 * borders at sea too.
 */
export function build(tables: Tables, world: World): Both {
  const { countries, films, games, books, albums, elements, events } = tables
  const { manga, heroes, scifi, rivers, languages, sites } = tables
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
    choices(manga, {
      name: 'mangaka',
      theme: 'geek',
      count: 50,
      text: only(
        (name) => `Qui a créé le manga « ${name} » ?`,
        (name) => `Who created the manga “${name}”?`,
      ),
    }),
    orders(manga, {
      name: 'mangas',
      theme: 'geek',
      count: 30,
      text: {
        fr: (a, b) => `Le manga « ${a} » a commencé avant « ${b} ».`,
        en: (a, b) => `The manga “${a}” started before “${b}”.`,
      },
    }),
    orders(heroes, {
      name: 'heroes',
      theme: 'geek',
      count: 40,
      text: {
        fr: (a, b) => `Première apparition dans une œuvre : ${a} avant ${b}.`,
        en: (a, b) => `First appearance in a work: ${a} before ${b}.`,
      },
    }),
    estimates(tables.anime, {
      name: 'anime',
      theme: 'geek',
      count: 25,
      unit: episodes,
      text: only(
        (name) => `Combien d’épisodes compte l’anime « ${name} » ?`,
        (name) => `How many episodes does the anime “${name}” have?`,
      ),
    }),
    estimates(tables.volumes, {
      name: 'volumes',
      theme: 'geek',
      count: 25,
      unit: { fr: 'tomes', en: 'volumes' },
      text: only(
        (name) => `Combien de tomes compte le manga « ${name} », dans l’édition japonaise d’origine ?`,
        (name) => `How many volumes does the manga “${name}” have, in its first Japanese edition?`,
      ),
    }),
    estimates(manga, {
      name: 'manga-year',
      theme: 'geek',
      count: 25,
      text: only(
        (name) => `En quelle année a commencé le manga « ${name} » ?`,
        (name) => `In which year did the manga “${name}” start?`,
      ),
    }),
    estimates(heroes, {
      name: 'hero-year',
      theme: 'geek',
      count: 30,
      text: only(
        (name) => `En quelle année ce personnage est-il apparu pour la première fois : ${name} ?`,
        (name) => `In which year did this character first appear: ${name}?`,
      ),
    }),
    lineups(manga, {
      name: 'manga-line',
      theme: 'geek',
      count: 10,
      ...ofDates('mangas', 'manga series'),
    }),
    lineups(heroes, {
      name: 'hero-line',
      theme: 'geek',
      count: 12,
      direction: oldest,
      text: only(
        () => 'Range ces personnages selon leur première apparition.',
        () => 'Put these characters in order of their first appearance.',
      ),
    }),
    lineups(scifi, {
      name: 'scifi-line',
      theme: 'geek',
      count: 12,
      ...ofDates('films de science-fiction', 'science fiction films'),
    }),
    lineups(tables.volumes, {
      name: 'volume-line',
      theme: 'geek',
      count: 6,
      unit: { fr: 'tomes', en: 'volumes' },
      direction: { fr: 'Du plus court au plus long', en: 'From the shortest to the longest' },
      text: only(
        () => 'Range ces mangas selon leur nombre de tomes.',
        () => 'Put these manga series in order of their number of volumes.',
      ),
    }),
    estimates(games, {
      name: 'game-year',
      theme: 'video-games',
      count: 40,
      text: only(
        (name) => `En quelle année est sorti le jeu « ${name} » ?`,
        (name) => `In which year did the game “${name}” come out?`,
      ),
    }),
    lineups(games, {
      name: 'game-line',
      theme: 'video-games',
      count: 14,
      ...ofDates('jeux vidéo', 'video games'),
    }),
    estimates(tables.durations, {
      name: 'duration',
      theme: 'screen',
      count: 20,
      unit: { fr: 'minutes', en: 'minutes' },
      text: only(
        (name) => `Combien de temps dure le film « ${name} » ?`,
        (name) => `How long is the film “${name}”?`,
      ),
    }),
    estimates(tables.series, {
      name: 'episodes',
      theme: 'screen',
      count: 25,
      unit: episodes,
      text: only(
        (name) => `Combien d’épisodes compte la série « ${name} » ?`,
        (name) => `How many episodes does the series “${name}” have?`,
      ),
    }),
    lineups(films, {
      name: 'film-line',
      theme: 'screen',
      count: 14,
      ...ofDates('films', 'films'),
    }),
    lineups(tables.series, {
      name: 'episode-line',
      theme: 'screen',
      count: 6,
      unit: episodes,
      direction: { fr: 'De la plus courte à la plus longue', en: 'From the shortest to the longest' },
      text: only(
        () => 'Range ces séries selon leur nombre d’épisodes.',
        () => 'Put these series in order of their number of episodes.',
      ),
    }),
    estimates(tables.mountains, {
      name: 'height',
      theme: 'geography',
      count: 25,
      unit: { fr: 'm', en: 'm' },
      text: only(
        (name) => `Quelle est l’altitude de ce sommet : ${name} ?`,
        (name) => `How high is this summit: ${name}?`,
      ),
    }),
    estimates(rivers, {
      name: 'length',
      theme: 'geography',
      count: 25,
      unit: { fr: 'km', en: 'km' },
      text: only(
        (name) => `Quelle est la longueur de ce cours d’eau : ${name} ?`,
        (name) => `How long is this river: ${name}?`,
      ),
    }),
    lineups(tables.mountains, {
      name: 'height-line',
      theme: 'geography',
      count: 8,
      unit: { fr: 'm', en: 'm' },
      direction: { fr: 'Du plus bas au plus haut', en: 'From the lowest to the highest' },
      text: only(
        () => 'Range ces sommets selon leur altitude.',
        () => 'Put these summits in order of height.',
      ),
    }),
    lineups(rivers, {
      name: 'length-line',
      theme: 'geography',
      count: 10,
      unit: { fr: 'km', en: 'km' },
      direction: { fr: 'Du plus court au plus long', en: 'From the shortest to the longest' },
      text: only(
        () => 'Range ces cours d’eau selon leur longueur.',
        () => 'Put these rivers in order of length.',
      ),
    }),
    estimates(events, {
      name: 'event-year',
      theme: 'history',
      count: 40,
      text: only(
        (name) => `En quelle année commence cet événement : ${name} ?`,
        (name) => `In which year did this event start: ${name}?`,
      ),
    }),
    lineups(events, {
      name: 'event-line',
      theme: 'history',
      count: 14,
      direction: oldest,
      text: only(
        () => 'Range ces événements dans l’ordre chronologique.',
        () => 'Put these events in chronological order.',
      ),
    }),
    estimates(albums, {
      name: 'album-year',
      theme: 'music',
      count: 25,
      text: only(
        (name) => `En quelle année est sorti l’album « ${name} » ?`,
        (name) => `In which year did the album “${name}” come out?`,
      ),
    }),
    lineups(albums, {
      name: 'album-line',
      theme: 'music',
      count: 8,
      ...ofDates('albums', 'albums'),
    }),
    lineups(tables.singers, { name: 'singer-line', theme: 'music', count: 10, ...ofBirths }),
    lineups(tables.physicists, { name: 'physicist-line', theme: 'science', count: 10, ...ofBirths }),
    estimates(languages, {
      name: 'language-year',
      theme: 'technology',
      count: 25,
      text: only(
        (name) => `En quelle année est apparu ce langage informatique : ${name} ?`,
        (name) => `In which year did this computer language appear: ${name}?`,
      ),
    }),
    lineups(languages, {
      name: 'language-line',
      theme: 'technology',
      count: 8,
      ...ofDates('langages informatiques', 'computer languages'),
    }),
    estimates(sites, {
      name: 'site-year',
      theme: 'technology',
      count: 20,
      text: only(
        (name) => `En quelle année a été créé ce site ou ce service : ${name} ?`,
        (name) => `In which year was this site or service created: ${name}?`,
      ),
    }),
  ]
  const fit = (rows: Row[]) => rows.filter(({ id }) => !misplaced.has(id))
  const perBand = new Map<string, number>()
  parts.push(
    statements(films, {
      name: 'directed',
      theme: 'screen',
      count: 40,
      text: {
        fr: (name, director) => `Le film « ${name} » a été réalisé par ${director}.`,
        en: (name, director) => `The film “${name}” was directed by ${director}.`,
      },
      why: only(
        (director) => `À la réalisation : ${director}.`,
        (director) => `Director: ${director}.`,
      ),
    }),
    // Three albums at most for each band, and none that bears its name.
    statements(
      albums.filter(({ name, value }) => {
        const count = (perBand.get(value!.id) ?? 0) + 1
        perBand.set(value!.id, count)
        return count <= 3 && langs.every((lang) => !givesAway(name[lang], value!.name[lang]))
      }),
      {
        name: 'singing',
        theme: 'music',
        count: 40,
        text: {
          fr: (name, artist) => `« ${name} » est un album signé ${artist}.`,
          en: (name, artist) => `“${name}” is an album by ${artist}.`,
        },
        why: only(
          (artist) => `Artiste ou groupe : ${artist}.`,
          (artist) => `Artist or band: ${artist}.`,
        ),
      },
    ),
    orders(fit(tables.writers), { name: 'writers', theme: 'books', count: 30, text: birth }),
    orders(fit(tables.actors), { name: 'actors', theme: 'people', count: 30, text: birth }),
    orders(fit(tables.footballers), { name: 'footballers', theme: 'sport', count: 30, text: birth }),
    // Older dates depend on the calendar, and are often guesses.
    orders(
      fit(tables.rulers).filter(({ year }) => year! > 1400),
      { name: 'rulers', theme: 'history', count: 30, text: birth },
    ),
    orders(fit(languages), {
      name: 'languages',
      theme: 'technology',
      count: 20,
      text: {
        fr: (a, b) => `Langages informatiques : ${a} est apparu avant ${b}.`,
        en: (a, b) => `Computer languages: ${a} appeared before ${b}.`,
      },
    }),
    orders(sites, {
      name: 'sites',
      theme: 'technology',
      count: 20,
      text: {
        fr: (a, b) => `Site ou service créé en premier : ${a}, avant ${b}.`,
        en: (a, b) => `Site or service created first: ${a}, before ${b}.`,
      },
    }),
    geography(world),
  )
  return {
    fr: parts.flatMap(({ fr }) => fr),
    en: parts.flatMap(({ en }) => en),
  }
}
