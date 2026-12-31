import type { Lang } from './types.ts'

/**
 * Debate: characters to rank together on the main screen. No phone, no point, no timer: a person leads.
 * Every function gives a new table, or the same one when the move is not possible.
 */
export const debateModes = ['tiers', 'blind', 'duel'] as const
export type DebateMode = (typeof debateModes)[number]
export const tierNames = ['S', 'A', 'B', 'C', 'D'] as const
export const characterKinds = ['film', 'series', 'manga', 'comic', 'book', 'game'] as const
export type CharacterKind = (typeof characterKinds)[number]

interface Named {
  name: string
  work: string
}
export interface Character extends Named {
  /** `own`: added by whoever plays, kept in their browser. */
  kind: CharacterKind | 'own'
  /** Where the name or the work is another one in English. */
  en?: Partial<Named>
  /** The end of an address of Wikimedia, from the name of the wiki. */
  image?: string
}

/** Characters go by their French name, which is unique. */
export interface Table {
  mode: DebateMode
  /** The first one is on screen. */
  pile: string[]
  tiers: string[][]
  places: (string | null)[]
  swaps: number
  champion: string | null
  /** In a row, by the champion. */
  wins: number
}

const places = 10
const swaps = 2

export function deal(mode: DebateMode, names: string[]): Table {
  const [first = null, ...others] = names
  const duel = mode === 'duel'
  return {
    mode,
    pile: duel ? others : names,
    tiers: tierNames.map(() => []),
    places: Array<null>(places).fill(null),
    swaps,
    champion: duel ? first : null,
    wins: 0,
  }
}

const without = (list: string[], name: string) => list.filter((one) => one !== name)

/** The card on screen, or one that is already ranked, goes to the end of a tier. */
export function rank(table: Table, tier: number, name = table.pile[0]): Table {
  if (name === undefined || table.tiers[tier]!.includes(name)) return table
  return {
    ...table,
    pile: without(table.pile, name),
    tiers: table.tiers.map((list, i) => [...without(list, name), ...(i === tier ? [name] : [])]),
  }
}

/** Nobody knows the character, or it is out of the rules. */
export function setAside(table: Table, name = table.pile[0]): Table {
  if (name === undefined) return table
  return {
    ...table,
    pile: without(table.pile, name),
    tiers: table.tiers.map((list) => without(list, name)),
  }
}

/** Blind ranking: the card on screen takes a free place. */
export function place(table: Table, at: number): Table {
  const [name, ...pile] = table.pile
  if (name === undefined || table.places[at] !== null) return table
  return { ...table, pile, places: table.places.with(at, name) }
}

export function swap(table: Table, from: number, to: number): Table {
  const { places } = table
  if (from === to || table.swaps === 0 || !places[from]) return table
  return { ...table, places: places.with(from, places[to]!).with(to, places[from]), swaps: table.swaps - 1 }
}

/** Duel: the winner stays, and meets the next one. */
export function win(table: Table, champion: boolean): Table {
  const [challenger, ...pile] = table.pile
  if (challenger === undefined) return table
  return champion
    ? { ...table, pile, wins: table.wins + 1 }
    : { ...table, pile, champion: challenger, wins: 1 }
}

/** One line per card, `Name | Work`; a name already there is left out. */
export function readOwn(text: string, taken: Iterable<string> = []): Character[] {
  const names = new Set(taken)
  return text.split('\n').flatMap((line) => {
    const [name = '', ...work] = line.split('|').map((part) => part.trim())
    if (!name || names.has(name)) return []
    names.add(name)
    return [{ name, work: work.join(' | '), kind: 'own' as const }]
  })
}

/** What a browser had kept, if it still makes sense: the list of characters may have changed since. */
export function restore(saved: unknown, names: Set<string>): Table | null {
  const table = saved as Table | null
  const isList = (list: unknown): list is string[] => Array.isArray(list)
  if (!table || !debateModes.includes(table.mode) || !isList(table.tiers) || !isList(table.places)) return null
  if (!isList(table.pile) || table.tiers.length !== tierNames.length || !table.tiers.every(isList)) return null
  if (table.places.length !== places || !Number.isInteger(table.swaps) || !Number.isInteger(table.wins)) return null
  const known = (list: string[]) => list.filter((name) => names.has(name))
  const kept = (name: string | null) => (name !== null && names.has(name) ? name : null)
  const champion = kept(table.champion)
  // Without its champion, a duel has nothing left to go on with.
  if (table.mode === 'duel' && champion === null) return null
  return {
    ...table,
    pile: known(table.pile),
    tiers: table.tiers.map(known),
    places: table.places.map(kept),
    champion,
  }
}

/** The name and the work, in the language of the screen. */
export const wordsOf = (card: Character, lang: Lang) => (lang === 'en' ? { ...card, ...card.en } : card)

/** Wikimedia serves the reduced copies from a site of their own. */
export const pictureOf = ({ image }: Character) =>
  image && `https://${image.includes('/thumb/') ? 'thumb' : 'upload'}.wikimedia.org/wikipedia/${image}`
/** The page of the file: who made it, and its licence. */
export function sourceOf({ image }: Character): string | undefined {
  if (!image) return undefined
  const [wiki, ...parts] = image.split('/')
  const file = parts[0] === 'thumb' ? parts.at(-2) : parts.at(-1)
  return `https://${wiki === 'commons' ? 'commons.wikimedia' : `${wiki}.wikipedia`}.org/wiki/File:${file}`
}
