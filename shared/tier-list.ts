import type { Lang } from './types.ts'

/**
 * Tier list: characters to rank together on the main screen, which holds all of it. The phones only vote
 * (ballot.ts), and a person leads. Every function gives a new table, or the same one when the move is not
 * possible.
 */
export const tierListModes = ['tiers', 'blind', 'duel'] as const
export type TierListMode = (typeof tierListModes)[number]
export const tierNames = ['S', 'A', 'B', 'C', 'D'] as const
/** The kinds of works, and the genres of each one. */
export const genres = {
  film: ['scifi', 'fantasy', 'action', 'hero', 'animation', 'comedy'],
  series: ['comedy', 'crime', 'fantasy', 'scifi', 'hero', 'adventure'],
  manga: ['action', 'fantasy', 'dark', 'family'],
  comic: ['hero', 'european', 'dark'],
  book: ['fantasy', 'french', 'scifi'],
  game: ['shooter', 'rpg', 'adventure', 'strategy', 'story', 'crime', 'puzzle'],
} as const
export type CharacterKind = keyof typeof genres
export type Genre = (typeof genres)[CharacterKind][number]
export const characterKinds = Object.keys(genres) as CharacterKind[]

interface Named {
  name: string
  work: string
}
export interface Character extends Named {
  /** `own`: added by whoever plays, kept in their browser. */
  kind: CharacterKind | 'own'
  /** All but `own` have one. */
  genre?: Genre
  /** Where the name or the work is another one in English. */
  en?: Partial<Named>
  /** The end of an address of Wikimedia, from the name of the wiki. */
  image?: string
}

/** What the choice of the characters switches off. */
export const genreKey = (kind: string, genre: string) => `${kind}/${genre}`
export const genreKeys = (kind: CharacterKind) => genres[kind].map((genre) => genreKey(kind, genre))
export const isOn = ({ kind, genre }: Character, off: string[]) =>
  kind === 'own' || !off.includes(genreKey(kind, genre ?? ''))

/** How many characters to sort; zero: all of them. */
export const tierCounts = [10, 15, 20, 30, 40, 50, 75, 100, 0]
/** Powers of two, so that everybody has an opponent in each round. */
export const duelCounts = [4, 8, 16, 32]

/** Characters go by their French name, which is unique. */
export interface Table {
  mode: TierListMode
  /** The first one is on screen. */
  pile: string[]
  /** Drawn too, to take the place of who is set aside. */
  reserve: string[]
  tiers: string[][]
  places: (string | null)[]
  swaps: number
  /** Tournament: who enters each round, two by two, the champion last. Empty in the other modes. */
  rounds: (string | null)[][]
  /** The percentage of the votes that each of them had in that round; null without a vote. */
  shares: (number | null)[][]
}

const places = 10
const swaps = 2

export function deal(mode: TierListMode, names: string[], count = 0): Table {
  const table: Table = {
    mode,
    pile: [],
    reserve: [],
    tiers: tierNames.map(() => []),
    places: Array<null>(places).fill(null),
    swaps,
    rounds: [],
    shares: [],
  }
  if (mode === 'duel') {
    const size = names.length && 2 ** Math.floor(Math.log2(Math.min(count || duelCounts.at(-1)!, names.length)))
    const rounds: Table['rounds'] = size ? [names.slice(0, size)] : []
    for (let left = size / 2; left >= 1; left /= 2) rounds.push(Array<null>(left).fill(null))
    return { ...table, rounds, shares: rounds.map((round) => round.map(() => null)), reserve: names.slice(size) }
  }
  const size = mode === 'tiers' && count ? count : names.length
  return { ...table, pile: names.slice(0, size), reserve: names.slice(size) }
}

const without = (list: string[], name: string) => list.filter((one) => one !== name)

/** The card on screen, or one that is already ranked, goes to the end of a tier, or before one of its cards. */
export function rank(table: Table, tier: number, name = table.pile[0], before?: string | null): Table {
  if (name === undefined || name === before) return table
  const own = table.tiers[tier]!
  if (before === undefined && own.includes(name)) return table
  const list = without(own, name)
  const at = before == null ? -1 : list.indexOf(before)
  const after = list.toSpliced(at < 0 ? list.length : at, 0, name)
  if (String(after) === String(own)) return table
  return {
    ...table,
    pile: without(table.pile, name),
    tiers: table.tiers.map((others, i) => (i === tier ? after : without(others, name))),
  }
}

/** One place further in its tier, to the left (-1) or to the right (1). */
export function shift(table: Table, name: string, by: -1 | 1): Table {
  const tier = table.tiers.findIndex((list) => list.includes(name))
  const list = table.tiers[tier]
  const from = list?.indexOf(name) ?? -1
  const to = from + by
  if (!list || to < 0 || to >= list.length) return table
  const moved = list.toSpliced(from, 1).toSpliced(to, 0, name)
  return { ...table, tiers: table.tiers.with(tier, moved) }
}

/** Nobody knows the character, or it is out of the rules: somebody else comes, while there is anybody. */
export function setAside(table: Table, name = table.pile[0]): Table {
  if (name === undefined) return table
  const [other, ...reserve] = table.reserve
  if (table.mode === 'duel') {
    const at = table.rounds[0]?.indexOf(name) ?? -1
    if (!canLeave(table, name)) return table
    return { ...table, reserve, rounds: table.rounds.with(0, table.rounds[0]!.with(at, other!)) }
  }
  return {
    ...table,
    reserve,
    pile: [...without(table.pile, name), ...(other === undefined ? [] : [other])],
    tiers: table.tiers.map((list) => without(list, name)),
  }
}

/** Tournament: not once it has won a fight, which would then be that of somebody else. */
export const canLeave = ({ rounds, reserve }: Table, name: string) =>
  reserve.length > 0 && Boolean(rounds[0]?.includes(name)) && !rounds[1]?.includes(name)

/** Tier list: another number of characters to sort. What is ranked stays. */
export function resize(table: Table, count: number): Table {
  const ranked = table.tiers.flat().length
  const waiting = [...table.pile, ...table.reserve]
  const left = count ? Math.max(0, count - ranked) : waiting.length
  return { ...table, pile: waiting.slice(0, left), reserve: waiting.slice(left) }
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

export interface Fight {
  round: number
  /** Which one of the round. */
  pair: number
  names: [string, string]
}

/** Tournament: the first fight without a winner, one round after the other. */
export function fightOf({ rounds }: Table): Fight | null {
  for (const [round, winners] of rounds.slice(1).entries()) {
    const pair = winners.indexOf(null)
    if (pair < 0) continue
    const [a, b] = rounds[round]!.slice(pair * 2, pair * 2 + 2)
    return a && b ? { round, pair, names: [a, b] } : null
  }
  return null
}
export const championOf = ({ rounds }: Table) => rounds.at(-1)?.[0] ?? null

/** One of the two fighters goes to the next round. `votes`: for each one. */
export function win(table: Table, side: 0 | 1, votes?: number[]): Table {
  const fight = fightOf(table)
  if (!fight) return table
  const { round, pair, names } = fight
  const all = votes ? votes[0]! + votes[1]! : 0
  const first = all && Math.round((100 * votes![0]!) / all)
  const own = table.shares[round]!
  return {
    ...table,
    rounds: table.rounds.with(round + 1, table.rounds[round + 1]!.with(pair, names[side])),
    shares: all ? table.shares.with(round, own.with(pair * 2, first).with(pair * 2 + 1, 100 - first)) : table.shares,
  }
}

/** What is voted on: another one is another vote. */
export function subjectOf(table: Table): { names: string[]; free?: number[] } | null {
  if (table.mode === 'duel') {
    const fight = fightOf(table)
    return fight && { names: fight.names }
  }
  const [name] = table.pile
  if (name === undefined) return null
  if (table.mode === 'tiers') return { names: [name] }
  const free = table.places.flatMap((taken, at) => (taken === null ? [at] : []))
  return free.length > 0 ? { names: [name], free } : null
}

/** What the votes have decided: `choice` is a tier, a place or a fighter. */
export const settle = (table: Table, choice: number, votes: number[]): Table =>
  table.mode === 'tiers'
    ? rank(table, choice, table.pile[0])
    : table.mode === 'blind'
      ? place(table, choice)
      : win(table, choice === 0 ? 0 : 1, votes)

/** What a message of a vote can hold: docs/spec.md, "Votes on the phones". */
export const longestName = 80

/** One line per card, `Name | Work`; a name already there is left out. */
export function readOwn(text: string, taken: Iterable<string> = []): Character[] {
  const names = new Set(taken)
  return text.split('\n').flatMap((line) => {
    const [name = '', ...work] = line.split('|').map((part) => part.trim().slice(0, longestName))
    if (!name || names.has(name)) return []
    names.add(name)
    return [{ name, work: work.join(' | ').slice(0, longestName), kind: 'own' as const }]
  })
}

/** What a browser had kept, if it still makes sense: the list of characters may have changed since. */
export function restore(saved: unknown, names: Set<string>): Table | null {
  const isList = (list: unknown): list is unknown[] => Array.isArray(list)
  if (typeof saved !== 'object' || saved === null) return null
  // The reserve and the rounds are missing in what the debate kept, as this page was called.
  const table = { reserve: [], rounds: [], shares: [], ...saved } as unknown as Table
  const { mode, pile, reserve, tiers, places: top, rounds, shares } = table
  if (!tierListModes.includes(mode) || ![pile, reserve, tiers, top, rounds, shares].every(isList)) return null
  if (tiers.length !== tierNames.length || ![...tiers, ...rounds, ...shares].every(isList)) return null
  if (top.length !== places || !Number.isInteger(table.swaps)) return null
  if (mode === 'duel') {
    const size = rounds[0]?.length ?? 0
    const whole = rounds.length > 0 && shares.length === rounds.length &&
      rounds.every((round, i) => round.length === size / 2 ** i && shares[i]!.length === round.length)
    // A tournament without one of its fighters has a hole.
    const all = rounds.every((round, i) => round.every((name) => (name === null ? i > 0 : names.has(name))))
    if (!whole || rounds.at(-1)!.length !== 1 || !all) return null
  }
  const known = (list: string[]) => list.filter((name) => names.has(name))
  return {
    ...{ mode, swaps: table.swaps, rounds, shares },
    pile: known(pile),
    reserve: known(reserve),
    tiers: tiers.map(known),
    places: top.map((name) => (name !== null && names.has(name) ? name : null)),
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
