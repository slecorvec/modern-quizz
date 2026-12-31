import { normalise } from '../../shared/typed.ts'
import type { Lang } from '../../shared/types.ts'
import { shuffled, type Download, type Draft, type Source } from '../source.ts'
import { sparql, wikidata } from './wikidata.ts'

/**
 * "Avoid the intruder", written from facts: five items that share a value, and one of the same table
 * that has another one. The more Wikipedias talk about the items, the easier the list.
 */
interface Item {
  id: string
  name: Text
  links: number
  values: Set<string>
}
type Text = Record<Lang, string>

interface Table {
  theme: string
  /** What the items are, on `?item`, and what they may share, on `?value`. */
  where: string
  links: number
  /** The question, from the name of the value. */
  text: Record<Lang, (value: string) => string>
  /** The values asked for, as the question says them. The others only give intruders. */
  asked?: Record<string, Text>
  /** Lists for one value, and in all. */
  each: number
  count: number
  /** Values left out: too little known, or with items that are doubtful. */
  skip?: string[]
  /**
   * The only properties that can tie an intruder to the value. Without them, any tie counts: too wide
   * for countries and offices, which are all tied to one another.
   */
  ties?: string[]
  /** Level of the best known items: 1 by default. */
  from?: number
}

const say = (fr: (value: string) => string, en: (value: string) => string) => ({ fr, en })
const both = (fr: string, en: string): Text => ({ fr, en })
const wd = (ids: string[]) => ids.map((id) => `wd:${id}`).join(' ')
/** Items that have one of these values, by this path. */
const among = (path: string, ids: string[]) => `VALUES ?value { ${wd(ids)} } ?item ${path} ?value`

const continents = {
  Q15: both('en Afrique', 'in Africa'),
  Q48: both('en Asie', 'in Asia'),
  Q46: both('en Europe', 'in Europe'),
  Q49: both('en Amérique du Nord ou centrale', 'in North or Central America'),
  Q18: both('en Amérique du Sud', 'in South America'),
  Q55643: both('en Océanie', 'in Oceania'),
}
const nobels = {
  Q37922: both('le prix Nobel de littérature', 'the Nobel Prize in Literature'),
  Q35637: both('le prix Nobel de la paix', 'the Nobel Peace Prize'),
  Q38104: both('le prix Nobel de physique', 'the Nobel Prize in Physics'),
}
const universes = {
  Q2246088: both('des BD Marvel', 'Marvel comics'),
  Q1152150: both('des BD DC, comme Batman', 'DC comics, like Batman'),
  Q19786052: both('de Star Wars', 'Star Wars'),
  Q81738: both('des livres de Tolkien', 'the books of Tolkien'),
  Q5410773: both('de Harry Potter', 'Harry Potter'),
}

const tables: Record<string, Table> = {
  continent: {
    theme: 'geography',
    where: `?item wdt:P31 wd:Q3624078; wdt:P30 ?value MINUS { ?item wdt:P576 [] }`,
    links: 100,
    ties: ['P30'],
    text: say((v) => `Quels pays se trouvent ${v} ?`, (v) => `Which countries are ${v}?`),
    asked: continents,
    each: 4,
    count: 20,
  },
  capitals: {
    theme: 'geography',
    where: `?country wdt:P31 wd:Q3624078; wdt:P36 ?item; wdt:P30 ?value MINUS { ?country wdt:P576 [] }`,
    links: 100,
    text: say((v) => `Quelles capitales se trouvent ${v} ?`, (v) => `Which capital cities are ${v}?`),
    asked: continents,
    each: 4,
    count: 18,
    from: 2,
  },
  rivers: {
    theme: 'geography',
    where: `?item wdt:P31 wd:Q4022; wdt:P17 ?value`,
    links: 60,
    text: say((v) => `Quels cours d’eau passent par ce pays : ${v} ?`, (v) => `Which rivers flow through this country: ${v}?`),
    each: 2,
    count: 12,
    from: 3,
  },
  filmsby: {
    theme: 'screen',
    where: `?item wdt:P31 wd:Q11424; wdt:P57 ?value`,
    links: 40,
    text: say((v) => `Quels films ont été réalisés par ${v} ?`, (v) => `Which films were directed by ${v}?`),
    each: 2,
    count: 30,
  },
  cast: {
    theme: 'screen',
    where: `?item wdt:P31 wd:Q11424; wdt:P161 ?value . ?value wikibase:sitelinks ?known FILTER(?known > 70)`,
    links: 45,
    // Marlon Brando, Stan Lee, Alfred Hitchcock: seen for a moment, or in old pictures.
    skip: ['Q34012', 'Q181900', 'Q7374'],
    text: say((v) => `Dans quels films joue ${v} ?`, (v) => `Which films have ${v} in their cast?`),
    each: 1,
    count: 24,
  },
  albumsby: {
    theme: 'music',
    where: `?item wdt:P31 wd:Q482994; wdt:P175 ?value`,
    links: 22,
    text: say((v) => `Quels albums ont été enregistrés par ${v} ?`, (v) => `Which albums are by ${v}?`),
    skip: ['Q23471'],
    each: 2,
    count: 26,
  },
  instruments: {
    theme: 'music',
    where: among('wdt:P279+', ['Q1798603', 'Q173453', 'Q133163']),
    links: 35,
    text: say((v) => `Quels sont des instruments ${v} ?`, (v) => `Which of these are ${v} instruments?`),
    asked: {
      Q1798603: both('à cordes', 'string'),
      Q173453: both('à vent', 'wind'),
      Q133163: both('à percussion', 'percussion'),
    },
    each: 4,
    count: 10,
  },
  booksby: {
    theme: 'books',
    where: `VALUES ?form { wd:Q8261 wd:Q25379 wd:Q49084 wd:Q149537 wd:Q5185279 }
?item wdt:P7937 ?form; wdt:P50 ?value`,
    links: 25,
    // Vyasa; Aesop, whose fables are La Fontaine's for a French player.
    skip: ['Q330521', 'Q43423'],
    text: say((v) => `Quelles œuvres ont été écrites par ${v} ?`, (v) => `Which works were written by ${v}?`),
    each: 3,
    count: 30,
  },
  publisher: {
    theme: 'video-games',
    where: `?item wdt:P31 wd:Q7889; wdt:P123 ?value`,
    links: 25,
    text: say((v) => `Quels jeux vidéo ont été édités par ${v} ?`, (v) => `Which video games were published by ${v}?`),
    // The others sold one country or one version only, of games known under another name.
    asked: {
      Q8093: both('Nintendo', 'Nintendo'),
      Q173941: both('Electronic Arts', 'Electronic Arts'),
      Q18594: both('Sony', 'Sony'),
      Q739552: both('Square', 'Square'),
      Q14428: both('Capcom', 'Capcom'),
      Q684425: both('Bethesda', 'Bethesda'),
      Q679933: both('Eidos', 'Eidos'),
    },
    each: 4,
    count: 26,
  },
  universe: {
    theme: 'geek',
    where: among('wdt:P31 ?kind; wdt:P1080', Object.keys(universes)),
    links: 25,
    text: say((v) => `Quels noms viennent ${v} ?`, (v) => `Which names come from ${v}?`),
    asked: universes,
    each: 6,
    count: 26,
  },
  gods: {
    theme: 'myths',
    where: among('wdt:P31', ['Q22989102', 'Q146083', 'Q16513881', 'Q979507']),
    links: 30,
    text: say((v) => `Quelles divinités viennent de la mythologie ${v} ?`, (v) => `Which deities come from ${v} mythology?`),
    asked: {
      Q22989102: both('grecque', 'Greek'),
      Q146083: both('égyptienne', 'Egyptian'),
      Q16513881: both('nordique', 'Norse'),
      Q979507: both('hindoue', 'Hindu'),
    },
    each: 6,
    count: 20,
  },
  elements: {
    theme: 'science',
    where: `?item wdt:P31 wd:Q11344 . ${among('wdt:P279|wdt:P361|wdt:P31', ['Q19609', 'Q19605', 'Q19557', 'Q19563', 'Q19588', 'Q19569'])}`,
    links: 60,
    text: say((v) => `Quels éléments chimiques sont des ${v} ?`, (v) => `Which chemical elements are ${v}?`),
    asked: {
      Q19609: both('gaz nobles', 'noble gases'),
      Q19605: both('halogènes', 'halogens'),
      Q19557: both('métaux alcalins', 'alkali metals'),
      Q19563: both('métaux alcalino-terreux', 'alkaline earth metals'),
      Q19588: both('métaux de transition', 'transition metals'),
      Q19569: both('lanthanides', 'lanthanides'),
    },
    each: 2,
    count: 8,
    from: 3,
  },
  moons: {
    theme: 'astronomy',
    where: `?item wdt:P31/wdt:P279* wd:Q2537; wdt:P397 ?value`,
    links: 50,
    text: say((v) => `Quelles lunes tournent autour de cette planète : ${v} ?`, (v) => `Which moons orbit this planet: ${v}?`),
    each: 2,
    count: 6,
    from: 3,
  },
  nobel: {
    theme: 'general',
    where: among('wdt:P166', Object.keys(nobels)),
    links: 90,
    text: say((v) => `Qui a reçu ${v} ?`, (v) => `Who received ${v}?`),
    asked: nobels,
    each: 6,
    count: 18,
  },
  clubs: {
    theme: 'sport',
    where: `?item wdt:P31 wd:Q476028; wdt:P17 ?value`,
    links: 60,
    skip: ['Q37'],
    ties: ['P17', 'P159'],
    text: say((v) => `Quels clubs de football viennent de ce pays : ${v} ?`, (v) => `Which football clubs come from this country: ${v}?`),
    each: 3,
    count: 16,
  },
  players: {
    theme: 'sport',
    where: `?item wdt:P106 wd:Q937857; wdt:P1532 ?value`,
    links: 60,
    text: say((v) => `Quels footballeurs ont joué pour ce pays : ${v} ?`, (v) => `Which footballers played for this country: ${v}?`),
    each: 2,
    count: 14,
  },
  sports: {
    theme: 'sport',
    where: among('wdt:P279+|wdt:P31/wdt:P279*', ['Q877517', 'Q11417', 'Q204686', 'Q61065']),
    links: 60,
    text: say((v) => `Quels sports ${v} ?`, (v) => `Which sports ${v}?`),
    asked: {
      Q877517: both('se jouent avec une balle ou un ballon', 'are played with a ball'),
      Q11417: both('sont des arts martiaux', 'are martial arts'),
      Q204686: both('sont des sports d’hiver', 'are winter sports'),
      Q61065: both('se pratiquent dans l’eau ou sur l’eau', 'take place in or on water'),
    },
    each: 3,
    count: 8,
  },
  cheeses: {
    theme: 'food',
    where: `?item wdt:P31/wdt:P279*|wdt:P279+ wd:Q10943 . ?item wdt:P495 ?value`,
    links: 12,
    ties: ['P17', 'P495', 'P1071', 'P2341'],
    text: say((v) => `Quels fromages viennent de ce pays : ${v} ?`, (v) => `Which cheeses come from this country: ${v}?`),
    each: 4,
    count: 12,
  },
  cars: {
    theme: 'technology',
    where: `?item wdt:P31 wd:Q786820; wdt:P17 ?value`,
    links: 28,
    ties: ['P17', 'P159', 'P495', 'P740'],
    text: say((v) => `Quelles marques de véhicules viennent de ce pays : ${v} ?`, (v) => `Which makes of vehicles come from this country: ${v}?`),
    each: 2,
    count: 12,
  },
  paintings: {
    theme: 'general',
    where: `?item wdt:P31 wd:Q3305213; wdt:P170 ?value`,
    links: 18,
    text: say((v) => `Quels tableaux ont été peints par ${v} ?`, (v) => `Which paintings are by ${v}?`),
    each: 2,
    count: 20,
    from: 2,
  },
  rulers: {
    theme: 'history',
    where: among('wdt:P39', ['Q11696', 'Q11699', 'Q14213']),
    links: 55,
    ties: ['P39'],
    text: say((v) => `Qui a été ${v} ?`, (v) => `Who has been ${v}?`),
    asked: { Q11696: both('président des États-Unis', 'president of the United States') },
    each: 6,
    count: 6,
  },
  presidents: {
    theme: 'history',
    where: among('wdt:P39', ['Q191954', 'Q1587677']),
    links: 40,
    ties: ['P39'],
    text: say((v) => `Qui a été ${v} ?`, (v) => `Who has been ${v}?`),
    asked: { Q191954: both('président de la République française', 'president of France') },
    each: 3,
    count: 3,
  },
  battles: {
    theme: 'history',
    where: among('wdt:P31 wd:Q178561; wdt:P361+', ['Q362', 'Q361', 'Q78994', 'Q8676', 'Q12551']),
    links: 28,
    text: say((v) => `Quelles batailles ont eu lieu pendant ${v} ?`, (v) => `Which battles took place in ${v}?`),
    asked: {
      Q362: both('la Seconde Guerre mondiale', 'the Second World War'),
      Q361: both('la Première Guerre mondiale', 'the First World War'),
      Q78994: both('les guerres napoléoniennes', 'the Napoleonic Wars'),
      Q8676: both('la guerre de Sécession', 'the American Civil War'),
      Q12551: both('la guerre de Cent Ans', 'the Hundred Years’ War'),
    },
    each: 4,
    count: 14,
  },
  emperors: {
    theme: 'history',
    where: among('wdt:P39', ['Q842606', 'Q40779', 'Q20056508']),
    links: 70,
    text: say((v) => `Qui a été ${v} ?`, (v) => `Who has been ${v}?`),
    asked: { Q842606: both('empereur romain', 'Roman emperor') },
    each: 5,
    count: 5,
  },
}

/** Read by hand: nobody could say without a doubt whether they fit. */
const excluded = new Set([
  // Zinc, mercury, cadmium and copernicium: transition metals for some, not for others.
  ...['Q758', 'Q925', 'Q1091', 'Q1278'],
  // On two continents, or it depends on who draws the line: Baku, Tbilisi, Yerevan, Nicosia, Moscow,
  // Astana, Ankara; Russia, Turkey, Cyprus, Georgia, Armenia, Azerbaijan, Kazakhstan, Egypt, Indonesia.
  ...['Q9248', 'Q994', 'Q1953', 'Q3856', 'Q649', 'Q1520', 'Q3640'],
  ...['Q159', 'Q43', 'Q229', 'Q230', 'Q399', 'Q227', 'Q232', 'Q79', 'Q252'],
  // Jerusalem, Taiwan and Taipei: contested. The Vatican: a country and its capital under one name.
  ...['Q1218', 'Q865', 'Q1867', 'Q237'],
  // Families and tools among the instruments: brass, woodwind, tuning fork; the jew's harp has no string,
  // the clavichord is filed under strings and percussion.
  ...['Q180744', 'Q181247', 'Q201898', 'Q185003', 'Q191823'],
  // In several universes under one name: Sphinx, Captain Marvel, elf, dwarf, Force. Not a name: place.
  ...['Q836789', 'Q534153', 'Q203904', 'Q338688', 'Q1093766', 'Q208361'],
  // No gods, or not for everybody: Adonis, Orion, Circe, Echidna, Charon, Imhotep, Apophis, Sita,
  // Aegir, Mimir, Cybele. Ammit is there twice, the French name of Dionysus is misspelt.
  ...['Q163920', 'Q201261', 'Q187602', 'Q185670', 'Q6612', 'Q131171', 'Q190511', 'Q191114'],
  ...['Q204927', 'Q336496', 'Q188236', 'Q208735', 'Q41680'],
  // Families of cheeses; Tilsit comes from Prussia, and tête de moine from Switzerland,
  // not from France. Chhurpi and Jāņi cheese: nobody knows them.
  ...['Q746471', 'Q1570052', 'Q19359994', 'Q2433798', 'Q687579', 'Q1089720', 'Q16359149'],
  // Contested or with a wrong or shared name: Salvator Mundi, Sleeping Venus, Baptism of Christ,
  // San Martino Annunciation, Starry Night Over the Rhône, Monet's Luncheon on the Grass, Litta Madonna.
  ...['Q1892745', 'Q500812', 'Q1059211', 'Q1217213', 'Q1464531', 'Q1167912', 'Q1327676'],
  // Groups rather than makes, or a make twice: BMW, Mercedes-Benz, PSA, Hyundai, Stellantis, Renault
  // Korea, General Motors, Stellantis North America, Rolls-Royce Limited. Hyundai is filed
  // under Germany too, Subaru is there twice, Fiat Chrysler and smart belong to several countries.
  ...['Q26678', 'Q27530', 'Q275623', 'Q59243', 'Q97439162', 'Q494168', 'Q81965', 'Q679888', 'Q181114', 'Q55931'],
  ...['Q1051297', 'Q15678788', 'Q156490'],
  // Wars of the Revolution rather than of Napoleon: Valmy, Lodi, Marengo, Pyramids, Abukir, Fleurus,
  // Hohenlinden. Aljubarrota: a war between Castile and Portugal.
  ...['Q4411', 'Q900945', 'Q273011', 'Q332543', 'Q778800', 'Q678227', 'Q705813'],
  'Q1341972',
  // One name for two wars, or before the war for most: Liège, Poitiers, Leipzig, Lützen, Marco
  // Polo Bridge.
  ...['Q671594', 'Q201692', 'Q151005', 'Q329534', 'Q219230'],
  // Several publishers or two games of the same name: Final Fantasy XI, No Man's Sky, Pokémon Go,
  // Tomb Raider Chronicles, the second Resident Evil.
  ...['Q678394', 'Q15297043', 'Q20966579', 'Q668568', 'Q622336'],
  // President for a few weeks only: Alain Poher.
  'Q12950',
  // Too little known beside the others: João Grimaldo, the International Labour Organization.
  ...['Q108153171', 'Q54129'],
  // Wrong French title: Captain America: Brave New World. Cukor was replaced: Gone with the Wind.
  ...['Q112322116', 'Q2875'],
])

/** No intruder in this pair, whatever the base says: France makes emmental and gruyère too. */
const doubtful = ['Q932214 Q142', 'Q2376488 Q142']

type Binding = Record<string, { value: string } | undefined>
const bindings = (json: string) =>
  (JSON.parse(json) as { results: { bindings: Binding[] } }).results.bindings
const idOf = (entry: Binding, name: string) => {
  const uri = entry[name]?.value ?? ''
  return uri.slice(uri.lastIndexOf('/') + 1)
}

const anyTie =
  '{ ?item ?p ?value } UNION { ?value ?p ?item } UNION { ?item ?p ?statement . ?statement ?q ?value }'
/** Which of these items are tied to the value beside them, whatever the rank. */
const ties = (pairs: string[], only?: string[]) => `SELECT DISTINCT ?item ?value WHERE {
VALUES (?item ?value) { ${pairs.map((pair) => `(${wd(pair.split(' '))})`).join(' ')} }
${only ? `?item ${only.map((id) => `p:${id}/ps:${id}`).join('|')} ?value` : anyTie}
}`

interface Read {
  /** Best known first. */
  items: Item[]
  values: Map<string, Text>
}

function readItems(json: string, { asked, skip }: Table): Read {
  const items = new Map<string, Item>()
  const values = new Map<string, Text>()
  for (const entry of bindings(json)) {
    const get = (name: string) => entry[name]?.value ?? ''
    const [id, value] = [idOf(entry, 'item'), idOf(entry, 'value')]
    if (excluded.has(id) || skip?.includes(value)) continue
    const name = { fr: get('item_fr'), en: get('item_en') }
    const item = items.get(id) ?? { id, name, links: Number(get('links')), values: new Set() }
    item.values.add(value)
    items.set(id, item)
    values.set(value, asked?.[value] ?? { fr: get('value_fr'), en: get('value_en') })
  }
  const known = [...items.values()].sort((a, b) => b.links - a.links || (a.id < b.id ? -1 : 1))
  return { items: known, values }
}

const langs = ['fr', 'en'] as const
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** A name that a button holds, and that tells one thing only. */
const clear = ({ name }: Item) =>
  langs.every((lang) => name[lang].length <= 40 && !/[([]/.test(name[lang]))
/** No two names of a list may be the same, in either language. */
const apart = (list: Item[]) =>
  langs.every((lang) => new Set(list.map(({ name }) => normalise(name[lang]))).size === list.length)

/** A list without its intruder, and those that may be it, in order of preference. */
interface Begun {
  id: string
  value: string
  five: Item[]
  others: Item[]
  links: number
}

/** The lists of a table, the best known items first. */
function begin(name: string, table: Table, { items, values }: Read): Begun[] {
  const usable = items.filter(clear)
  const found: Begun[] = []
  for (const [value, said] of values) {
    if (table.asked && !table.asked[value]) continue
    /** "The Beatles" by the Beatles: the question would hold the answer. */
    const told = (item: Item) =>
      langs.some((lang) => {
        const [label, own] = [normalise(item.name[lang]), normalise(said[lang])]
        return label.includes(own) || normalise(table.text[lang](said[lang])).includes(label)
      })
    const fit = usable.filter((item) => item.values.has(value) && !told(item))
    const rest = usable.filter((item) => !item.values.has(value) && !told(item))
    for (let n = 0; n < table.each && (n + 1) * 5 <= fit.length; n++) {
      const five = fit.slice(n * 5, n * 5 + 5)
      if (!apart(five)) continue
      const links = five.reduce((sum, item) => sum + item.links, 0) / 5
      // As well known as the others: neither the only name one knows, nor the only one one does not.
      const near = rest
        .filter((item) => apart([...five, item]))
        .sort((a, b) => Math.abs(a.links - links) - Math.abs(b.links - links))
        .slice(0, 40)
      const others = [
        ...shuffled(near.slice(0, 12), `${value}-${n}`, ({ id }) => id),
        ...near.slice(12),
      ]
      found.push({ id: `wd-${name}-${value}-${n + 1}`, value, five, others, links })
    }
  }
  return found
    .sort((a, b) => b.links - a.links || (a.id < b.id ? -1 : 1))
    .slice(0, table.count)
}

async function lists(name: string, table: Table, download: Download): Promise<[Lang, Draft][]> {
  const ask = (query: string) => download('https://query.wikidata.org/sparql', { query })
  const { where, links } = table
  const read = readItems(await ask(sparql({ where, links, value: true })), table)
  const begun = begin(name, table, read)
  const pairs = begun.flatMap(({ value, others }) => others.map(({ id }) => `${id} ${value}`))
  const tied = new Set(doubtful)
  // In parts: the site gives each request a minute at most.
  for (let at = 0; at < pairs.length; at += 150) {
    for (const entry of bindings(await ask(ties(pairs.slice(at, at + 150), table.ties)))) {
      tied.add(`${idOf(entry, 'item')} ${idOf(entry, 'value')}`)
    }
  }
  const used = new Set<string>()
  const from = table.from ?? 1
  return begun.flatMap(({ id, value, five, others }, i) => {
    const intruder = others.find((item) => {
      const pair = `${item.id} ${value}`
      return !tied.has(pair) && !used.has(pair)
    })
    if (!intruder) return []
    used.add(`${intruder.id} ${value}`)
    return langs.map((lang): [Lang, Draft] => [
      lang,
      {
        id,
        type: 'list',
        theme: table.theme,
        difficulty: from + Math.floor((i / begun.length) * (6 - from)),
        text: table.text[lang](read.values.get(value)![lang]),
        fits: five.map((item) => capital(item.name[lang])),
        intruder: capital(intruder.name[lang]),
        source: `https://www.wikidata.org/wiki/${value}`,
        status: 'unverified',
      },
    ])
  })
}

export const wikidataLists: Source = {
  about: wikidata.about,
  pack: 'wikidata',
  async load(download) {
    const result: Record<Lang, Draft[]> = { fr: [], en: [] }
    for (const [name, table] of Object.entries(tables)) {
      for (const [lang, draft] of await lists(name, table, download)) result[lang].push(draft)
    }
    return result
  },
}
