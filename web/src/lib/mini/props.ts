import type { Drawn, MiniItem } from '../../../../shared/minigames.ts'

/** What every mini-game component gets: one item, to play when `onpick` is there, else to look at. */
export interface Props<G extends Drawn = Drawn> {
  item: Extract<MiniItem, { game: G }>
  /** What the player has answered to it. */
  given: number[]
  /** What was to answer: only once revealed. */
  right?: number[]
  onpick?: (value: number) => void
  /** The first one to play: the eyes may still be on the main screen. */
  first?: boolean
}

/** How a choice or a cell looks; `mark` says the same without its colour. */
export function stateOf(value: number, given: number[], right?: number[]) {
  const good = right?.includes(value) ?? false
  const chosen = given.includes(value)
  const bad = right !== undefined && chosen && !good
  return { classes: { good, bad, chosen: chosen && !right }, mark: good ? '✓' : bad ? '✗' : '' }
}
