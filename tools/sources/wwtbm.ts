import { createHash } from 'node:crypto'
import type { Draft, Source } from '../source.ts'

/** Always the same version: the identifiers come from the texts. */
const revision = 'f4d845f144f971ac1507bf184a1e7901495a6d82'
const file = `https://huggingface.co/datasets/WWTBM/wwtbm/resolve/${revision}/French.json`

/** Questions 1 to 5, 6 to 10 and 11 to 15 of the show. */
const levels = { easy: 1, medium: 3, hard: 5 } as const

interface Entry {
  question: string
  answers: string[]
  correct_answer: string
  difficulty: keyof typeof levels
}

export const wwtbm: Source = {
  about: {
    title: 'WWTBM',
    author: 'A.-G. Ganea, A.-A. Popovici, A.-M. Dumitran',
    // Neither the page nor the files of the dataset name one: do not write one that nobody gave.
    licence: 'no licence stated',
    attribution:
      'Questions from the WWTBM dataset (https://huggingface.co/datasets/WWTBM/wwtbm) by ' +
      'A.-G. Ganea, A.-A. Popovici and A.-M. Dumitran, "released as an open-source resource" ' +
      '(https://arxiv.org/abs/2506.05991), without a named licence. Changes: selection, themes, ' +
      'difficulty levels, corrections.',
    version: '1',
  },

  async load(download) {
    return { fr: readEntries(await download(file)) }
  },
}

export function readEntries(json: string): Draft[] {
  return (JSON.parse(json) as Entry[]).map(({ question, answers, correct_answer, difficulty }) => {
    const text = question.replace(/\s+/g, ' ').trim()
    const answer = correct_answer.trim()
    return {
      id: `wwtbm-${createHash('sha256').update(text).digest('hex').slice(0, 12)}`,
      type: 'choice',
      // The dataset gives none: the pack of the repository holds the right ones.
      theme: 'general',
      difficulty: levels[difficulty],
      text: text.replace(/\s*([?!])$/, ' $1'),
      answer,
      // An answer missing from the choices leaves four wrong ones, which the schema refuses.
      wrong: answers.map((choice) => choice.trim()).filter((choice) => choice !== answer),
      ...(/\b(?:lequel|laquelle|lesquel(?:le)?s|parmi)\b|(?:\.\.\.|…|:)$/i.test(text) && {
        typed: false,
      }),
      status: 'unverified',
    } as Draft
  })
}
