import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadLibrary } from '../server/packs.ts'
import { normalise } from '../shared/typed.ts'
import type { Question } from '../shared/types.ts'
import { mergePack } from '../tools/pack.ts'
import { shorten, type Download, type Draft, type Source } from '../tools/source.ts'
import { openQuizzDb } from '../tools/sources/openquizzdb.ts'
import { triviaApi } from '../tools/sources/trivia-api.ts'
import { wikidata } from '../tools/sources/wikidata.ts'

const themes = readFileSync(new URL('../packs/themes.json', import.meta.url), 'utf8')
const empty = () => mkdtempSync(join(tmpdir(), 'import-'))
const write = (path: string, content: unknown) => writeFileSync(path, JSON.stringify(content))

/** Imports into a new folder, then loads it as the server does. */
async function play(source: Source, download: Download) {
  const folder = empty()
  writeFileSync(join(folder, 'themes.json'), themes)
  const report = mergePack(join(folder, 'pack'), source.about, await source.load(download))
  const { library, problems } = loadLibrary([folder])
  expect(problems).toEqual([])
  return { report, pack: library.packs[0]! }
}

/** Saved answers of the sites, shortened, with invented questions. */
const oqdbQuiz = {
  thème: 'Le vélo',
  'mise-à-jour': '2026-01-01',
  quizz: [
    {
      id: 1,
      question: 'Combien de roues a un tricycle?',
      propositions: ['Deux', 'Trois', 'Quatre', 'Cinq'],
      réponse: 'Trois',
      wikipédia: 'https://fr.wikipedia.org/wiki/Tricycle',
      anecdote: 'Il tient debout tout seul.',
    },
    {
      id: 2,
      question: 'Lequel de ces mots désigne un frein?',
      propositions: ['Patin', 'Selle', 'Cadre', 'Guidon'],
      réponse: 'Patin',
    },
    {
      id: 3,
      question: 'Quelle réponse manque aux choix?',
      propositions: ['Un', 'Deux', 'Trois', 'Quatre'],
      réponse: 'Cinq',
    },
  ],
}
const oqdb: Download = async (url, form) => {
  if (url.endsWith('/listing')) {
    return `<a id="SPORTS"></a><td onclick="goq(12)">Le vélo</td>
      <a id="ADULTES"></a><td onclick="goq(13)">Non</td>
      <a id="CULTURE"></a><td onclick="goq(291)">Dieux</td>`
  }
  if (url.endsWith('/download.php')) {
    const id = form!['id']
    return `<a href="https://download.openquizzdb.org/9${id}/openquizzdb_${id}.json">JSON</a>`
  }
  expect(url).toMatch(/^https:\/\/download\.openquizzdb\.org\/9(12|291)\//)
  return `\uFEFF${JSON.stringify(oqdbQuiz)}`
}

const trivia: Download = async (url) => {
  const query = new URL(url).searchParams
  const tag = query.get('tags')
  const category = query.get('categories') ?? 'science'
  return JSON.stringify(
    Array.from({ length: 50 }, (_, i) => ({
      id: `${tag ?? category}-${query.get('difficulties')}-${i}`.replaceAll(':', '-'),
      category,
      difficulty: query.get('difficulties'),
      type: i === 0 ? 'image_choice' : 'text_choice',
      question: { text: `Question ${i} of ${tag ?? category}, ${query.get('difficulties')}?` },
      correctAnswer: 'Danube',
      incorrectAnswers: ['Rhine', 'Elbe', 'Oder'],
      tags: tag ? [tag] : [],
      explanation: 'It crosses ten countries.',
    })),
  )
}

/** Forty items in each table: value, group and year follow the number of the item. */
const facts: Download = async (_, form) => {
  const query = form!['query']!
  const value = (text: string | number) => ({ value: String(text) })
  const uri = (n: number) => value(`http://www.wikidata.org/entity/Q${n}`)
  // A chain: country 1 touches 2, 2 touches 3…
  if (query.includes('?pair')) {
    const pairs = Array.from({ length: 39 }, (_, i) => ({ pair: value(`${i + 1}-${i + 2}`) }))
    return JSON.stringify({ results: { bindings: pairs } })
  }
  const words = query.includes('"greek"') ? ['greek', 'roman', 'norse', 'hindu', 'egyptian'] : []
  const rows = Array.from({ length: 40 }, (_, i) => {
    const n = i + 1
    return {
      item: uri(n),
      item_fr: value(`${letters(n)} français`),
      item_en: value(`${letters(n)} english`),
      links: value(200 - n),
      ...(query.includes('?value_fr') && {
        value: uri(100 + n),
        value_fr: value(`${letters(n + 300)} fr`),
        value_en: value(`${letters(n + 300)} en`),
      }),
      // Events may be older than our era, films may not.
      ...(query.includes('?year') && {
        year: value(n === 1 && !query.includes('?value_fr') ? -489 : 1900 + n * 2),
      }),
      ...(query.includes('?word') && { word: value(words[i % 5] ?? letters(n + 500)), words: value(1) }),
    }
  })
  // The second item has two values: it has no single right answer.
  const twice = { ...rows[1]!, value: uri(999) }
  return JSON.stringify({ results: { bindings: [...rows, twice] } })
}
/** Names that differ enough for the tolerance of typed answers. */
function letters(n: number) {
  const part = (m: number) => String.fromCharCode(97 + (m % 26)).repeat(3)
  return part(n) + part(Math.floor(n / 26) + 7) + part(n * 11 + 3)
}

const all = (questions: Record<string, Question[]>) => Object.values(questions).flat()

describe('the import', () => {
  it('[PACK-06] reads OpenQuizzDB', async () => {
    const { report, pack } = await play(openQuizzDb, oqdb)
    expect(pack.licence).toBe('CC-BY-SA-4.0')
    expect(pack.attribution).toContain('https://www.openquizzdb.org')
    // Quiz 13 is for adults. Quiz 291 holds the same questions here. Question 3 has no right choice.
    expect(all(pack.questions).map(({ key, theme }) => `${key} ${theme}`)).toEqual([
      'pack/oqdb-12-1 sport',
      'pack/oqdb-12-2 sport',
    ])
    expect(report['fr']!.left).toEqual({ 'not fit: wrong': 2, 'same question': 2 })
    expect(pack.questions['fr']![0]).toMatchObject({
      text: 'Combien de roues a un tricycle ?',
      answer: 'Trois',
      wrong: ['Deux', 'Quatre', 'Cinq'],
      explanation: 'Il tient debout tout seul.',
    })
    expect(pack.questions['fr']![1]).toMatchObject({ typed: false })
  })

  it('[PACK-06] sends each OpenQuizzDB quiz to its theme', async () => {
    const drafts = (await openQuizzDb.load(oqdb)).fr!
    expect(new Set(drafts.map(({ id, theme }) => `${id.split('-')[1]} ${theme}`))).toEqual(
      new Set(['12 sport', '291 myths']),
    )
  })

  it('[PACK-06] reads a selection of The Trivia API', async () => {
    const { pack } = await play(triviaApi, trivia)
    expect(pack.licence).toBe('CC-BY-NC-4.0')
    expect(pack.attribution).toMatch(/the-trivia-api\.com.*no commercial use/)
    const questions = pack.questions['en']!
    const count = Map.groupBy(questions, ({ theme, difficulty }) => `${theme} ${difficulty}`)
    for (const [slot, { length }] of count) expect(length, slot).toBe(25)
    expect(new Set(questions.map(({ theme }) => theme))).toContain('video-games')
    expect(new Set(questions.map(({ difficulty }) => difficulty))).toEqual(new Set([2, 3, 4]))
    expect(questions.some(({ key }) => key.endsWith('-0'))).toBe(false)
  })

  it('[PACK-06] writes questions from the facts of Wikidata, in both languages', async () => {
    const { pack } = await play(wikidata, facts)
    expect(pack.licence).toBe('CC0-1.0')
    const { fr, en } = pack.questions as Record<'fr' | 'en', Question[]>
    expect(fr.map(({ key }) => key)).toEqual(en.map(({ key }) => key))
    expect(fr.length).toBeGreaterThan(200)
    for (const question of [...fr, ...en]) {
      expect(question.text).not.toMatch(/undefined|NaN|-489/)
      if (question.type !== 'choice') continue
      expect(question.wrong).not.toContain(question.answer)
      expect(normalise(question.text)).not.toContain(normalise(question.answer))
    }
    // The second item, with its two values, is in no question about a value.
    expect(fr.filter(({ key }) => /-(author|director|capital|studio)-Q2$/.test(key))).toEqual([])
    for (const type of ['films', 'border', 'written', 'myth']) {
      const statements = fr.filter(({ key }) => key.includes(`wd-${type}-`))
      expect(new Set(statements.map(({ answer }) => answer)), type).toEqual(new Set([true, false]))
    }
    // Item n dates from 1900 + 2n, and touches its two neighbours.
    for (const { key, answer } of fr) {
      const [, type, a, b] = /wd-(films|games|border)-Q(\d+)-Q(\d+)/.exec(key) ?? []
      if (type === 'border') expect(answer, key).toBe(Math.abs(Number(a) - Number(b)) === 1)
      else if (type) expect(answer, key).toBe(Number(a) < Number(b))
    }
  })
})

const draft = (id: string, over: Partial<Draft> = {}): Draft => ({
  id,
  type: 'choice',
  theme: 'geography',
  difficulty: 3,
  text: `Quel fleuve porte le numéro ${id} ?`,
  answer: 'Danube',
  wrong: ['Rhin', 'Elbe', 'Oder'],
  status: 'unverified',
  ...over,
})
const about = { title: 'T', author: 'A', licence: '0BSD' }
const read = (folder: string) =>
  (JSON.parse(readFileSync(join(folder, 'questions.fr.json'), 'utf8')) as { questions: Draft[] })
    .questions

describe('a second import', () => {
  const fr = [draft('1'), draft('2'), draft('3')]

  it('[PACK-07] keeps the corrections, and does not bring back what was removed', () => {
    const folder = empty()
    mergePack(folder, about, { fr })
    const corrected = { ...draft('1'), text: 'Quel fleuve traverse Budapest ?', status: 'checked' }
    write(join(folder, 'questions.fr.json'), { questions: [corrected, draft('2')] })
    write(join(folder, 'pack.json'), { ...about, title: 'Mine', skip: [fr[2]!.text, '5'] })
    const { fr: report } = mergePack(folder, about, { fr: [...fr, draft('4'), draft('5')] })
    expect(read(folder)).toEqual([corrected, draft('2'), draft('4')])
    expect(report).toEqual({
      kept: 2,
      added: 1,
      left: { 'already there': 2, 'removed from the pack': 2 },
    })
    const pack = JSON.parse(readFileSync(join(folder, 'pack.json'), 'utf8'))
    expect(pack).toMatchObject({ title: 'Mine', skip: [fr[2]!.text, '5'] })
  })

  it('[PACK-07] into another folder starts from the pack of the repository', () => {
    const [model, folder] = [empty(), empty()]
    mkdirSync(model, { recursive: true })
    write(join(model, 'questions.fr.json'), { questions: [draft('1', { answer: 'Corrigé' })] })
    write(join(model, 'pack.json'), { ...about, skip: [fr[1]!.text] })
    mergePack(folder, about, { fr }, model)
    expect(read(folder)).toEqual([draft('1', { answer: 'Corrigé' }), draft('3')])
    expect(read(model)).toHaveLength(1)
  })
})

it('[PACK-08] leaves out the questions that do not fit, with the reason', () => {
  const folder = empty()
  const { fr } = mergePack(folder, about, {
    fr: [
      draft('1'),
      draft('2', { text: 'é'.repeat(141) }),
      draft('3', { wrong: ['Rhin', 'Elbe'] }),
      draft('4', { wrong: ['Rhin', 'rhin', 'Elbe'] }),
      draft('5', { wrong: ['Danubes', 'Rhin', 'Elbe'], accept: ['x'] } as Partial<Draft>),
      draft('6', { text: '  quel fleuve porte le numero 1' }),
    ],
  })
  expect(read(folder).map(({ id }) => id)).toEqual(['1', '5'])
  expect(fr!.left).toEqual({
    'not fit: text': 1,
    'not fit: wrong': 1,
    'same choice twice': 1,
    'same question': 1,
  })
})

it('cuts a long explanation at the end of a sentence', () => {
  expect(shorten('  Court.\n Oui. ')).toBe('Court. Oui.')
  expect(shorten('')).toBeUndefined()
  expect(shorten(`${'a'.repeat(100)}. ${'b'.repeat(150)}.`)).toBe(`${'a'.repeat(100)}.`)
  expect(shorten('a'.repeat(201))).toBeUndefined()
})
