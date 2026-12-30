import type { Lang } from '../../shared/types.ts'
import { shuffled, type Download, type Draft } from '../source.ts'
import {
  cities,
  continents,
  countries,
  currencies,
  isles,
  peaks,
  rivers,
  seas,
  tongues,
  type Names,
} from './geography-names.ts'

/**
 * True or false in geography. The places are chosen by hand (geography-names.ts), the facts come
 * from Wikidata. A statement is written only when nobody can argue about it: one value at the
 * source, a wide margin between two numbers, nothing that changes from one year to the next.
 */
type Text = Record<Lang, string>
type Both = Record<Lang, Draft[]>
/** The values of one property, by item. */
type Facts = Map<string, string[]>
export type Point = readonly [latitude: number, longitude: number]

const labels = (lang: Lang) => `?item rdfs:label ?value FILTER(LANG(?value) = "${lang}")`
const simple = (property: string) => `?item wdt:${property} ?value`
/** In the unit of the international system. */
const amount = (property: string) =>
  `?item p:${property} [ a wikibase:BestRank; psn:${property}/wikibase:quantityAmount ?value ]`
const latitude = (property: string) => `?item p:${property}/psv:${property}/wikibase:geoLatitude ?value`
const links = '?item wikibase:sitelinks ?value'

const ids = {
  countries: Object.keys(countries),
  cities,
  rivers: Object.keys(rivers),
  peaks: Object.keys(peaks),
  isles: Object.keys(isles),
  seas: Object.keys(seas),
}
/** One small request for each property: together they take too long. */
const requests = {
  links: [Object.values(ids).flat(), links],
  capital: [ids.countries, simple('P36')],
  continent: [ids.countries, simple('P30')],
  area: [ids.countries, amount('P2046')],
  population: [ids.countries, simple('P1082')],
  official: [ids.countries, simple('P37')],
  currency: [ids.countries, simple('P38')],
  landlocked: [ids.countries, '?item wdt:P31 wd:Q123480 BIND("yes" AS ?value)'],
  north: [ids.countries, latitude('P1332')],
  south: [ids.countries, latitude('P1333')],
  capitalFr: [ids.countries, labels('fr').replace('?item', '?item wdt:P36 ?city . ?city')],
  capitalEn: [ids.countries, labels('en').replace('?item', '?item wdt:P36 ?city . ?city')],
  capitalLinks: [ids.countries, '?item wdt:P36/wikibase:sitelinks ?value'],
  seat: [ids.countries, '?item wdt:P36/wdt:P625 ?value'],
  cityFr: [ids.cities, labels('fr')],
  cityEn: [ids.cities, labels('en')],
  place: [ids.cities, simple('P625')],
  country: [[...ids.cities, ...ids.peaks, ...ids.isles], simple('P17')],
  length: [ids.rivers, amount('P2043')],
  mouth: [ids.rivers, simple('P403')],
  height: [ids.peaks, amount('P2044')],
  shore: [ids.seas, simple('P205')],
} satisfies Record<string, [string[], string]>

export type World = Record<keyof typeof requests, Facts>

export async function loadWorld(download: Download): Promise<World> {
  const world = {} as World
  for (const [name, [items, where]] of Object.entries(requests)) {
    const query = `SELECT DISTINCT ?item ?value WHERE {
VALUES ?item { ${items.map((id) => `wd:${id}`).join(' ')} }
${where} }`
    const reply = await download('https://query.wikidata.org/sparql', {
      query,
    })
    world[name as keyof World] = readFacts(reply)
  }
  return world
}

function readFacts(json: string): Facts {
  const { results } = JSON.parse(json) as {
    results: { bindings: Record<'item' | 'value', { value: string }>[] }
  }
  const last = (uri: string) => uri.replace(/^.*\/(?=Q\d+$)/, '')
  const facts: Facts = new Map()
  for (const { item, value } of results.bindings) {
    const id = last(item.value)
    facts.set(id, [...(facts.get(id) ?? []), last(value.value)].sort())
  }
  return facts
}

/** "Point(2.35 48.85)": the longitude comes first. */
export function readPoint(text = ''): Point | undefined {
  const [, longitude, lat] = /Point\((\S+) (\S+)\)/.exec(text) ?? []
  return lat === undefined ? undefined : [Number(lat), Number(longitude)]
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** "le Pérou", "les Pays-Bas": joined to "de" and "à". */
const joined = (name: string, le: string, les: string, other: string) =>
  name.startsWith('le ')
    ? `${le} ${name.slice(3)}`
    : name.startsWith('les ')
      ? `${les} ${name.slice(4)}`
      : `${other}${name}`
const of = (name: string) => (/^[AEIOUÉ]/.test(name) ? `d’${name}` : joined(name, 'du', 'des', 'de '))
const to = (name: string) => joined(name, 'au', 'aux', 'à ')
/** "en France", "en Iran", "au Pérou", "à Cuba". */
const inside = (name: string) => (/^(la |l’)/.test(name) ? `en ${name.replace(/^(la |l’)/, '')}` : to(name))
/** "que la France", "qu’Oman". */
const than = (name: string) => (/^[aeiouéîAEIOUÉÎ]/.test(name) ? `qu’${name}` : `que ${name}`)
const listed = (names: string[]) => names.join(', ')

/** One statement, true or false, in both languages. */
interface Said extends Text {
  /** The items it speaks about, the main one first. */
  about: string[]
  answer: boolean
  /** Always given with a false statement: what is true. */
  why?: Text
  /** Two values close to one another. */
  hard?: boolean
}

export function geography(world: World): Both {
  const one = (facts: Facts, id: string) => {
    const values = facts.get(id) ?? []
    return values.length === 1 ? values[0] : undefined
  }
  const number = (facts: Facts, id: string) => Number(one(facts, id) ?? NaN)
  const point = (facts: Facts, id: string) => readPoint(facts.get(id)?.[0])
  const fame = (id: string) => Number(world.links.get(id)?.[0] ?? 0)
  const said = (names: Names, id: string): Text => ({
    fr: names[id]![0],
    en: names[id]![1],
  })
  const land = (id: string) => said(countries, id)

  const result: Both = { fr: [], en: [] }
  /** Half true, half false: each statement is the first one that can be written so. */
  const write = (
    name: string,
    subjects: string[],
    say: (id: string, answer: boolean, left: string[]) => Said | undefined,
    most = 20,
  ) => {
    const left = shuffled(subjects, name, (id) => id)
    const ranks = subjects.toSorted((a, b) => fame(b) - fame(a))
    const level = (id: string) => {
      const share = ranks.indexOf(id) / ranks.length
      return share < 0.35 ? 2 : share < 0.75 ? 3 : 4
    }
    const found: Said[] = []
    while (found.length < most) {
      let next: Said | undefined
      for (const id of left) {
        next = say(
          id,
          found.length % 2 === 0,
          left.filter((other) => other !== id),
        )
        if (next) break
      }
      if (!next) break
      found.push(next)
      for (const id of next.about) if (left.includes(id)) left.splice(left.indexOf(id), 1)
    }
    for (const { about, answer, why, hard, ...text } of found) {
      for (const lang of ['fr', 'en'] as const) {
        result[lang].push({
          id: `wd-${name}-${about.join('-')}`,
          type: 'truefalse',
          theme: 'geography',
          difficulty: Math.max(...about.map((id) => (ranks.includes(id) ? level(id) : 2))) + (hard ? 1 : 0),
          text: capital(text[lang]),
          answer,
          ...(why && { explanation: capital(why[lang]) }),
          source: `https://www.wikidata.org/wiki/${about[0]}`,
          status: 'unverified',
        })
      }
    }
  }

  /** The countries one may take for this one: the nearest, and the best known of them. */
  const around = (id: string) => {
    const seat = point(world.seat, id)
    if (!seat) return []
    return ids.countries
      .filter((other) => other !== id && point(world.seat, other))
      .map((other) => ({
        other,
        far: distance(seat, point(world.seat, other)!) / fame(other),
      }))
      .sort((a, b) => a.far - b.far)
      .slice(0, 6)
      .map(({ other }) => other)
  }
  const oneAround = (seed: string, id: string) =>
    shuffled(beside[id] ?? around(id), seed, (other) => other)[0]
  const plural = (id: string) => land(id).fr.startsWith('les ')
  const alone = ids.countries.filter((id) => !plural(id))

  const city = (id: string): Text => ({
    fr: one(world.cityFr, id) ?? '',
    en: one(world.cityEn, id) ?? '',
  })
  const known = cities.filter((id) => city(id).fr && city(id).en)
  const countryOf = (id: string) => {
    const country = one(world.country, id)
    return country && countries[country] ? country : undefined
  }

  // The capital, or a larger city that is often taken for it.
  const seats = known.flatMap((id) => {
    const country = countryOf(id)
    const main = country && one(world.capital, country)
    return main && main !== id && !doubtful.capital.includes(country) ? [{ id, country }] : []
  })
  const rivals = new Map<string, string>()
  for (const { id, country } of seats.sort((a, b) => fame(b.id) - fame(a.id))) {
    // Nobody takes Rosario for the capital of Argentina.
    if (fame(id) < number(world.capitalLinks, country) * 0.6) continue
    if (!rivals.has(country)) rivals.set(country, id)
  }
  write('capcity', [...rivals.keys()], (id, answer) => {
    const main = {
      fr: one(world.capitalFr, id) ?? '',
      en: one(world.capitalEn, id) ?? '',
    }
    if (!main.fr || !main.en || givesAway(main, land(id))) return
    const name = answer ? main : city(rivals.get(id)!)
    return {
      about: [id],
      answer,
      fr: `${name.fr} est la capitale ${of(land(id).fr)}.`,
      en: `${name.en} is the capital of ${land(id).en}.`,
      ...(!answer && {
        why: {
          fr: `La capitale est ${main.fr}.`,
          en: `The capital is ${main.en}.`,
        },
      }),
    }
  })

  // In which country: a city, a mountain, an island.
  const placed =
    (
      name: string,
      naming: (id: string) => Text,
      text: (a: Text, where: Text) => Text,
      why: (where: Text) => Text,
    ) =>
    (id: string, answer: boolean): Said | undefined => {
      const country = countryOf(id)
      if (!country) return
      const other = oneAround(`${name}${id}`, country)
      if (!answer && !other) return
      return {
        about: [id],
        answer,
        ...text(naming(id), land(answer ? country : other!)),
        ...(!answer && { why: why(land(country)) }),
      }
    }
  const stands = (a: Text, where: Text): Text => ({
    fr: `${a.fr} se trouve ${inside(where.fr)}.`,
    en: `${a.en} is in ${where.en}.`,
  })
  const itStands = (where: Text): Text => ({
    fr: `C’est ${inside(where.fr)}.`,
    en: `It is in ${where.en}.`,
  })
  write('town', known, placed('town', city, stands, itStands))
  write(
    'summit',
    ids.peaks,
    placed('summit', (id) => said(peaks, id), stands, itStands),
  )
  write(
    'isle',
    ids.isles,
    placed(
      'isle',
      (id) => said(isles, id),
      (a, where) => ({
        fr: `${a.fr} appartient ${to(where.fr)}.`,
        en: `${a.en} belongs to ${where.en}.`,
      }),
      (where) => ({
        fr: `Le bon pays : ${where.fr}.`,
        en: `The right country: ${where.en}.`,
      }),
    ),
  )

  const continentOf = (id: string) => {
    const [first, ...others] = world.continent.get(id) ?? []
    return first && !others.length && continents[first] && !doubtful.continent.includes(id)
      ? first
      : undefined
  }
  const taken: Record<string, string[]> = {
    Q15: ['Q18', 'Q48'],
    Q18: ['Q15'],
    Q46: ['Q48'],
    Q48: ['Q15'],
    Q538: ['Q48'],
    Q55643: ['Q48'],
  }
  // Nobody hesitates about the best known countries.
  const discreet = alone
    .filter(continentOf)
    .sort((a, b) => fame(a) - fame(b))
    .slice(0, 60)
  write('continent', discreet, (id, answer) => {
    const right = continentOf(id)!
    if (givesAway(land(id), said(continents, right))) return
    const shown = answer ? right : shuffled(taken[right]!, id, (other) => other)[0]!
    return {
      about: [id],
      answer,
      ...stands(land(id), said(continents, shown)),
      ...(!answer && { why: itStands(said(continents, right)) }),
    }
  })

  /** Two items whose values are far enough apart, without being too easy. */
  const compared = (
    name: string,
    subjects: string[],
    value: (id: string) => number,
    [least, most]: [number, number],
    naming: (id: string) => Text,
    text: (a: Text, b: Text) => Text,
    why: (more: string, less: string) => Text,
  ) =>
    write(
      name,
      subjects.filter((id) => value(id) > 0),
      (id, answer, left) => {
        const ratio = (other: string) => value(id) / value(other)
        const other = left.find((one) => {
          const gap = Math.max(ratio(one), 1 / ratio(one))
          return gap >= least && gap <= most
        })
        if (!other) return
        const [more, less] = ratio(other) > 1 ? [id, other] : [other, id]
        const about = answer ? [more, less] : [less, more]
        return {
          about,
          answer,
          ...text(naming(about[0]!), naming(about[1]!)),
          why: why(more, less),
          hard: Math.max(ratio(other), 1 / ratio(other)) < (least + most) / 2,
        }
      },
    )
  /** "The Rhine: 1,230 km. The Loire: 1,010 km." Rounded: the sources differ by a few units. */
  const values =
    (names: Names, value: (id: string) => number, unit: string, step: number) =>
    (more: string, less: string): Text => {
      const show = (lang: Lang, colon: string) =>
        [more, less]
          .map((id) => {
            const rounded = Math.round(value(id) / step) * step
            return `${capital(said(names, id)[lang])}${colon}${rounded.toLocaleString(lang)} ${unit}.`
          })
          .join(' ')
      return { fr: show('fr', ' : environ '), en: show('en', ': about ') }
    }
  const sized = alone.filter((id) => !doubtful.size.includes(id))
  const area = (id: string) => number(world.area, id) / 1e6
  compared(
    'larger',
    sized.filter((id) => area(id) > 20_000),
    area,
    [1.5, 3],
    land,
    (a, b) => ({
      fr: `La superficie ${of(a.fr)} dépasse celle ${of(b.fr)}.`,
      en: `${a.en} covers a larger area than ${b.en}.`,
    }),
    values(countries, area, 'km²', 1000),
  )
  const population = (id: string) => number(world.population, id)
  compared(
    'peopled',
    sized.filter((id) => population(id) > 2e6),
    population,
    [1.7, 4],
    land,
    (a, b) => ({
      fr: `${a.fr} compte plus d’habitants ${than(b.fr)}.`,
      en: `${a.en} has more inhabitants than ${b.en}.`,
    }),
    (more) => ({
      fr: `Le plus peuplé des deux pays : ${land(more).fr}.`,
      en: `The one with more inhabitants: ${land(more).en}.`,
    }),
  )
  const length = (id: string) => number(world.length, id) / 1000
  compared(
    'longer',
    ids.rivers,
    length,
    [1.25, 2.5],
    (id) => said(rivers, id),
    (a, b) => ({
      fr: `Le cours ${of(a.fr)} est plus long que celui ${of(b.fr)}.`,
      en: `${a.en} is longer than ${b.en}.`,
    }),
    values(rivers, length, 'km', 10),
  )
  const height = (id: string) => number(world.height, id)
  compared(
    'higher',
    ids.peaks,
    height,
    [1.1, 1.8],
    (id) => said(peaks, id),
    (a, b) => ({
      fr: `${a.fr} culmine plus haut ${than(b.fr)}.`,
      en: `${a.en} is higher than ${b.en}.`,
    }),
    values(peaks, height, 'm', 10),
  )

  /** Two cities of different countries: maps deceive, by a few degrees. */
  const oriented = (
    name: string,
    side: (at: Point) => number,
    [least, most]: [number, number],
    close: (a: Point, b: Point) => boolean,
    text: (a: Text, b: Text) => Text,
  ) =>
    write(name, known, (id, answer, left) => {
      const at = point(world.place, id)
      const other =
        at &&
        left.find((one) => {
          const there = point(world.place, one)
          if (!there || countryOf(one) === countryOf(id) || !close(at, there)) return false
          const gap = Math.abs(side(at) - side(there))
          return gap >= least && gap <= most
        })
      if (!at || !other) return
      const [more, less] = side(at) > side(point(world.place, other)!) ? [id, other] : [other, id]
      const about = answer ? [more, less] : [less, more]
      return {
        about,
        answer,
        ...text(city(about[0]!), city(about[1]!)),
        ...(!answer && {
          why: {
            fr: `C’est l’inverse : ${text(city(more), city(less)).fr}`,
            en: `It is the other way round: ${text(city(more), city(less)).en}`,
          },
        }),
      }
    })
  oriented(
    'north',
    ([lat]) => lat,
    [2.5, 9],
    (a, b) => a[0] > 0 && b[0] > 0 && Math.abs(a[1] - b[1]) > 25,
    (a, b) => ({
      fr: `${a.fr} est plus au nord ${than(b.fr)}.`,
      en: `${a.en} is further north than ${b.en}.`,
    }),
  )
  oriented(
    'west',
    ([, lon]) => -lon,
    [2.5, 9],
    (a, b) => distance(a, b) < 3000,
    (a, b) => ({
      fr: `${a.fr} est plus à l’ouest ${than(b.fr)}.`,
      en: `${a.en} is further west than ${b.en}.`,
    }),
  )

  const coastal = alone.filter((id) => !doubtful.coast.includes(id))
  const landlocked = (id: string) => world.landlocked.has(id)
  // The countries one hesitates about: near one that is landlocked.
  write(
    'coast',
    coastal.filter((id) => landlocked(id) || around(id).slice(0, 4).some(landlocked)),
    (id, answer) =>
      landlocked(id) === answer
        ? undefined
        : {
            about: [id],
            answer,
            fr: `${land(id).fr} a un accès à la mer.`,
            en: `${land(id).en} has a coast on the sea.`,
            ...(!answer && {
              why: {
                fr: 'Ce pays est enclavé : il n’a aucune côte.',
                en: 'This country is landlocked: it has no coast.',
              },
            }),
          },
  )
  const bordered = ['Q4918', 'Q166', 'Q545', 'Q1693', 'Q13924', 'Q34675']
  write('shore', coastal, (id, answer) => {
    const sea = shuffled(bordered, id, (other) => other).find((one) => {
      const shores = world.shore.get(one) ?? []
      if (doubtful.shore.includes(`${one}-${id}`)) return false
      return answer
        ? shores.includes(id)
        : !shores.includes(id) &&
            around(id)
              .slice(0, 5)
              .some((other) => shores.includes(other))
    })
    if (!sea) return
    const best = world.shore
      .get(sea)!
      .filter((other) => countries[other])
      .sort((a, b) => fame(b) - fame(a))
      .slice(0, 3)
    const name = said(seas, sea)
    return {
      about: [id],
      answer,
      fr: `${land(id).fr} a une côte sur ${name.fr}.`,
      en: `${land(id).en} has a coast on ${name.en}.`,
      ...(!answer && {
        why: {
          fr: `Parmi les pays riverains : ${listed(best.map((one) => land(one).fr))}.`,
          en: `Among the countries on its shores: ${listed(best.map((one) => land(one).en))}.`,
        },
      }),
    }
  })

  // Between its northernmost and its southernmost point.
  const crossed = (id: string) => {
    const [north, south] = [number(world.north, id), number(world.south, id)]
    if (north > 0.5 && south < -0.5) return true
    return north < -2 || south > 2 ? false : undefined
  }
  write(
    'equator',
    alone.filter((id) => {
      const seat = point(world.seat, id)
      return seat && Math.abs(seat[0]) < 17 && !doubtful.equator.includes(id)
    }),
    (id, answer) =>
      crossed(id) !== answer
        ? undefined
        : {
            about: [id],
            answer,
            fr: `L’équateur traverse ${land(id).fr}.`,
            en: `The equator crosses ${land(id).en}.`,
            ...(!answer && {
              why:
                number(world.south, id) > 0
                  ? {
                      fr: 'Ce pays est tout entier au nord de l’équateur.',
                      en: 'The whole country is north of the equator.',
                    }
                  : {
                      fr: 'Ce pays est tout entier au sud de l’équateur.',
                      en: 'The whole country is south of the equator.',
                    },
            }),
          },
  )

  const spoken = (id: string) => (world.official.get(id) ?? []).filter((one) => tongues[one])
  write(
    'tongue',
    ids.countries.filter((id) => spoken(id).length && !doubtful.tongue.includes(id)),
    (id, answer) => {
      const right = spoken(id)
      const several = world.official.get(id)!.length > 1
      const near = around(id).flatMap((other) => (doubtful.tongue.includes(other) ? [] : spoken(other)))
      const pick = (from: string[]) => shuffled([...new Set(from)], id, (other) => other)[0]
      const shown = pick(answer ? right : near.filter((one) => !right.includes(one)))
      // "German is an official language of Germany" is no question.
      if (!shown || givesAway(said(tongues, shown), land(id))) return
      return {
        about: [id],
        answer,
        fr: `${said(tongues, shown).fr} est une langue officielle ${of(land(id).fr)}.`,
        en: `${said(tongues, shown).en} is an official language of ${land(id).en}.`,
        ...(!answer && {
          why: {
            fr: `${several ? 'Parmi ses langues officielles' : 'Sa langue officielle'} : ${listed(right.map((one) => said(tongues, one).fr))}.`,
            en: `${several ? 'Among its official languages' : 'Its official language'}: ${listed(right.map((one) => said(tongues, one).en))}.`,
          },
        }),
      }
    },
  )

  const paid = (id: string) => {
    const money = one(world.currency, id)
    return money && currencies[money] && !doubtful.money.includes(id) ? money : undefined
  }
  write('money', ids.countries.filter(paid), (id, answer) => {
    const right = said(currencies, paid(id)!)
    const near = around(id).flatMap((other) => paid(other) ?? [])
    const shown = answer
      ? right
      : shuffled(near, id, (other) => other)
          .map((other) => said(currencies, other))
          // "The franc" is not wrong enough for a country that pays in CFA francs.
          .find(({ fr, en }) => !fr.startsWith(right.fr) && !right.fr.startsWith(fr) && en !== right.en)
    if (!shown) return
    return {
      about: [id],
      answer,
      fr: `La monnaie ${of(land(id).fr)} est ${shown.fr}.`,
      en: `The currency of ${land(id).en} is ${shown.en}.`,
      ...(!answer && {
        why: { fr: `C’est ${right.fr}.`, en: `It is ${right.en}.` },
      }),
    }
  })

  const mouth = (id: string) => {
    const sea = one(world.mouth, id)
    return sea && seas[sea] ? sea : undefined
  }
  const flowing = ids.rivers.filter((id) => mouth(id) && !doubtful.mouth.includes(id))
  write('mouth', flowing, (id, answer) => {
    const right = mouth(id)!
    // The sea of a river of the same region.
    const others = right === 'Q97' ? [atlantic[id] ?? 'Q98'] : (confused[right] ?? [])
    const shown = answer ? right : shuffled(others, id, (other) => other)[0]
    if (!shown) return
    const text = (sea: string): Text => ({
      fr: `${said(rivers, id).fr} se jette dans ${said(seas, sea).fr}.`,
      en: `${said(rivers, id).en} flows into ${said(seas, sea).en}.`,
    })
    return {
      about: [id],
      answer,
      ...text(shown),
      ...(!answer && {
        why: {
          fr: `C’est ${said(seas, right).fr}.`,
          en: `It is ${said(seas, right).en}.`,
        },
      }),
    }
  })
  return result
}

/** The nearest capital is a poor guide for the largest countries, or in the middle of an ocean. */
const beside: Record<string, string[]> = {
  // United States, Canada, Russia, Australia, Ecuador, Argentina, Iceland.
  ...{
    Q30: ['Q16', 'Q96'],
    Q16: ['Q30'],
    Q159: ['Q230', 'Q232'],
    Q408: ['Q664', 'Q252'],
  },
  ...{ Q736: ['Q739', 'Q419'], Q414: ['Q298', 'Q750'], Q189: ['Q20', 'Q35'] },
}

/** The seas one may take for this one, none of which holds it. */
const confused: Record<string, string[]> = {
  Q4918: ['Q13924', 'Q97', 'Q166'],
  Q166: ['Q5484', 'Q13924', 'Q35000'],
  Q545: ['Q1693', 'Q166'],
  Q1693: ['Q545', 'Q34640'],
  Q13924: ['Q38882', 'Q166'],
  Q98: ['Q97', 'Q12630'],
  Q1239: ['Q97'],
  Q5484: ['Q166', 'Q35000'],
  Q23883: ['Q4918'],
  Q34640: ['Q1693', 'Q97'],
  Q12630: ['Q98', 'Q132811'],
  Q38684: ['Q58705', 'Q37660'],
  Q58705: ['Q38684', 'Q34675'],
  Q41430: ['Q1239', 'Q4918'],
  Q45341: ['Q41602', 'Q37660'],
  Q37660: ['Q38684', 'Q45341'],
  Q35000: ['Q5484', 'Q13924'],
  Q44725: ['Q41602', 'Q97'],
  Q132811: ['Q12630', 'Q97'],
  Q47632: ['Q37660', 'Q58705'],
  Q38882: ['Q13924'],
  Q41602: ['Q44725', 'Q45341'],
  Q33629: ['Q7988', 'Q545'],
  Q7988: ['Q33629', 'Q41602'],
}

/**
 * For the rivers of the Atlantic, it depends on the shore. The Mediterranean Sea: Tagus, Douro,
 * Loire. The Indian Ocean: Congo, Orange, Senegal, Gambia. The Pacific Ocean: the others.
 */
const atlantic: Record<string, string> = {
  ...{ Q14294: 'Q4918', Q14299: 'Q4918', Q1469: 'Q4918' },
  ...{ Q3503: 'Q1239', Q181475: 'Q1239', Q3569: 'Q1239', Q160819: 'Q1239' },
}

/** Read by hand: Wikidata simplifies, or the answer depends on who is asked. */
const doubtful = {
  // Netherlands, Switzerland, South Africa, Bolivia, Benin, Malaysia, Burundi, Ivory Coast,
  // Sri Lanka, Indonesia: the government sits elsewhere, or the capital moves. Too easy: France,
  // Germany, Italy, Spain, United Kingdom.
  capital: [
    ...['Q55', 'Q39', 'Q258', 'Q750', 'Q962', 'Q833', 'Q967', 'Q1008', 'Q854', 'Q252'],
    ...['Q142', 'Q183', 'Q38', 'Q29', 'Q145'],
  ],
  // On two continents: Turkey, Russia, Kazakhstan, Egypt, Georgia, Armenia, Azerbaijan, Indonesia.
  continent: ['Q43', 'Q159', 'Q232', 'Q79', 'Q230', 'Q399', 'Q227', 'Q252'],
  // Overseas or disputed land: France, Denmark, Norway, Morocco, Serbia, Ukraine, Russia, Syria,
  // India, Pakistan, Georgia, Azerbaijan, Moldova, Somalia, Sudan, South Sudan, North Korea,
  // Eritrea, Afghanistan: no safe count of the land or of the people.
  size: [
    ...['Q142', 'Q35', 'Q20', 'Q1028', 'Q403', 'Q212', 'Q159', 'Q858', 'Q668', 'Q843'],
    ...['Q230', 'Q227', 'Q217', 'Q1045', 'Q1049', 'Q958', 'Q423', 'Q986', 'Q889'],
  ],
  // On the Caspian Sea only: Kazakhstan, Turkmenistan, Azerbaijan. Not marked: Uzbekistan.
  coast: ['Q232', 'Q874', 'Q227', 'Q265'],
  // Gulf: Oman, by an exclave. North Sea: Sweden. Adriatic: Greece. Mediterranean: United Kingdom.
  shore: ['Q34675-Q842', 'Q1693-Q34', 'Q13924-Q41', 'Q4918-Q145'],
  // Equatorial Guinea has land on both sides, none on the line.
  equator: ['Q983'],
  // Recent changes, or a status that is argued about: Mali, Burkina Faso, Niger, India, Sri
  // Lanka, Malaysia, Australia, United States, United Kingdom, New Zealand, Pakistan, Italy,
  // Chile, Mexico, Uruguay, Argentina, Bangladesh, Eritrea, Ukraine, Moldova, Thailand,
  // Uganda, Sudan, South Sudan, Nigeria.
  tongue: [
    ...['Q912', 'Q965', 'Q1032', 'Q668', 'Q854', 'Q833', 'Q408', 'Q30', 'Q145', 'Q664'],
    ...['Q843', 'Q298', 'Q96', 'Q77', 'Q414', 'Q902', 'Q986', 'Q212', 'Q217', 'Q869'],
    ...['Q1036', 'Q1049', 'Q958', 'Q1033'],
  ],
  // Recent changes, or several currencies: Bulgaria, Montenegro, Zimbabwe, Panama, Ecuador,
  // El Salvador, Lebanon, Syria, Venezuela. They may leave the CFA franc: Mali, Burkina Faso, Niger.
  money: [
    ...['Q219', 'Q236', 'Q954', 'Q804', 'Q736', 'Q792', 'Q822', 'Q858', 'Q717'],
    ...['Q912', 'Q965', 'Q1032'],
  ],
  // The Amur ends in a strait.
  mouth: ['Q6862'],
}

/** "Algiers is the capital of Algeria": the words say it. */
function givesAway(a: Text, b: Text): boolean {
  const start = (text: string) =>
    text
      .replace(/^(la |le |les |l’|the )/, '')
      .normalize('NFD')
      .slice(0, 4)
      .toLowerCase()
  return start(a.fr) === start(b.fr) || start(a.en) === start(b.en)
}

/** In kilometres, on the globe. */
export function distance([lat1, lon1]: Point, [lat2, lon2]: Point): number {
  const rad = Math.PI / 180
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2
  return 12_742 * Math.asin(Math.sqrt(h))
}
