import { voted, type Interlude, type Kind } from './types.ts'

/** How a team scores, in a few words: see `pointsOf` and the votes. */
export type TeamRule = 'vote' | 'words' | 'best' | 'lowered'

/** Where no answer is wrong: the best result of the members, as it is. */
const plain: (Kind | Interlude)[] = ['estimate', 'year', 'timeline', 'chain', 'sudoku', 'mini']

export function teamRule(kind: Kind | Interlude): TeamRule {
  if (voted(kind)) return 'vote'
  if (kind === 'letters') return 'words'
  return plain.includes(kind) ? 'best' : 'lowered'
}
