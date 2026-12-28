import { shorten, type Draft, type Source } from '../source.ts'

const api = 'https://the-trivia-api.com/v2/questions'

/** A selection, not a copy of the database: at most this many questions by theme and level. */
const quota = 25
const levels = { easy: 2, medium: 3, hard: 4 } as const
const themes: Record<string, string> = {
  music: 'music',
  sport_and_leisure: 'sport',
  film_and_tv: 'screen',
  arts_and_literature: 'books',
  history: 'history',
  society_and_culture: 'general',
  science: 'science',
  geography: 'geography',
  food_and_drink: 'food',
  general_knowledge: 'general',
}
/** Subjects that have a theme here, but no category there. */
const tags: Record<string, string> = {
  'topic:video-games': 'video-games',
  'topic:mythology': 'myths',
  'science:technology': 'technology',
  'science:the-internet': 'technology',
}

interface Entry {
  id: string
  category: string
  difficulty: keyof typeof levels
  type: string
  question: { text: string }
  correctAnswer: string
  incorrectAnswers: string[]
  tags: string[]
  explanation?: string
  sources?: { urls?: string[] }
}

export const triviaApi: Source = {
  about: {
    title: 'The Trivia API',
    author: 'The Trivia API',
    licence: 'CC-BY-NC-4.0',
    attribution:
      'Questions from The Trivia API (https://the-trivia-api.com), CC BY-NC 4.0 ' +
      '(https://creativecommons.org/licenses/by-nc/4.0/): no commercial use. Changes: selection, ' +
      'themes, difficulty levels, corrections.',
    version: '1',
  },

  async load(download) {
    const en: Draft[] = []
    const taken: Record<string, number> = {}
    const filters = [
      ...Object.keys(tags).map((name) => `tags=${name}`),
      ...Object.keys(themes).map((name) => `categories=${name}`),
    ]
    for (const filter of filters) {
      for (const level of Object.keys(levels)) {
        const drafts = readEntries(await download(`${api}?limit=50&${filter}&difficulties=${level}`))
        for (const draft of drafts) {
          const slot = `${draft.theme} ${level}`
          if ((taken[slot] ?? 0) === quota || en.some(({ id }) => id === draft.id)) continue
          taken[slot] = (taken[slot] ?? 0) + 1
          en.push(draft)
        }
      }
    }
    return { en }
  },
}

export function readEntries(json: string): Draft[] {
  return (JSON.parse(json) as Entry[])
    .filter(({ type, category }) => type === 'text_choice' && themes[category])
    .map((entry) => {
      const tag = entry.tags.find((name) => tags[name])
      return {
        id: `tta-${entry.id}`,
        type: 'choice',
        theme: tag ? tags[tag]! : themes[entry.category]!,
        difficulty: levels[entry.difficulty],
        text: entry.question.text.trim(),
        answer: entry.correctAnswer.trim(),
        wrong: entry.incorrectAnswers.map((choice) => choice.trim()),
        ...(/\b(?:which of|of these|of the following)\b/i.test(entry.question.text) && {
          typed: false,
        }),
        explanation: shorten(entry.explanation ?? ''),
        source: entry.sources?.urls?.[0],
        status: 'unverified',
      } as Draft
    })
}
