import type { Offer, SideView } from '../shared/messages.ts'
import type { Rules } from '../shared/rules.ts'
import { actions, type Action } from '../shared/types.ts'

/**
 * What a side may do between two questions: buy each action once per game, and, when it was the last
 * of the ranking, use each one once more for nothing, until the next ranking.
 */

/** Of a side, at a ranking: whoever is last has them all; the others lose theirs, unless kept. */
export const freeAt = (last: boolean, kept: Action[] = []): Action[] => (last ? [...actions] : kept)

/** Before each action had its own right, the last side had a single free one, whatever it was. */
export const readFree = (saved: Action[] | boolean | undefined): Action[] =>
  typeof saved === 'object' ? saved : freeAt(saved === true)

/**
 * What each side has already paid for, since the start of the game. A cancelled question keeps no
 * action: the right comes back with the stake.
 */
export function paidBefore(history: { actions?: { team: string; do: Action; free: boolean }[] }[]) {
  const paid = new Set<string>()
  for (const { actions: played = [] } of history) {
    for (const { team, do: kind, free } of played) if (!free) paid.add(`${team} ${kind}`)
  }
  return (side: string, kind: Action) => paid.has(`${side} ${kind}`)
}

/** `at`: the place in the ranking, from 0. */
export function priceAt(rules: Rules, at: number, sides: number): number {
  const { price, last, step } = rules.actions
  const rank = 1 - ((1 - last) * at) / (sides - 1)
  // Without the noise of the divisions, which would add a step.
  return Math.ceil(Number(((price * rank) / step).toFixed(6))) * step
}

export function offerOf(
  price: number,
  score: number,
  targets: SideView[],
  gifts: Action[],
  used: (kind: Action) => boolean,
): Offer {
  const state = (kind: Action) => {
    const free = gifts.includes(kind)
    const alone = kind !== 'double' && targets.length === 0
    const why = !free && used(kind) ? 'used' : alone ? 'first' : !free && price > score ? 'dear' : null
    return { free, why } as const
  }
  return {
    price,
    actions: { double: state('double'), steal: state('steal'), block: state('block') },
    targets,
  }
}
