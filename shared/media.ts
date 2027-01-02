import type { Rules } from './rules.ts'
import { isSound, type Clue, type Interlude, type Kind, type Playable, type Settings } from './types.ts'

/** What a question can have besides its text. */
export const media = ['sound', 'picture', 'video'] as const
export type Medium = (typeof media)[number]

/** The kinds of rounds made of them alone. */
const madeOf: Partial<Record<Kind, readonly Medium[]>> = {
  music: ['sound'],
  film: ['video'],
  year: ['video'],
  witness: ['video'],
  picture: ['picture'],
  videogame: ['picture', 'sound'],
}

/** The rounds that welcome questions of other ones. Those of `picture` are shown clear in `risk`. */
export const hosts: Partial<Record<Kind | Interlude, readonly Kind[]>> = {
  risk: ['music', 'film', 'videogame', 'picture'],
  hints: ['picture'],
  estimate: ['year'],
}

const guests: Partial<Record<Playable['type'], Kind>> = {
  audio: 'music',
  clip: 'film',
  year: 'year',
  picture: 'picture',
  game: 'videogame',
}
/** The kind of a question: one that a round welcomes keeps its own, with its rules. */
export const kindIn = (round: Kind | Interlude, question: Playable | undefined): Kind | Interlude =>
  (hosts[round] && question && guests[question.type]) ?? round

/** Null for a written question. The flags have their own switch. */
export function mediumOf({ type, shows }: { type: Playable['type']; shows?: Clue }): Medium | null {
  if (type === 'game') return isSound(shows) ? 'sound' : 'picture'
  const kind = guests[type]
  return type === 'witness' ? 'video' : ((kind && madeOf[kind]?.[0]) ?? null)
}

type Own = Pick<Settings, 'media'>
export const isOn = ({ media }: Own, medium: Medium | null) => medium === null || (media?.includes(medium) ?? true)

/** Can a question of that kind come, in its own rounds or in others? */
export function canCome(settings: Pick<Settings, 'media' | 'guests' | 'kinds'>, kind: Kind): boolean {
  const { kinds, guests = false } = settings
  if (!(madeOf[kind]?.some((medium) => isOn(settings, medium)) ?? true)) return false
  return kinds.includes(kind) || (guests && kinds.some((host) => hosts[host]?.includes(kind)))
}

/** The kinds of rounds whose rules apply, besides those switched on. */
export function guestKinds({ kinds, guests, media }: Pick<Settings, 'media' | 'guests' | 'kinds'>): Kind[] {
  if (!guests) return []
  const welcomed = kinds.flatMap((host) =>
    (hosts[host] ?? [])
      .filter((kind) => madeOf[kind]!.some((medium) => isOn({ media: media! }, medium)))
      .map((kind): Kind => (host === 'risk' && kind === 'picture' ? 'videogame' : kind)),
  )
  return [...new Set(welcomed)].filter((kind) => !kinds.includes(kind))
}

/** How many questions a round of that size welcomes: they are never two in a row, nor the first one. */
export function guestsIn({ guests: { share } }: Rules, count: number): number {
  if (count < 3 || share === 0) return 0
  return Math.min(Math.floor(count / 2), Math.max(1, Math.round(count * share)))
}
