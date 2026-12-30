import type { PairQuestion } from './types.ts'

/** This one, that one or both: the three choices, always in that order. */
export const pairChoices = ({ options }: Pick<PairQuestion, 'options'>): string[] => [
  ...options,
  options.join(' + '),
]
const places = { a: 0, b: 1, both: 2 } as const
/** The right one, as the choices name it. */
export const pairAnswer = (question: Pick<PairQuestion, 'options' | 'answer'>): string =>
  pairChoices(question)[places[question.answer]]!
