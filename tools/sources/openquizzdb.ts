import { shorten, type Draft, type Source } from '../source.ts'

const site = 'https://www.openquizzdb.org'

/** Theme of each category of the site. The categories left out are letter games or adult content. */
const themes: Record<string, string> = {
  ANIMAUX: 'animals',
  ARCHEOLOGIE: 'history',
  ARTS: 'general',
  BD: 'books',
  CELEBRITES: 'people',
  CINEMA: 'screen',
  CULTURE: 'general',
  DEFI: 'general',
  GASTRONOMIE: 'food',
  GEOGRAPHIE: 'geography',
  HISTOIRE: 'history',
  INFORMATIQUE: 'technology',
  INSOLITE: 'general',
  INTERNET: 'technology',
  JEUX: 'video-games',
  LITTERATURE: 'books',
  LOISIRS: 'general',
  MONDE: 'geography',
  MUSIQUE: 'music',
  NATURE: 'nature',
  QUOTIDIEN: 'general',
  SCIENCES: 'science',
  SPORTS: 'sport',
  TELEVISION: 'screen',
  TOURISME: 'geography',
  WEB: 'technology',
}
/** Quizzes whose subject differs from their category. */
const exceptions: Record<string, number[]> = {
  screen: [452, 446, 412],
  general: [555],
  geography: [440, 574, 631, 376, 626],
  science: [465],
  animals: [548],
  nature: [97],
  biology: [534, 557, 573, 668],
  history: [249, 255, 414],
  myths: [291, 455, 489, 501],
  books: [566],
  technology: [139, 153],
  geek: [638, 672, 526, 522, 159, 426, 181, 316],
  food: [569, 575, 423, 543, 577, 151, 346, 539, 504, 427, 505, 141, 477, 572],
}
const skipped = new Set([667, 271, 322])

interface Quiz {
  thème: string
  'mise-à-jour': string
  quizz: {
    id: number
    question: string
    propositions: string[]
    réponse: string
    wikipédia?: string
    anecdote?: string
  }[]
}

export const openQuizzDb: Source = {
  about: {
    title: 'OpenQuizzDB',
    author: 'OpenQuizzDB contributors',
    licence: 'CC-BY-SA-4.0',
    attribution:
      'Questions from OpenQuizzDB (https://www.openquizzdb.org), CC BY-SA 4.0 ' +
      '(https://creativecommons.org/licenses/by-sa/4.0/). Changes: themes, difficulty levels, ' +
      'corrections.',
    version: '1',
  },

  async load(download) {
    const fr: Draft[] = []
    const quizzes = listQuizzes(await download(`${site}/listing`))
    if (quizzes.length === 0) throw new Error(`${site}/listing: no quiz found, the page has changed`)
    for (const { id, theme } of quizzes) {
      const page = await download(`${site}/download.php`, { id: String(id) })
      const file = /https:\/\/download\.openquizzdb\.org\/[^"]+\.json/.exec(page)?.[0]
      if (!file) throw new Error(`${site}: quiz ${id} has no JSON file, the page has changed`)
      fr.push(...readQuiz(id, theme, await download(file)))
    }
    return { fr }
  },
}

/** The page of all the quizzes: one anchor per category, then `goq(<id>)` for each download. */
export function listQuizzes(page: string): { id: number; theme: string }[] {
  const byException = new Map(
    Object.entries(exceptions).flatMap(([theme, ids]) => ids.map((id) => [id, theme] as const)),
  )
  const found = new Map<number, string>()
  let category = ''
  for (const [, anchor, number] of page.matchAll(/(?:id|name)="([A-Z_-]+)"|goq\((\d+)\)/g)) {
    if (anchor) category = anchor
    const id = Number(number)
    const theme = themes[category] && (byException.get(id) ?? themes[category])
    if (number && theme && !skipped.has(id)) found.set(id, theme)
  }
  return [...found].map(([id, theme]) => ({ id, theme }))
}

export function readQuiz(id: number, theme: string, json: string): Draft[] {
  const quiz = JSON.parse(json.replace(/^\uFEFF/, '')) as Quiz
  return quiz.quizz.map((entry) => {
    const answer = entry.réponse.trim()
    const choices = entry.propositions.map((choice) => choice.trim())
    return {
      id: `oqdb-${id}-${entry.id}`,
      type: 'choice',
      theme,
      subtheme: quiz.thème.trim(),
      // The site gives none: the middle, until somebody says better.
      difficulty: 3,
      text: entry.question.trim().replace(/\s*([?!])$/, ' $1'),
      answer,
      // An answer missing from the choices leaves four wrong ones, which the schema refuses.
      wrong: choices.filter((choice) => choice !== answer),
      ...(/\b(?:lequel|laquelle|lesquel(?:le)?s|parmi)\b|\.\.\.$/i.test(entry.question) && {
        typed: false,
      }),
      explanation: shorten(entry.anecdote ?? ''),
      source: entry.wikipédia?.trim() || undefined,
      status: 'unverified',
    } as Draft
  })
}
