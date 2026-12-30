import type { Rules } from '../shared/rules.ts'
import type { GameState } from './game.ts'

/** A bonus token placed on a round, by a side. */
export interface Token {
  side: string
  round: number
  by: string
  /** Of who placed it, who may leave. */
  nick: string
  /** Given back: the round was cancelled, or ended early for want of questions. */
  back?: true
}

type Placed = GameState['tokens']

export const tokensLeft = (rules: Rules, tokens: Placed, side: string) =>
  rules.tokens.count - (tokens ?? []).filter((token) => token.side === side && !token.back).length

/** The one of a side on a round, given back or not. */
export const tokenOn = (tokens: Placed, side: string, round: number) =>
  tokens?.find((token) => token.side === side && token.round === round)
