import { Library, type Pack } from '../server/library.ts'
import type { Difficulty, Question, Settings } from '../shared/types.ts'

/** Three themes with enough questions of each kind; "small" has one single true or false. */
export function testLibrary(perKind = 12): Library {
  const questions: Question[] = []
  for (const theme of ['one', 'two', 'three']) {
    for (let i = 0; i < perKind; i++) {
      const base = { theme, difficulty: (i % 3) + 1, text: `${theme} ${i}?` }
      questions.push(
        {
          ...base,
          key: `t/${theme}-c${i}`,
          type: 'choice',
          answer: 'Danube',
          accept: ['Duna'],
          wrong: ['Rhin', 'Elbe', 'Oder'],
          explanation: 'Why',
        },
        { ...base, key: `t/${theme}-b${i}`, type: 'truefalse', answer: true },
        {
          ...base,
          key: `t/${theme}-h${i}`,
          type: 'hints',
          answer: 'Napoléon',
          hints: ['h1', 'h2', 'h3', 'h4'],
        },
      )
    }
  }
  questions.push({
    key: 't/small',
    type: 'truefalse',
    theme: 'small',
    difficulty: 1,
    text: 'small?',
    answer: true,
  })
  const pack: Pack = {
    name: 't',
    title: 'T',
    author: 'A',
    licence: '0BSD',
    questions: { fr: questions },
  }
  const themes = ['one', 'two', 'three', 'small'].map((id) => ({ id, fr: id, en: id }))
  return new Library(themes, [pack])
}

export const settings = (over: Partial<Settings> = {}): Settings => ({
  lang: 'fr',
  difficulty: 'normal' as Difficulty,
  rounds: 2,
  kinds: ['risk'],
  themes: ['one', 'two', 'three'],
  packs: ['t'],
  lastDouble: false,
  teams: false,
  ...over,
})
