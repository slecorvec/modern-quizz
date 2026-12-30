import { describe, expect, it } from 'vitest'
import type { Download, Draft } from '../tools/source.ts'
import { countries, currencies, peaks, rivers, seas, tongues } from '../tools/sources/geography-names.ts'
import { wikidata } from '../tools/sources/wikidata.ts'

type Facts = Record<string, string | number | (string | number)[]>
const place = (lat: number, lon: number) => `Point(${lon} ${lat})`

/** What a query asks for, by what it holds: the saved answers bear these names. */
const asks: [name: string, held: string][] = [
  ['capitalFr', '?city rdfs:label ?value FILTER(LANG(?value) = "fr")'],
  ['capitalEn', '?city rdfs:label ?value FILTER(LANG(?value) = "en")'],
  ['capitalLinks', 'wdt:P36/wikibase:sitelinks'],
  ['seat', 'wdt:P36/wdt:P625'],
  ['links', 'wikibase:sitelinks'],
  ['labelFr', '= "fr"'],
  ['labelEn', '= "en"'],
  ['landlocked', 'wd:Q123480'],
  ...['P36', 'P30', 'P1082', 'P37', 'P38', 'P625', 'P17', 'P403', 'P205'].map(
    (property): [string, string] => [property, `wdt:${property} ?value`],
  ),
  ...['P2046', 'P2043', 'P2044', 'P1332', 'P1333'].map((property): [string, string] => [property, `psn:${property}/`]),
  ['P1332', 'psv:P1332'],
  ['P1333', 'psv:P1333'],
]

/** The statements written from these facts, and from nothing else. */
async function write(world: Record<string, Facts>) {
  const answer: Download = async (_, form) => {
    const query = form!['query']!
    // The other tables, those of the films and of the rest, are empty here.
    if (!query.includes('VALUES ?item')) return JSON.stringify({ results: { bindings: [] } })
    const [name] = asks.find(([, held]) => query.includes(held))!
    const items = new Set(query.match(/(?<=wd:)Q\d+/g))
    const known: Facts = name === 'links' ? Object.fromEntries([...items].map((id) => [id, 100])) : (world[name] ?? {})
    const bindings = Object.entries(known).flatMap(([id, values]) =>
      items.has(id) ? [values].flat().map((value) => ({ item: { value: `http://x/${id}` }, value: { value: String(value) } })) : [],
    )
    return JSON.stringify({ results: { bindings } })
  }
  const { fr = [], en = [] } = await wikidata.load(answer)
  expect(fr.map(({ id, answer }) => [id, answer])).toEqual(en.map(({ id, answer }) => [id, answer]))
  for (const draft of [...fr, ...en]) {
    expect(draft).toMatchObject({ type: 'truefalse', theme: 'geography' })
    if (draft.answer === false) expect(draft.explanation, draft.id).toBeTruthy()
    expect(draft.text).not.toMatch(/undefined|NaN| (de|à) les? |\bque [AEIOUÉ]/)
  }
  const of = (list: Draft[], kind: string) => list.filter(({ id }) => id.startsWith(`wd-${kind}-`))
  return { fr: (kind: string) => of(fr, kind), en: (kind: string) => of(en, kind), all: en }
}

/** Two numbers compared: the items, the property, what a value is multiplied by, the least gap. */
const compared = [
  { kind: 'larger', names: countries, property: 'P2046', ids: ['Q45', 'Q41', 'Q36', 'Q33'], start: 5e10, least: 1.5 },
  { kind: 'peopled', names: countries, property: 'P1082', ids: ['Q45', 'Q41', 'Q36', 'Q33'], start: 5e6, least: 1.7 },
  { kind: 'longer', names: rivers, property: 'P2043', ids: ['Q584', 'Q1469', 'Q643', 'Q1471'], start: 5e5, least: 1.25 },
  { kind: 'higher', names: peaks, property: 'P2044', ids: ['Q39231', 'Q16990', 'Q583', 'Q524'], start: 2000, least: 1.1 },
]

describe('the statements of geography', () => {
  it('[PACK-17] compare two numbers, only when they are far enough apart', async () => {
    for (const { kind, names, property, ids, start, least } of compared) {
      const [a, b] = ids as [string, string]
      const pair = async (ratio: number) =>
        (await write({ [property]: { [a]: start, [b]: start * ratio } })).en(kind)
      expect(await pair(least - 0.02), kind).toEqual([])
      expect(await pair(least + 0.02), kind).toHaveLength(1)
      // Two values at the source: which one is right?
      const twice = { [property]: { [a]: start, [b]: [start * (least + 0.02), start * 9] } }
      expect((await write(twice)).en(kind), kind).toEqual([])

      const values = Object.fromEntries(ids.map((id, i) => [id, start * (i % 2 ? least + 0.1 : 1)]))
      const { fr, en } = await write({ [property]: values })
      expect(new Set(en(kind).map(({ answer }) => answer)), kind).toEqual(new Set([true, false]))
      for (const [lang, list] of [fr(kind), en(kind)].entries()) {
        for (const { id, answer, text, explanation } of list) {
          const [first, second] = id.match(/Q\d+/g) as [string, string]
          expect(answer, id).toBe(values[first]! > values[second]!)
          const name = (one: string) => names[one]![lang]!.replace(/^(le |la |l’|the )/i, '')
          expect(text.indexOf(name(first)), text).toBeGreaterThan(-1)
          expect(text.indexOf(name(first)), text).toBeLessThan(text.indexOf(name(second)))
          expect(explanation, id).toContain(name(answer ? first : second))
        }
      }
    }
  })

  it('[PACK-17] tell which city is further north or west, only when it is clear', async () => {
    const ids = ['Q1297', 'Q1726', 'Q34600', 'Q406']
    const labels = Object.fromEntries(ids.map((id) => [id, `City ${id}`]))
    const own = { labelFr: labels, labelEn: labels, P17: { Q1297: 'Q30', Q1726: 'Q183', Q34600: 'Q17', Q406: 'Q43' } }
    const cases = {
      north: (gap: number, i: number) => place(40 + gap * i, -90 + 60 * i),
      west: (gap: number, i: number) => place(40, 10 - gap * i),
    }
    for (const [kind, at] of Object.entries(cases)) {
      const pair = async (gap: number) =>
        (await write({ ...own, P625: { Q1297: at(gap, 0), Q1726: at(gap, 1) } })).en(kind)
      expect(await pair(2.4), kind).toEqual([])
      expect(await pair(2.6), kind).toHaveLength(1)
      const { en } = await write({ ...own, P625: Object.fromEntries(ids.map((id, i) => [id, at(2.6, i)])) })
      expect(en(kind).map(({ answer }) => answer)).toEqual([true, false])
      for (const { id, answer, text, explanation } of en(kind)) {
        const [first, second] = id.match(/Q\d+/g) as [string, string]
        expect(answer, id).toBe(ids.indexOf(first) > ids.indexOf(second))
        expect(text).toMatch(new RegExp(`^City ${first} .* than City ${second}\\.$`))
        if (!answer) expect(explanation).toMatch(new RegExp(`City ${second} .* than City ${first}\\.$`))
      }
    }
  })

  it('[PACK-17] say where the equator, the coasts and the continents are', async () => {
    const seat = {
      ...{ Q114: place(-1, 37), Q115: place(9, 39), Q1000: place(0, 9), Q924: place(-6, 35), Q1036: place(0, 32) },
      ...{ Q29: place(40, -4), Q142: place(49, 2), Q39: place(47, 7), Q40: place(48, 16), Q232: place(51, 71) },
    }
    const { en, all } = await write({
      seat,
      // Gabon only touches the line here; nobody knows where Uganda ends.
      P1332: { Q114: 5, Q115: 15, Q1000: 0.3, Q924: -2.5, Q1036: 4 },
      P1333: { Q114: -5, Q115: 3, Q1000: -4, Q924: -11 },
      landlocked: { Q39: 'yes', Q40: 'yes', Q232: 'yes' },
      P30: { Q115: 'Q15', Q142: ['Q46', 'Q18'], Q40: 'Q46', Q232: 'Q48', Q924: 'Q15' },
    })
    const answers = (kind: string) => Object.fromEntries(en(kind).map(({ id, answer }) => [id.split('-')[2], answer]))
    expect(answers('equator')).toEqual({ Q114: true, Q115: false })
    expect(en('equator')[1]!.explanation).toBe('The whole country is north of the equator.')
    // Kazakhstan has the Caspian Sea.
    const coasts = answers('coast')
    expect(coasts).not.toHaveProperty('Q232')
    expect(Object.keys(coasts).length).toBeGreaterThan(1)
    for (const [id, answer] of Object.entries(coasts)) expect(answer, id).toBe(!['Q39', 'Q40'].includes(id))
    expect(Object.keys(answers('continent')).toSorted()).toEqual(['Q115', 'Q40', 'Q924'])
    expect(all.length).toBeGreaterThan(5)
  })

  it('[PACK-17] name what the source names, or something else and the truth', async () => {
    const lands = ['Q142', 'Q183', 'Q29', 'Q45', 'Q31', 'Q38', 'Q36', 'Q35']
    const each = <T>(value: (id: string, i: number) => T) => Object.fromEntries(lands.map((id, i) => [id, value(id, i)]))
    const towns = { Q456: 'Q142', Q1055: 'Q183', Q1492: 'Q29', Q36433: 'Q45', Q1296: 'Q31', Q490: 'Q38', Q31487: 'Q36' }
    const cityNames = Object.fromEntries(Object.keys(towns).map((id) => [id, `City ${id}`]))
    const own = { Q583: 'Q142', Q3375: 'Q183', Q38954: 'Q29', Q16990: 'Q38' }
    const islands = { Q8828: 'Q29', Q1460: 'Q38', Q3237: 'Q183', Q769680: 'Q35' }
    const mouths = { Q584: 'Q1693', Q1653: 'Q166', Q643: 'Q13924', Q3392: 'Q4918' }
    const money = each((_, i) => (i < 6 ? 'Q4916' : i === 6 ? 'Q123213' : 'Q25417'))
    const speech = { Q142: 'Q150', Q183: 'Q188', Q29: 'Q1321', Q45: 'Q5146', Q31: ['Q150', 'Q188', 'Q7411'], Q38: 'Q652' }
    const spoken: Record<string, string[]> = Object.fromEntries(Object.entries(speech).map(([id, one]) => [id, [one].flat()]))
    const { en } = await write({
      seat: each((_, i) => place(45 + i, i)),
      P36: each((id) => `Q9${id.slice(1)}`),
      ...{ capitalFr: each((id) => `Seat ${id}`), capitalEn: each((id) => `Seat ${id}`), capitalLinks: each(() => 100) },
      ...{ labelFr: cityNames, labelEn: cityNames, P625: {} },
      ...{ P17: { ...towns, ...own, ...islands }, P403: mouths, P38: money, P37: speech },
      P205: { Q545: ['Q183', 'Q36', 'Q35'], Q1693: ['Q142', 'Q183', 'Q31', 'Q35'] },
    })
    const land = (id: string) => countries[id]![1]
    const right: Record<string, (id: string) => string[]> = {
      capcity: (id) => [`Seat ${id}`],
      town: (id) => [land(towns[id as keyof typeof towns])],
      summit: (id) => [land(own[id as keyof typeof own])],
      isle: (id) => [land(islands[id as keyof typeof islands])],
      mouth: (id) => [seas[mouths[id as keyof typeof mouths]]![1]],
      money: (id) => [currencies[money[id]!]![1]],
      tongue: (id) => spoken[id]!.map((one) => tongues[one]![1]),
    }
    for (const [kind, truth] of Object.entries(right)) {
      const list = en(kind)
      expect(new Set(list.map(({ answer }) => answer)), kind).toEqual(new Set([true, false]))
      for (const { id, answer, text, explanation } of list) {
        const names = truth(id.split('-')[2]!)
        const says = (where: string) => names.some((name) => where.toLowerCase().includes(name.toLowerCase()))
        expect(says(text), text).toBe(answer)
        if (!answer) expect(says(explanation!), explanation).toBe(true)
      }
    }
    // The true ones are read from the list of the sea, the false ones are not in it.
    const shores = { 'the Baltic Sea': ['Q183', 'Q36', 'Q35'], 'the North Sea': ['Q142', 'Q183', 'Q31', 'Q35'] }
    expect(en('shore').length).toBeGreaterThan(3)
    for (const { id, answer, text } of en('shore')) {
      const [, list] = Object.entries(shores).find(([name]) => text.includes(name))!
      expect(answer, text).toBe(list.includes(id.split('-')[2]!))
    }
  })
})
