import type { Offer, SideView } from '../shared/messages.ts'
import { actions, type Action } from '../shared/types.ts'

/**
 * What a side may do between two questions: use each action once per game, and, when it was the last of
 * the ranking, each one once more until the next ranking. Those are `free` in the saved games, which date
 * from when the others had a price.
 */

/** Of a side, at a ranking: whoever is last has them all; the others lose theirs, unless kept. */
export const freeAt = (last: boolean, kept: Action[] = []): Action[] => (last ? [...actions] : kept)

/** Before each action had its own right, the last side had a single free one, whatever it was. */
export const readFree = (saved: Action[] | boolean | undefined): Action[] =>
  typeof saved === 'object' ? saved : freeAt(saved === true)

/**
 * Which ones of the game each side has already used. A cancelled question keeps no action: the right comes
 * back. Neither those of the last side nor what a duel doubles use up anything.
 */
export function usedBefore(history: { actions?: { team: string; do: Action; free: boolean; duel?: true }[] }[]) {
  const all = new Set<string>()
  for (const { actions: played = [] } of history) {
    for (const { team, do: kind, free, duel } of played) if (!free && !duel) all.add(`${team} ${kind}`)
  }
  return (side: string, kind: Action) => all.has(`${side} ${kind}`)
}

/** `doubled`: the next gain of the side already is, by a duel. */
export function offerOf(
  targets: SideView[],
  again: Action[],
  used: (kind: Action) => boolean,
  doubled: boolean,
): Offer {
  const state = (kind: Action) => {
    const left = (again.includes(kind) ? 1 : 0) + (used(kind) ? 0 : 1)
    const alone = kind !== 'double' && targets.length === 0
    const why = kind === 'double' && doubled ? 'duel' : left === 0 ? 'used' : alone ? 'first' : null
    return { left, why } as const
  }
  return { actions: { double: state('double'), steal: state('steal'), block: state('block') }, targets }
}
