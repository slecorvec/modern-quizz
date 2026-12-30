import type { Answer } from '../shared/types.ts'

/** What is voted for; null for a blank vote. */
function choiceOf(answer: Answer): string | number | boolean | null {
  switch (answer.mode) {
    case 'bool':
      return answer.value
    case 'four':
      return answer.choice
    case 'stop':
      return 'stop'
    default:
      return null
  }
}

/**
 * The votes for what a side answers, the first given first: the choice of most of its members, and when
 * equal, the one that was voted for first. Empty when every vote is blank.
 */
export function decide<Vote extends { answer: Answer; seconds: number }>(votes: Vote[]): Vote[] {
  const choices = new Map<string | number | boolean, Vote[]>()
  for (const vote of votes.toSorted((a, b) => a.seconds - b.seconds)) {
    const choice = choiceOf(vote.answer)
    if (choice === null) continue
    choices.set(choice, [...(choices.get(choice) ?? []), vote])
  }
  // The choices come in the order of their first vote.
  return [...choices.values()].reduce((best, one) => (one.length > best.length ? one : best), [])
}
