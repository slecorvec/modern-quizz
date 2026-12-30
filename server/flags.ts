import { readFileSync } from 'node:fs'
import type { Difficulty, FlagQuestion, Lang } from '../shared/types.ts'
import { shuffle } from './random.ts'

/** Fun with flags: questions made from the data of `server/flags/`, never from a pack. */

const read = (path: string) => readFileSync(new URL(`flags/${path}`, import.meta.url), 'utf8')

export interface Country {
  code: string
  /** From 1, a flag that everybody knows, to 5. */
  level: number
  region: string
  fr: string
  /** "de la France". */
  of: string
  en: string
  /** The colours and the symbols that are on it for sure, then those in doubt. */
  has: string[]
  doubt: string[]
  /** Plain bands: nothing is left without the colours. */
  bands?: boolean
  /** The flags that look the most like it, the nearest first. */
  near: string[]
  /** Those that nobody can tell from it, with their colours, then without. */
  twins: string[]
  greyTwins: string[]
}
interface Written {
  text: string
  answer: string
  wrong: string[]
  explanation?: string
}
interface Story extends Record<Lang, Written> {
  id: string
  difficulty: number
  source: string
  /** The flag shown with the question. */
  shown?: string
}

export const countries = JSON.parse(read('countries.json')) as Country[]
export const stories = JSON.parse(read('questions.json')) as Story[]
const byCode = new Map(countries.map((country) => [country.code, country]))
const byId = new Map(stories.map((story) => [story.id, story]))

export const forms = ['name', 'pick', 'grey', 'detail', 'story'] as const
export type Form = (typeof forms)[number]
/** How often each one comes, compared with the others. */
const share: Record<Form, number> = { name: 3, pick: 2, story: 2, detail: 1, grey: 1 }

const details: Record<string, Record<Lang, string>> = {
  red: { fr: 'du rouge', en: 'red' },
  yellow: { fr: 'du jaune', en: 'yellow' },
  green: { fr: 'du vert', en: 'green' },
  blue: { fr: 'du bleu', en: 'blue' },
  white: { fr: 'du blanc', en: 'white' },
  black: { fr: 'du noir', en: 'black' },
  star: { fr: 'une étoile', en: 'a star' },
  crescent: { fr: 'un croissant de lune', en: 'a crescent moon' },
  cross: { fr: 'une croix', en: 'a cross' },
  sun: { fr: 'un soleil', en: 'a sun' },
  animal: { fr: 'un animal', en: 'an animal' },
  plant: { fr: 'une plante ou un arbre', en: 'a plant or a tree' },
  weapon: { fr: 'une arme', en: 'a weapon' },
}
/** Those that can be asked about by their absence. */
const absent: Record<string, Record<Lang, string>> = {
  red: { fr: 'de rouge', en: 'red' },
  yellow: { fr: 'de jaune', en: 'yellow' },
  green: { fr: 'de vert', en: 'green' },
  blue: { fr: 'de bleu', en: 'blue' },
  white: { fr: 'de blanc', en: 'white' },
  star: { fr: 'd’étoile', en: 'star' },
}

const texts: Record<Lang, Record<'name' | 'grey', string>> = {
  fr: {
    name: 'De quel pays est ce drapeau ?',
    grey: 'De quel pays est ce drapeau, sans ses couleurs ?',
  },
  en: {
    name: 'Which country has this flag?',
    grey: 'Which country has this flag, without its colours?',
  },
}

function detailText(sign: string, name: string, lang: Lang): string {
  if (sign === '+') {
    const what = details[name]![lang]
    return lang === 'fr'
      ? `Quel pays a ${what} sur son drapeau ?`
      : `Which country has ${what} on its flag?`
  }
  const what = absent[name]![lang]
  return lang === 'fr'
    ? `Quel pays n’a pas ${what} sur son drapeau ?`
    : `Which country has no ${what} on its flag?`
}

const bare = (name: string) => name.replace(/^the /, '')

/**
 * The whole question is in its key, which a saved game holds: `flag:name:fr:it,be,ie`,
 * `flag:detail+star:us:…`, `flag:story:us-stars`. Undefined for any other key.
 */
export function readFlag(key: string, lang: Lang): FlagQuestion | undefined {
  const [start, form = '', id = '', others = ''] = key.split(':')
  if (start !== 'flag') return
  if (form === 'story') {
    const story = byId.get(id)
    if (!story) return
    const { difficulty, shown } = story
    return { type: 'flag', key, difficulty, ...story[lang], ...(shown && { shown }) }
  }
  const right = byCode.get(id)
  const wrong = others.split(',').flatMap((code) => byCode.get(code) ?? [])
  const [, sign, name = ''] = /^detail([+-])([a-z]+)$/.exec(form) ?? []
  if (!right || wrong.length < 3) return
  if (sign ? !(sign === '+' ? details : absent)[name] : !['name', 'pick', 'grey'].includes(form)) return
  const nameOf = (country: Country) => (lang === 'fr' ? country.fr : bare(country.en))
  const text = sign
    ? detailText(sign, name, lang)
    : form !== 'pick'
      ? texts[lang][form as 'name' | 'grey']
      : lang === 'fr'
        ? `Quel est le drapeau ${right.of} ?`
        : `Which one is the flag of ${right.en}?`
  return {
    type: 'flag',
    key,
    text,
    difficulty: levelOf(form, right),
    answer: nameOf(right),
    wrong: wrong.map(nameOf),
    flags: Object.fromEntries([right, ...wrong].map((one) => [nameOf(one), one.code])),
    ...((form === 'name' || form === 'grey') && { shown: right.code }),
    ...(form === 'grey' && { grey: true }),
    ...(form === 'pick' && { pick: true }),
  }
}

const levelOf = (form: string, { level }: Country) => (form === 'grey' ? Math.min(5, level + 1) : level)

/** What must not come twice in a game: the wrong choices do not make another question. */
const identityOf = (key: string) => key.split(':').slice(0, 3).join(':')
const formOf = (key: string) => (/^flag:([a-z]+)/.exec(key)?.[1] ?? null) as Form | null

/** Written by hand: the others have nothing to correct. */
export const isStory = (key: string) => formOf(key) === 'story'

interface Draw {
  count: number
  levels: readonly number[]
  /** Level of an adaptive game, and how far from it a question stays a good one. */
  level?: number | null
  reach?: number
  difficulty: Difficulty
  /** The questions of the round already asked, then all those of the game. */
  asked?: string[]
  used?: Iterable<string>
}

function least<T>(list: T[], measure: (entry: T) => number): T[] {
  const values = list.map(measure)
  const best = Math.min(...values)
  return list.filter((_, i) => values[i] === best)
}

/** The questions of a round, as keys: the forms in turn, then the countries that have come the least. */
export function drawFlags({ count, levels, level = null, reach = 0, difficulty, asked = [], used = [] }: Draw) {
  const seen = new Set([...used].filter((key) => key.startsWith('flag:')).map(identityOf))
  const answers = new Map<string, number>()
  const note = (identity: string) => {
    seen.add(identity)
    const [, form, id] = identity.split(':') as [string, string, string]
    if (form !== 'story') answers.set(id, (answers.get(id) ?? 0) + 1)
  }
  for (const identity of seen) note(identity)
  const times = Object.fromEntries(forms.map((form) => [form, 0])) as Record<Form, number>
  let last: Form | null = null
  for (const key of asked) {
    last = formOf(key)
    if (last) times[last]++
  }
  // An adaptive game misleads as much as its level says.
  const tier = level === null ? difficulty : level <= 2 ? 'easy' : level < 4 ? 'normal' : 'hard'

  const candidates = (form: Form, within: readonly number[]): { key: string; level: number; id: string }[] => {
    if (form === 'story') {
      return stories
        .filter(({ id, difficulty }) => within.includes(difficulty) && !seen.has(`flag:story:${id}`))
        .map(({ id, difficulty }) => ({ key: `flag:story:${id}`, level: difficulty, id }))
    }
    const found = countries.filter((country) => within.includes(levelOf(form, country)))
    return found.flatMap((country) => {
      const { code } = country
      const entry = (name: string) => ({ key: `flag:${name}:${code}`, level: levelOf(form, country), id: code })
      if (form !== 'detail') {
        const possible = !(form === 'grey' && country.bands) && !seen.has(`flag:${form}:${code}`)
        return possible ? [entry(form)] : []
      }
      const names = [
        ...country.has.map((name) => `detail+${name}`),
        ...Object.keys(absent)
          .filter((name) => !country.has.includes(name) && !country.doubt.includes(name))
          .map((name) => `detail-${name}`),
      ].filter((name) => !seen.has(`flag:${name}:${code}`))
      return names.length > 0 ? [entry(shuffle(names)[0]!)] : []
    })
  }

  const keys: string[] = []
  while (keys.length < count) {
    // Two of the same form in a row, or another level, rather than no question at all.
    const next = [
      [forms.filter((form) => form !== last), levels] as const,
      [forms, levels] as const,
      [forms, [1, 2, 3, 4, 5]] as const,
    ]
      .values()
      .map(([among, within]) => pick(shuffle(among), within))
      .find((found) => found !== null)
    if (!next) break
    note(identityOf(next.key))
    times[next.form]++
    last = next.form
    keys.push(next.key)
  }
  return keys

  function pick(among: Form[], within: readonly number[]): { key: string; form: Form } | null {
    for (const form of among.toSorted((a, b) => (times[a] + 1) / share[a] - (times[b] + 1) / share[b])) {
      let left = shuffle(candidates(form, within))
      if (level !== null) left = least(left, (one) => Math.max(0, Math.abs(one.level - level) - reach))
      left = least(left, ({ id }) => answers.get(id) ?? 0)
      for (const { key, id } of left) {
        if (form === 'story') return { key, form }
        const wrong = wrongFor(byCode.get(id)!, key.split(':')[1]!, tier)
        if (wrong) return { key: `${key}:${wrong.join()}`, form }
      }
    }
    return null
  }
}

/** Three countries that mislead as much as the difficulty asks, or null when there are not three. */
function wrongFor(right: Country, form: string, difficulty: Difficulty): string[] | null {
  const [, sign, name = ''] = /^detail([+-])(.+)$/.exec(form) ?? []
  const grey = form === 'grey'
  const fits = (one: Country) => {
    if (grey && one.bands) return false
    if (!sign) return true
    return sign === '+' ? !one.has.includes(name) && !one.doubt.includes(name) : one.has.includes(name)
  }
  const apart = (a: Country, b: Country) =>
    a !== b && !a.twins.includes(b.code) && !(grey && (a.greyTwins.includes(b.code) || b.greyTwins.includes(a.code)))
  const place = (one: Country) => {
    const at = right.near.indexOf(one.code)
    return at < 0 ? Infinity : at
  }
  const further = (one: Country) => Math.max(0, Math.abs(one.level - right.level) - 1)
  const alike = (one: Country) => one.region === right.region || place(one) < Infinity
  // A small number for the ones to take first.
  const cost: Record<Difficulty, (one: Country) => number> = {
    easy: further,
    normal: (one) => further(one) * 2 + Number(!alike(one)),
    // One of the six nearest, whatever its place among them, so that the choices change.
    hard: (one) => (place(one) < 6 ? 0 : place(one) < Infinity ? 1 : one.region === right.region ? 2 : 3),
  }
  let left = shuffle(countries.filter((one) => fits(one) && apart(one, right)))
  const chosen: Country[] = []
  while (chosen.length < 3) {
    const [next] = least(left, cost[difficulty])
    if (!next) return null
    chosen.push(next)
    left = left.filter((one) => apart(one, next))
  }
  return chosen.map(({ code }) => code)
}

const drawings = new Map<string, string>()
/** The drawing of a flag. It names no country, and is in shades of grey when its colours would tell. */
export function drawingOf(code: string, grey: boolean): string {
  let drawing = drawings.get(code)
  if (!drawing) drawings.set(code, (drawing = read(`svg/${code}.svg`)))
  return grey ? drawing.replace('<svg ', '<svg style="filter:grayscale(1)" ') : drawing
}
