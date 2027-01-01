import { Library, type Pack } from '../server/library.ts'
import type { Difficulty, Question, Settings } from '../shared/types.ts'

/** What the chains of the test library expect. */
export const links = ['Danube', 'Paris', 'Seven', 'Monday', 'Blue', 'Dog', 'Winter']
/** Eleven characters, as at YouTube, that no test finds by chance. */
export const videoOf = (name: string) => name.padEnd(11, '_')

/** Themes with enough questions of each kind; "small" has one single true or false. */
export function testLibrary(perKind = 12, names = ['one', 'two', 'three']): Library {
  const questions: Question[] = []
  for (const theme of names) {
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
        {
          ...base,
          key: `t/${theme}-e${i}`,
          type: 'estimate',
          answer: 200,
          unit: 'm',
          clue: 'More than a cat',
        },
        {
          ...base,
          key: `t/${theme}-o${i}`,
          type: 'order',
          direction: 'From the smallest to the largest',
          items: ['Ant', 'Bee', 'Cat', 'Dog', 'Elk'].map((label, n) => ({
            label,
            value: `${n + 1} kilos`,
          })),
        },
        {
          ...base,
          key: `t/${theme}-m${i}`,
          type: 'audio',
          artist: `Band ${'abcdefghijklmnopqrstuvwxyz'[i % 26]!.repeat(4)}`,
          answer: `Song ${i} ${theme}`,
          deezer: 1000 + i,
        },
        {
          ...base,
          key: `t/${theme}-l${i}`,
          type: 'list',
          fits: ['Ant', 'Bee', 'Cat', 'Dog', 'Elk'],
          intruder: 'Rock',
        },
        // Groups of twelve.
        {
          ...base,
          key: `t/${theme}-g${i}`,
          type: 'pair',
          subtheme: `group ${Math.floor(i / 12)}`,
          options: [`Salt ${theme}`, `Pepper ${Math.floor(i / 12)}`],
          answer: (['a', 'b', 'both'] as const)[i % 3]!,
        },
        {
          ...base,
          key: `t/${theme}-n${i}`,
          type: 'chain',
          steps: links.map((answer, n) => ({
            text: `Step ${n + 1}?`,
            answer,
            ...(n === 0 && { accept: ['Duna'] }),
          })),
        },
        {
          ...base,
          key: `t/${theme}-p${i}`,
          type: 'picture',
          answer: 'Tour Eiffel',
          accept: ['Eiffel'],
          url: `https://upload.wikimedia.org/${theme}/${i}.jpg`,
          credit: 'Ada, CC BY 4.0',
        },
        {
          ...base,
          key: `t/${theme}-f${i}`,
          type: 'clip',
          answer: `Film ${i} ${theme}`,
          youtube: videoOf(`f${i}${theme}`),
        },
        {
          ...base,
          key: `t/${theme}-y${i}`,
          type: 'year',
          answer: 1984,
          youtube: videoOf(`y${i}${theme}`),
        },
        {
          ...base,
          key: `t/${theme}-w${i}`,
          type: 'witness',
          answer: 'Red',
          wrong: ['Blue', 'Green', 'White'],
          youtube: videoOf(`w${i}${theme}`),
          start: 12.5,
          cut: 27.5,
          end: 37.5,
        },
        // A picture, a logo and a music in turn.
        {
          ...base,
          key: `t/${theme}-v${i}`,
          type: 'game',
          answer: `Game ${i} ${theme}`,
          ...(i % 3 === 2
            ? { shows: 'music', deezer: 2000 + i }
            : {
                shows: i % 3 ? 'logo' : 'screenshot',
                url: `https://shared.akamai.steamstatic.com/${theme}/${i}.jpg`,
              }),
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
  const themes = [...names, 'small'].map((id) => ({ id, fr: id, en: id }))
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
  actions: false,
  ...over,
})

/** The same library with other questions. */
export function withQuestions(library: Library, change: (all: Question[]) => Question[]): Library {
  const [pack] = library.packs
  return new Library(library.themes, [
    { ...pack!, questions: { fr: change(pack!.questions['fr']!) } },
  ])
}
