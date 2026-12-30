import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { categories, type Category } from '../shared/letters.ts'
import { normalise } from '../shared/typed.ts'
import type { Lang } from '../shared/types.ts'
import { downloader, type Download } from './source.ts'

/**
 * Word lists of the "categories" round (docs/round-types.md): `npm run words` writes server/words/
 * again from Wikidata (CC0) and from the lists written by hand in tools/words/.
 */

/** What an item is, on `?i`, and how many Wikipedias must talk about it. */
type Query = [where: string, links: number]

const is = (...types: string[]) => `VALUES ?t { ${types.map((id) => `wd:${id}`).join(' ')} } ?i wdt:P31 ?t`
const kindOf = (type: string) => `?i wdt:P279/wdt:P279? wd:${type}`
const does = (job: string) => `?i wdt:P106 wd:${job}`
const taxon = (group: string) =>
  `?i wdt:P171+ wd:${group}; wdt:P225 ?latin FILTER EXISTS { ?i wdt:P1843 ?c FILTER(LANG(?c) = "fr") }`

const queries: Partial<Record<Category, Query[]>> = {
  firstname: [[is('Q12308941', 'Q11879590', 'Q3409032'), 4]],
  country: [[is('Q3624078'), 30]],
  city: [
    ['?i wdt:P31/wdt:P279* wd:Q515; wdt:P1082 ?p FILTER(?p > 100000)', 12],
    [`${is('Q484170')}; wdt:P1082 ?p FILTER(?p > 8000)`, 5],
    [`${is('Q515', 'Q3957', 'Q18511725')}; wdt:P17 wd:Q145`, 12],
    [`${is('Q5119')}`, 40],
  ],
  animal: [
    [taxon('Q7377'), 25],
    [taxon('Q10811'), 25],
    [taxon('Q10908'), 25],
    [taxon('Q25371'), 20],
    [is('Q39367'), 12],
  ],
  fruit: [
    [kindOf('Q3314483'), 10],
    [kindOf('Q11004'), 10],
  ],
  food: [
    ['?i wdt:P279+ wd:Q746549', 14],
    [kindOf('Q10943'), 10],
    [is('Q10943'), 10],
    [kindOf('Q477248'), 10],
    [kindOf('Q7802'), 10],
  ],
  job: [[is('Q28640', 'Q12737077'), 8]],
  sport: [[is('Q31629', 'Q349'), 10]],
  instrument: [['?i wdt:P279+ wd:Q34379', 10]],
  colour: [[is('Q1075'), 10]],
  clothing: [[kindOf('Q11460'), 20]],
  body: [[is('Q712378', 'Q103812529'), 30]],
  brand: [
    [is('Q431289', 'Q167270'), 12],
    [is('Q4830453', 'Q6881511', 'Q891723', 'Q786820'), 30],
  ],
  person: [
    [does('Q33999'), 50],
    [does('Q177220'), 60],
    [does('Q36180'), 70],
    [does('Q82955'), 90],
    [does('Q937857'), 60],
    [does('Q1028181'), 60],
    [does('Q36834'), 70],
    [does('Q2526255'), 60],
    [does('Q169470'), 70],
    [does('Q4964182'), 70],
    [does('Q10833314'), 50],
    [does('Q3665646'), 45],
    [does('Q11338576'), 40],
    [does('Q10841764'), 40],
    [does('Q11063'), 60],
    [does('Q11631'), 50],
    ['?i wdt:P27 wd:Q142; wdt:P31 wd:Q5', 40],
  ],
  film: [
    [is('Q11424'), 32],
    [is('Q29168811', 'Q24856', 'Q202866'), 20],
    [is('Q5398426', 'Q581714', 'Q63952888'), 25],
  ],
  music: [
    [is('Q215380', 'Q5741069', 'Q2088357', 'Q216337', 'Q641066', 'Q9212979'), 30],
    [does('Q177220'), 60],
    [does('Q2252262'), 35],
    [`${does('Q177220')}; wdt:P27 wd:Q142`, 15],
  ],
  game: [
    [is('Q7889'), 20],
    [is('Q7058673'), 15],
  ],
  character: [
    [is('Q15632617', 'Q15773317', 'Q15773347', 'Q1114461', 'Q15711870', 'Q95074'), 20],
    [is('Q3658341', 'Q80447738', 'Q50386450'), 20],
  ],
}

/** Labels that name an event, a list, a record company… and not the thing itself. */
const beside =
  /\p{N}{4}|\baux Jeux\b|\bat the \p{N}|^(?:list|liste) |\bRecords\b|\bolympi|championnat|championship/iu
/** Letters of our alphabet and the marks of ordinary titles. */
const plain = /^[\p{Script=Latin}\p{N}][\p{Script=Latin}\p{N} '’.,:&!?/+*-]{0,39}$/u

type Binding = Record<string, { value: string } | undefined>

async function fromWikidata(download: Download, [where, links]: Query, lang: Lang, job: boolean) {
  const label = (name: string, code: string) =>
    `OPTIONAL { ?i rdfs:label ?${name} FILTER(LANG(?${name}) = "${code}") }`
  const query = `SELECT DISTINCT ?i ?own ?any ?she ?latin WHERE {
${where} .
?i wikibase:sitelinks ?links FILTER(?links > ${links})
${label('own', lang)}
${label('any', 'mul')}
${job ? `OPTIONAL { ?i wdt:P2521 ?she FILTER(LANG(?she) = "${lang}") }` : ''}
}`
  const { results } = JSON.parse(
    await download('https://query.wikidata.org/sparql', { query, format: 'json' }),
  ) as { results: { bindings: Binding[] } }
  return results.bindings.flatMap((row) => {
    const name = row['own']?.value ?? row['any']?.value ?? ''
    if (name === row['latin']?.value) return []
    // "historien ou historienne": two names of the same job.
    return [[...name.split(' ou '), row['she']?.value ?? '']]
  })
}

/** Lists written by hand, by category: see the head of the files. */
export function readSeeds(text: string) {
  const seeds = new Map<string, { add: string[][]; drop: string[] }>()
  let current = { add: [] as string[][], drop: [] as string[] }
  for (const line of text.split('\n')) {
    const title = /^\[(\w+)\]$/.exec(line)?.[1]
    if (title) seeds.set(title, (current = { add: [], drop: [] }))
    if (title || !line || line.startsWith('#')) continue
    // A comma inside a title ("I, Robot") is written "I,_Robot".
    for (const word of line.split(', ').map((part) => part.trim().replaceAll('_', ' '))) {
      if (word.startsWith('-')) current.drop.push(normalise(word.slice(1)))
      else current.add.push(word.split('|'))
    }
  }
  return seeds
}

/** One line per thing, its names separated by "|"; the first list to give a name keeps it. */
export function merge(lists: string[][], drop: string[] = []): string[] {
  const seen = new Set(drop)
  const lines: string[] = []
  for (const names of lists) {
    const fresh = names
      .map((name) => name.replaceAll('’', "'").trim())
      .filter((name) => plain.test(name) && !beside.test(name) && normalise(name).length > 0)
    const keys = fresh.map(normalise)
    if (!fresh.length || keys.some((key) => seen.has(key))) continue
    lines.push(fresh.filter((_, index) => keys.indexOf(keys[index]!) === index).join('|'))
    for (const key of keys) seen.add(key)
  }
  return lines.sort((a, b) => (normalise(a) < normalise(b) ? -1 : 1))
}

async function main() {
  const download = downloader(process.env['WORDS_CACHE'] ?? 'data/import/words', 1000)
  for (const lang of ['fr', 'en'] as const) {
    const seeds = readSeeds(readFileSync(join(import.meta.dirname, 'words', `${lang}.txt`), 'utf8'))
    const folder = join(import.meta.dirname, '../server/words', lang)
    mkdirSync(folder, { recursive: true })
    for (const category of categories) {
      const found: string[][] = []
      try {
        for (const query of queries[category] ?? []) {
          found.push(...(await fromWikidata(download, query, lang, category === 'job')))
        }
      } catch (error) {
        // The list would lose words: the file already there is kept.
        console.error(`${lang}/${category}: ${error instanceof Error ? error.message : 'failed'}`)
        process.exitCode = 1
        continue
      }
      const { add = [], drop = [] } = seeds.get(category) ?? {}
      const lines = merge([...add, ...found], drop)
      writeFileSync(join(folder, `${category}.txt`), lines.join('\n') + '\n')
      console.log(`${lang}/${category}: ${add.length} by hand, ${lines.length} in all`)
    }
  }
}

if (import.meta.main) await main()
