import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadLibrary } from '../server/packs.ts'
import { normalise } from '../shared/typed.ts'
import type { ClipQuestion, ListQuestion, PictureQuestion, Question } from '../shared/types.ts'
import { extractedOn, mergePack } from '../tools/pack.ts'
import { downloader, shorten, type Download, type Draft, type Source } from '../tools/source.ts'
import { openQuizzDb } from '../tools/sources/openquizzdb.ts'
import { pictures } from '../tools/sources/pictures.ts'
import { triviaApi } from '../tools/sources/trivia-api.ts'
import { wikidata } from '../tools/sources/wikidata.ts'
import { wikidataLists } from '../tools/sources/wikidata-lists.ts'
import { wwtbm } from '../tools/sources/wwtbm.ts'
import { youtubeFilms, youtubeYears } from '../tools/sources/youtube.ts'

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

/** Forty items in each table: value, group, year and number follow the number of the item. */
const facts: Download = async (_, form) => {
  const query = form!['query']!
  // Geography has its own answers, in geography.test.ts.
  if (query.includes('VALUES ?item')) return JSON.stringify({ results: { bindings: [] } })
  const value = (text: string | number) => ({ value: String(text) })
  const uri = (n: number) => value(`http://www.wikidata.org/entity/Q${n}`)
  // The year of a book is never shown.
  if (query.includes('?year') && !query.includes('?form')) expect(query).toContain('?precision >= 9')
  const words = query.includes('"greek"') ? ['greek', 'roman', 'norse', 'hindu', 'egyptian'] : []
  const valued = query.includes('?value_fr')
  const rows = Array.from({ length: 40 }, (_, i) => {
    const n = i + 1
    return {
      item: uri(n),
      // The third item bears the name of its value: its question would hold the answer.
      item_fr: value(n === 3 && valued ? `${letters(303)} fr` : `${letters(n)} français`),
      item_en: value(n === 3 && valued ? `${letters(303)} en` : `${letters(n)} english`),
      links: value(200 - n),
      ...(valued && {
        value: uri(100 + n),
        value_fr: value(`${letters(n + 300)} fr`),
        value_en: value(`${letters(n + 300)} en`),
      }),
      // Events may be older than our era, films may not.
      ...(query.includes('?year') && {
        year: value(n === 1 && !valued ? -489 : 1900 + n * 2),
      }),
      ...(query.includes('?place') && { at: value(`Point(${n * 2} ${n})`) }),
      ...(query.includes('?number') && { least: value(60_000 * n), most: value(60_000 * n) }),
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

/** Forty items for each request, which share the values in turn: item n has the value n mod their number. */
const valuesOf = (query: string) =>
  /VALUES \?value \{([^}]*)\}/.exec(query)?.[1]!.match(/Q\d+/g) ?? ['Q15', 'Q48', 'Q46']
const tiedToAll = (n: number) => n % 7 === 0
const groups: Download = async (_, form) => {
  const query = form!['query']!
  const uri = (id: string) => ({ value: `http://www.wikidata.org/entity/${id}` })
  const answer = (bindings: object[]) => JSON.stringify({ results: { bindings } })
  if (query.startsWith('SELECT DISTINCT')) {
    const pairs = [...query.matchAll(/\(wd:Q(\d+) wd:(Q\d+)\)/g)]
    return answer(
      pairs
        .filter(([, n]) => tiedToAll(Number(n)))
        .map(([, n, value]) => ({ item: uri(`Q${n}`), value: uri(value!) })),
    )
  }
  const values = valuesOf(query)
  const row = (n: number, value: string) => ({
    item: uri(`Q${n}`),
    item_fr: { value: n === 5 ? 'Cinq (film)' : `${letters(n)} fr` },
    item_en: { value: `${letters(n)} en` },
    links: { value: String(200 - n) },
    value: uri(value),
    value_fr: { value: `Valeur ${value}` },
    value_en: { value: `Value ${value}` },
  })
  const rows = Array.from({ length: 40 }, (_, i) => row(i + 1, values[(i + 1) % values.length]!))
  // The second item has every value: it is nobody's intruder.
  return answer([...rows, ...values.map((value) => row(2, value))])
}

/** An answer of Wikidata, and of the oEmbed address of YouTube, for invented works. */
const bindings = (rows: Record<string, string | number>[]) =>
  JSON.stringify({
    results: {
      bindings: rows.map((row) =>
        Object.fromEntries(Object.entries(row).map(([key, value]) => [key, { value: String(value) }])),
      ),
    },
  })
const video = (name: string) => name.padEnd(11, '_')
const statement = (n: number, name: string, over: Record<string, string | number> = {}) => ({
  item: `http://www.wikidata.org/entity/Q${n}`,
  links: 100 - n,
  video: video(name),
  rank: 'http://wikiba.se/ontology#NormalRank',
  ...over,
})
/** `videos`: title and channel of those YouTube still plays in another page, or the status it says. */
function sites(
  query: (text: string) => Record<string, string | number>[],
  videos: Record<string, [string, string] | number>,
): Download {
  return async (url, form) => {
    if (form) return bindings(query(form['query']!))
    const asked = new URL(new URL(url).searchParams.get('url')!).searchParams.get('v')!
    const found = videos[asked.replace(/_+$/, '')]
    if (found === undefined || typeof found === 'number') throw new Error(`${url}: ${found ?? 404} Refused`)
    return JSON.stringify({ title: found[0], author_name: found[1] })
  }
}

const films = sites(
  (query) => {
    if (query.includes('CONTAINS(?said')) return []
    if (query.includes('VALUES ?said')) {
      return [{ item: 'http://www.wikidata.org/entity/Q99', links: 90, fr: 'Le Phare', en: 'The Lighthouse' }]
    }
    const film = (n: number, name: string, fr: string, en: string) => statement(n, name, { fr, en })
    return [
      film(1, 'deleted', 'Le Puits', 'The Well'),
      film(2, 'closed', 'La Grange', 'The Barn'),
      film(3, 'sold', 'Le Moulin', 'The Mill'),
      film(4, 'first', 'Le Phare : La Tempête', 'The Lighthouse: The Storm'),
      film(4, 'second', 'Le Phare : La Tempête', 'The Lighthouse: The Storm'),
      film(5, 'long', 'Un titre '.repeat(8), 'A title'),
    ]
  },
  {
    closed: 401,
    sold: ['The Mill', 'YouTube Movies'],
    first: ['The Lighthouse - Official Trailer', 'A studio'],
    second: ['The Lighthouse - Trailer 2', 'A studio'],
    long: ['A title', 'A studio'],
  },
)

const songs = sites(
  (query) => {
    // Song 6 was on an album the year before.
    if (query.includes('VALUES ?item')) {
      return [{ item: 'http://www.wikidata.org/entity/Q6', kind: 'out', date: '1992-01-01T00:00:00Z' }]
    }
    const song = (n: number, name: string, date: number, over = {}) =>
      statement(n, name, {
        en: `Song ${name}`,
        fr: `Song ${name}`,
        performer: 'http://www.wikidata.org/entity/Q500',
        artist_en: 'The Owls',
        artist_fr: 'The Owls',
        date: `${date}-01-01T00:00:00Z`,
        precision: 9,
        french: 'false',
        ...over,
      })
    // The request for the songs in French: one, so that the French pack has others too.
    if (query.includes('wd:Q150; wikibase:sitelinks')) return [song(7, 'chanson', 1980, { french: 'true' })]
    return [
      song(1, 'kept', 1984),
      song(2, 'dated', 1985),
      song(3, 'twice', 1970),
      song(3, 'twice', 1992),
      song(4, 'concert', 1990),
      song(5, 'other', 1991),
      song(6, 'album', 1993),
    ]
  },
  {
    kept: ['The Owls - Song kept (Official Video)', 'TheOwlsVEVO'],
    dated: ['The Owls - Song dated (Remastered 2011)', 'TheOwlsVEVO'],
    twice: ['The Owls - Song twice', 'TheOwlsVEVO'],
    concert: ['The Owls - Song concert (Live)', 'TheOwlsVEVO'],
    other: ['Song other', 'Somebody else'],
    album: ['The Owls - Song album', 'TheOwlsVEVO'],
    chanson: ['The Owls - Song chanson', 'TheOwlsVEVO'],
  },
)

/** Films whose titles have subtitles, numbers and working titles. */
const entity = (n: number) => `http://www.wikidata.org/entity/Q${n}`
const sequel = (n: number, name: string, en: string, fr: string, over: Record<string, string> = {}) =>
  statement(n, name, { en, fr, ...over })
const sequels = sites(
  (query) => {
    const other = (n: number, en: string, fr: string) => ({ item: entity(n), links: 30, en, fr })
    if (query.includes('CONTAINS(?said')) {
      return [other(90, 'Star Owls: Episode I – The Egg', 'Star Owls, épisode I : L’Œuf')]
    }
    if (query.includes('VALUES ?said')) return []
    return [
      sequel(1, 'saga', 'Star Owls: Episode IX – The Last Nest', 'Les Hiboux des étoiles IX', {
        entitle: 'Star Owls: The Last Nest',
      }),
      sequel(2, 'mission', 'Mission: Impossible – Fallen Owl', 'Mission impossible : La Chute'),
      sequel(3, 'first', 'Night Watch – Dead Branch Part One', 'La Ronde – Branche morte Première partie'),
      sequel(4, 'volume', 'Tree Guardians Vol. 2', 'Les Gardiens de l’arbre Vol. 2'),
      sequel(5, 'third', 'Sand: Part Three', 'Sable : Troisième partie'),
      sequel(6, 'second', 'Spell: For Good', 'Sortilège : Partie 2'),
      sequel(7, 'working', 'Feathers: Fire and Down', 'Plumes 3', {
        frtitle: 'Plumes : De feu et de duvet (film, 2025)',
      }),
    ]
  },
  Object.fromEntries(
    ['saga', 'mission', 'first', 'volume', 'third', 'second', 'working'].map((name) => [
      name,
      [`${name} - Official Trailer`, 'A studio'] as [string, string],
    ]),
  ),
)
/** Every accepted name of each film of a language, by video. */
async function accepted(lang: 'fr' | 'en') {
  const { pack } = await play(youtubeFilms, sequels)
  return Object.fromEntries(
    pack.questions[lang]!.map((question) => {
      const { youtube, answer, accept = [] } = question as ClipQuestion
      return [youtube!.replace(/_+$/, ''), { answer, accept }]
    }),
  )
}

const answerOf = (question: Question) => ('answer' in question ? question.answer : null)
const all = (questions: Record<string, Question[]>) => Object.values(questions).flat()

describe('the import', () => {
  it('[CLIP-12] keeps the trailers that can be played, one per film', async () => {
    const { pack } = await play(youtubeFilms, films)
    expect(pack.licence).toBe('CC0-1.0')
    expect(pack.attribution).toMatch(/YouTube.*owners.*against the terms.*switch this pack off/)
    expect(pack.questions['fr']).toMatchObject([
      {
        key: `pack/yt-${video('first')}`,
        type: 'clip',
        theme: 'screen',
        youtube: video('first'),
        answer: 'Le Phare : La Tempête',
        // "Le Phare" is another film.
        accept: ['The Lighthouse: The Storm', 'La Tempête', 'The Storm'],
      },
    ])
    expect(pack.questions['en']).toMatchObject([{ answer: 'The Lighthouse: The Storm' }])
  })

  it('[CLIP-12] accepts the subtitle after a dash, and never the name of the series', async () => {
    const en = await accepted('en')
    expect(en['saga']!.accept).toContain('The Last Nest')
    expect(en['saga']!.accept).not.toContain('Star Owls')
    expect(en['mission']!.accept).toContain('Fallen Owl')
    expect(en['mission']!.accept).not.toContain('Mission: Impossible')
    expect(en['mission']!.accept).not.toContain('Mission impossible')
    expect(en['first']!.accept).toEqual(expect.arrayContaining(['Dead Branch Part One', 'Dead Branch']))
    expect(en['first']!.accept).toContain('Branche morte')
    expect(en['first']!.accept).not.toContain('Night Watch')
  })

  it('[CLIP-12] accepts a volume by its number alone', async () => {
    expect((await accepted('en'))['volume']!.accept).toContain('Tree Guardians 2')
    expect((await accepted('fr'))['volume']!.accept).toContain('Les Gardiens de l’arbre 2')
  })

  it('[CLIP-12] never accepts the place of a film in its series', async () => {
    const en = await accepted('en')
    expect(en['third']!.accept).toContain('Sable : Troisième partie')
    expect(en['third']!.accept).not.toContain('Part Three')
    expect(en['third']!.accept).not.toContain('Troisième partie')
    expect(en['second']!.accept).not.toContain('Partie 2')
  })

  it('[CLIP-12] takes the French title from the article, the label being a working one', async () => {
    const fr = (await accepted('fr'))['working']!
    expect(fr.answer).toBe('Plumes : De feu et de duvet')
    expect(fr.accept).toContain('Plumes 3')
    expect(fr.accept).not.toContain('Plumes')
  })

  it('[YEAR-03] leaves out a song whose other dates contradict its year, and spells its singer', async () => {
    const names = ['kept', 'follower', 'video', 'leader']
    const source = sites(
      (query) => {
        if (query.includes('VALUES ?item')) {
          const date = (n: number, kind: string, year: number) => ({
            item: entity(n),
            kind,
            date: `${year}-01-01T00:00:00Z`,
          })
          return [
            date(1, 'previous', 1991),
            date(1, 'out', 1990),
            // A single of 1990 that follows one of 1992, a video online in 1989, and the reverse.
            date(2, 'previous', 1992),
            date(3, 'out', 1989),
            date(4, 'next', 1988),
          ]
        }
        if (query.includes('wd:Q150; wikibase:sitelinks')) return []
        return names.map((name, i) =>
          statement(i + 1, name, {
                en: `Song ${name}`,
                fr: `Song ${name}`,
                performer: entity(500),
                artist_en: 'Billie Eillish',
                artist_fr: 'Billie Eilish',
                date: '1990-01-01T00:00:00Z',
                precision: 9,
                french: 'false',
              }),
        )
      },
      Object.fromEntries(
        names.map((name) => [name, [`Billie Eilish - Song ${name}`, 'A channel'] as [string, string]]),
      ),
    )
    const { pack } = await play(youtubeYears, source)
    expect(pack.questions['en']).toMatchObject([{ youtube: video('kept'), explanation: 'Billie Eilish — Song kept' }])
    expect(pack.questions['en']).toHaveLength(1)
  })

  it('[YEAR-03] leaves out a video showing a year and a song with several years of release', async () => {
    const { pack } = await play(youtubeYears, songs)
    expect(pack.attribution).toContain('YouTube')
    const kept = {
      type: 'year',
      theme: 'music',
      youtube: video('kept'),
      answer: 1984,
      explanation: 'The Owls — Song kept',
    }
    expect(pack.questions['en']).toMatchObject([kept])
    expect(pack.questions['fr']).toMatchObject([{ youtube: video('chanson'), answer: 1980 }, kept])
  })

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
    const about = { history: 'history', film_and_tv: 'screen', food_and_drink: 'food' }
    for (const [category, theme] of Object.entries(about)) {
      const found = questions.filter(({ key }) => key.includes(`tta-${category}-`))
      expect(new Set(found.map((question) => question.theme)), category).toEqual(new Set([theme]))
    }
    for (const question of questions) {
      expect(question).toMatchObject({ answer: 'Danube', wrong: ['Rhine', 'Elbe', 'Oder'] })
    }
  })

  it('[PACK-06] reads the French questions of the WWTBM dataset', async () => {
    const entry = (question: string, difficulty: string, answers = ['Deux', 'Trois ', 'Quatre', 'Cinq']) => ({
      question,
      answers,
      correct_answer: 'Trois',
      difficulty,
    })
    const { report, pack } = await play(wwtbm, async (url) => {
      expect(url).toMatch(/^https:\/\/huggingface\.co\/datasets\/WWTBM\/wwtbm\/resolve\/[0-9a-f]{40}\/French\.json$/)
      return JSON.stringify([
        entry('Combien de roues a un tricycle?', 'easy'),
        entry('Un tricycle a...', 'medium'),
        entry('Lequel de ces nombres est impair et premier?', 'hard', ['Un', 'Trois', 'Neuf', 'Quinze']),
        entry('Quelle réponse manque aux choix?', 'hard', ['Un', 'Deux', 'Quatre', 'Cinq']),
      ])
    })
    // The dataset names no licence: the pack says so, and does not make one up.
    expect(pack.licence).toBe('no licence stated')
    expect(pack.attribution).toMatch(/huggingface\.co\/datasets\/WWTBM\/wwtbm.*no licence stated/)
    expect(report['fr']!.left).toEqual({ 'not fit: wrong': 1 })
    expect(pack.questions['fr']).toMatchObject([
      { text: 'Combien de roues a un tricycle ?', difficulty: 1, answer: 'Trois', wrong: ['Deux', 'Quatre', 'Cinq'] },
      { text: 'Un tricycle a...', difficulty: 3, typed: false },
      { difficulty: 5, typed: false },
    ])
    expect(pack.questions['fr']![0]).not.toHaveProperty('typed')
  })

  it('[PACK-06] writes questions from the facts of Wikidata, in both languages', async () => {
    const { pack } = await play(wikidata, facts)
    expect(pack.licence).toBe('CC0-1.0')
    expect(pack.attribution).toContain('https://www.wikidata.org')
    const { fr, en } = pack.questions as Record<'fr' | 'en', Question[]>
    expect(fr.map(({ key }) => key)).toEqual(en.map(({ key }) => key))
    expect(fr.length).toBeGreaterThan(200)
    for (const question of [...fr, ...en]) {
      expect(question.text).not.toMatch(/undefined|NaN|-489/)
      if (question.type !== 'choice') continue
      expect(question.wrong).not.toContain(question.answer)
      expect(normalise(question.text)).not.toContain(normalise(question.answer))
    }
    // The second item has two values, the third gives its own away.
    expect(fr.filter(({ key }) => /-(author|director|capital|studio)-Q[23]$/.test(key))).toEqual([])
    const themeOf: Record<string, string> = {
      ...{ capital: 'geography', director: 'screen', films: 'screen', studio: 'video-games' },
      ...{ games: 'video-games', author: 'books', written: 'books', album: 'music' },
      ...{ singers: 'music', element: 'science', symbol: 'science', physicists: 'science' },
      ...{ year: 'history', events: 'history', myth: 'myths' },
      ...{ mangaka: 'geek', mangas: 'geek', heroes: 'geek', anime: 'geek', volumes: 'geek' },
      ...{ 'manga-year': 'geek', 'hero-year': 'geek', 'manga-line': 'geek', 'hero-line': 'geek' },
      ...{ 'scifi-line': 'geek', 'volume-line': 'geek' },
      ...{ 'game-year': 'video-games', 'game-line': 'video-games' },
      ...{ duration: 'screen', episodes: 'screen', 'film-line': 'screen', 'episode-line': 'screen' },
      ...{ height: 'geography', length: 'geography' },
      ...{ 'height-line': 'geography', 'length-line': 'geography' },
      ...{ 'event-line': 'history', 'album-year': 'music', 'album-line': 'music' },
      ...{ 'singer-line': 'music', 'physicist-line': 'science' },
      ...{ 'language-year': 'technology', 'language-line': 'technology', 'site-year': 'technology' },
      ...{ languages: 'technology', sites: 'technology', directed: 'screen', singing: 'music' },
      ...{ writers: 'books', actors: 'people', footballers: 'sport', rulers: 'history' },
    }
    const met = new Set<string>()
    for (const question of en) {
      const { key, theme, text } = question
      const answer = answerOf(question)
      const [, kind = '', item] = /wd-([a-z-]+)-(?:Q(\d+)|[0-9a-f]{10}$)/.exec(key)!
      const n = Number(item)
      met.add(kind)
      expect(theme, key).toBe(themeOf[kind])
      const said = (words: string) => text.toLowerCase().includes(words)
      if (/^(director|studio|author|album|mangaka)$/.test(kind)) {
        expect(String(answer).toLowerCase(), key).toBe(`${letters(n + 300)} en`)
      }
      if (/^(capital|element)$/.test(kind)) {
        expect(String(answer).toLowerCase(), key).toBe(`${letters(n)} english`)
      }
      if (kind === 'year') expect(answer, key).toBe(String(1900 + 2 * n))
      if (kind === 'written') expect(answer, key).toBe(said(`written by ${letters(n + 300)} en`))
      if (kind === 'directed') expect(answer, key).toBe(said(`directed by ${letters(n + 300)} en`))
      if (kind === 'singing') expect(answer, key).toBe(said(`an album by ${letters(n + 300)} en`))
      if (kind === 'symbol') expect(answer, key).toBe(said(`${letters(n + 500)} is the symbol`))
      if (kind === 'myth') {
        expect(answer, key).toBe(said(['greek', 'roman', 'norse', 'hindu', 'egyptian'][(n - 1) % 5]!))
      }
    }
    expect(met).toEqual(new Set(Object.keys(themeOf)))
    for (const type of ['films', 'written', 'myth', 'directed', 'singing', 'writers', 'languages']) {
      const statements = fr.filter(({ key }) => key.includes(`wd-${type}-`))
      expect(new Set(statements.map(answerOf)), type).toEqual(new Set([true, false]))
    }
    // Item n dates from 1900 + 2n. Wikidata counts borders at sea: no question about borders.
    expect(fr.filter(({ key }) => key.includes('border'))).toEqual([])
    for (const question of fr) {
      const { key } = question
      const [, type, a, b] = /wd-(films|games|mangas|heroes|writers|actors|footballers|rulers|languages|sites)-Q(\d+)-Q(\d+)/.exec(key) ?? []
      if (type) expect(answerOf(question), key).toBe(Number(a) < Number(b))
    }
  })

  it('[LIST-09] writes lists and their intruder from Wikidata', async () => {
    /** The values of the request where each one was met. */
    const together = new Map<string, string[]>()
    const { report, pack } = await play(wikidataLists, (url, form) => {
      const values = valuesOf(form!['query']!)
      if (!form!['query']!.startsWith('SELECT DISTINCT')) for (const id of values) together.set(id, values)
      return groups(url, form)
    })
    expect(report['fr']!.left).toEqual({})
    const { fr, en } = pack.questions as Record<'fr' | 'en', ListQuestion[]>
    expect(fr.map(({ key }) => key)).toEqual(en.map(({ key }) => key))
    const number = new Map(Array.from({ length: 40 }, (_, i) => [letters(i + 1), i + 1]))
    const met = new Set<string>()
    for (const { key, type, text, fits, intruder } of [...fr, ...en]) {
      expect(type, key).toBe('list')
      expect(text, key).not.toMatch(/undefined/)
      const [, name = '', value] = /wd-([a-z]+)-(Q\d+)-\d+$/.exec(key)!
      met.add(name)
      const values = together.get(value!)!
      const at = (label: string) => number.get(label.toLowerCase().split(' ')[0]!)!
      const has = (n: number) => n === 2 || values[n % values.length] === value
      expect(fits.map(at).every(has), key).toBe(true)
      const odd = at(intruder)
      expect(has(odd), key).toBe(false)
      expect(tiedToAll(odd), key).toBe(false)
    }
    expect(met.size).toBeGreaterThanOrEqual(12)
    expect(JSON.stringify(fr) + JSON.stringify(en)).not.toContain('(film)')
    expect(await wikidataLists.load(groups)).toEqual(await wikidataLists.load(groups))
  })

  it('[PACK-19] offers the countries nearby as wrong choices of a capital', async () => {
    const { fr } = await wikidata.load(facts)
    const capitals = fr!.filter(({ id }) => id.startsWith('wd-capital-'))
    expect(capitals.length).toBeGreaterThan(20)
    // Country n is on the diagonal, at n degrees: its neighbours are the numbers next to it.
    const numberOf = new Map(Array.from({ length: 40 }, (_, i) => [`${letters(i + 1)} français`, i + 1]))
    for (const { id, answer, wrong } of capitals) {
      const at = numberOf.get(String(answer).toLowerCase())!
      const far = wrong!.map((name) => Math.abs((numberOf.get(name.toLowerCase()) ?? 99) - at))
      expect(Math.max(...far), id).toBeLessThanOrEqual(6)
    }
  })

  it('[PACK-20] gives an answer that is far too long a wrong choice nearly as long', async () => {
    const long = 'Nintendo Entertainment Analysis'
    const lengths = [long, 'Atari', 'Namco', 'Capcom', 'Konami', 'Taito', 'Sega', 'Digital Illusions Creative']
    const { fr, en } = await wikidata.load(async (_, form) => {
      const query = form!['query']!
      const value = (text: string | number) => ({ value: String(text) })
      const games = query.includes('wd:Q7889')
      const bindings = lengths.flatMap((maker, i) =>
        games
          ? {
              ...{ item: value(`http://x/Q${i + 1}`), item_fr: value(letters(i)), item_en: value(letters(i)) },
              ...{ value: value(`http://x/Q${i + 101}`), value_fr: value(maker), value_en: value(maker) },
              ...{ links: value(100 - i), year: value(1990 + i * 3) },
            }
          : [],
      )
      return JSON.stringify({ results: { bindings } })
    })
    for (const list of [fr!, en!]) {
      const studios = list.filter(({ id }) => id.startsWith('wd-studio-'))
      expect(studios).toHaveLength(lengths.length)
      for (const { answer, wrong } of studios) {
        expect(new Set([answer, ...wrong!]).size).toBe(4)
        const longest = Math.max(...wrong!.map((name) => name.length))
        expect(String(answer).length, String(answer)).toBeLessThanOrEqual(1.6 * longest)
      }
    }
  })

  it('[PACK-12] writes estimates and timelines from Wikidata', async () => {
    const { pack } = await play(wikidata, facts)
    const { fr, en } = pack.questions as Record<'fr' | 'en', Question[]>
    // Rivers are in metres at the source, films in seconds, episodes counted one by one.
    const per: Record<string, number> = { length: 60, height: 60_000, duration: 1000 }
    const estimates = fr.filter((question) => question.type === 'estimate')
    expect(estimates.length).toBeGreaterThan(100)
    for (const { key, answer, unit, tolerance } of estimates) {
      const [, kind = '', item] = /wd-([a-z-]+)-Q(\d+)/.exec(key)!
      const n = Number(item)
      if (kind.endsWith('-year')) {
        expect([answer, unit], key).toEqual([1900 + 2 * n, undefined])
        expect(tolerance, key).toBeGreaterThanOrEqual(2)
      } else {
        expect(answer, key).toBe((per[kind] ?? 60_000) * n)
        expect(unit, key).toBeTruthy()
      }
    }
    const lines = [...fr, ...en].filter((question) => question.type === 'order')
    expect(lines.length).toBeGreaterThan(50)
    for (const { key, items } of lines) {
      const values = items.map(({ value }) => Number(value.replace(/\D/g, '')))
      expect(values, key).toHaveLength(5)
      for (const [i, value] of values.slice(1).entries()) {
        const before = values[i]!
        if (/^\d{4}$/.test(items[0]!.value)) expect(value - before, key).toBeGreaterThanOrEqual(3)
        else expect(value / before, key).toBeGreaterThanOrEqual(1.149)
      }
    }
    // They share their theme and their text: only their items tell them apart.
    const mangas = fr.filter(({ key }) => key.includes('wd-manga-line-'))
    expect(new Set(mangas.map(({ text }) => text)).size).toBe(1)
    expect(mangas.length).toBeGreaterThan(1)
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
    write(join(folder, 'pack.json'), { ...about, title: 'Mine', licence: 'Old', skip: [fr[2]!.text, '5'] })
    const { fr: report } = mergePack(folder, about, { fr: [...fr, draft('4'), draft('5')] })
    expect(read(folder)).toEqual([corrected, draft('2'), draft('4')])
    expect(report).toEqual({
      kept: 2,
      added: 1,
      left: { 'already there': 2, 'removed from the pack': 2 },
    })
    const pack = JSON.parse(readFileSync(join(folder, 'pack.json'), 'utf8'))
    expect(pack).toMatchObject({ title: 'Mine', licence: '0BSD', skip: [fr[2]!.text, '5'] })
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
      draft('7', { wrong: ['Le Danube', 'Rhin', 'Elbe'] }),
      draft('6', { text: '  quel fleuve porte le numero 1' }),
    ],
  })
  expect(read(folder).map(({ id }) => id)).toEqual(['1', '5'])
  expect(fr!.left).toEqual({
    'not fit: text': 1,
    'not fit: wrong': 1,
    'same choice twice': 1,
    'choices too close': 1,
    'same question': 1,
  })
})

it('[PACK-09] resumes, and stops when the site refuses or has changed', async () => {
  const asked: string[] = []
  const site = createServer(({ url }, reply) => {
    asked.push(url!)
    if (url === '/no') reply.statusCode = 404
    if (url === '/busy' && asked.length === 1) reply.statusCode = 503
    reply.end('content')
  })
  await new Promise<void>((ready) => site.listen(0, '127.0.0.1', ready))
  try {
    const at = `http://127.0.0.1:${(site.address() as AddressInfo).port}`
    const cache = join(empty(), 'cache')
    expect(await downloader(cache, 1)(`${at}/busy`)).toBe('content')
    expect(await downloader(cache, 1)(`${at}/busy`)).toBe('content')
    expect(asked).toEqual(['/busy', '/busy'])
    await expect(downloader(cache, 1)(`${at}/no`)).rejects.toThrow(`${at}/no: 404`)
    expect(asked).toEqual(['/busy', '/busy', '/no'])
  } finally {
    site.close()
  }
  await expect(openQuizzDb.load(async () => '<p>New site</p>')).rejects.toThrow('has changed')
  const noFile: Download = async (url) => (url.endsWith('/listing') ? oqdb(url) : '<p>None</p>')
  await expect(openQuizzDb.load(noFile)).rejects.toThrow('quiz 12 has no JSON file')
})

it('cuts a long explanation at the end of a sentence', () => {
  expect(shorten('  Court.\n Oui. ')).toBe('Court. Oui.')
  expect(shorten('')).toBeUndefined()
  expect(shorten(`${'a'.repeat(100)}. ${'b'.repeat(150)}.`)).toBe(`${'a'.repeat(100)}.`)
  expect(shorten('a'.repeat(201))).toBeUndefined()
})

it('[PACK-13] timelines whose items are already in the pack are not added again', () => {
  const line = (id: string, letters: string): Draft => {
    const { answer: _, wrong: __, ...rest } = draft(id, { type: 'order', text: 'Range ces mangas.' })
    const items = [...letters].map((label, i) => ({ label, value: String(1990 + i * 4) }))
    return { ...rest, direction: 'Du plus ancien au plus récent', items }
  }
  const folder = empty()
  const first = [line('1', 'abcde'), line('2', 'fghij')]
  expect(mergePack(folder, about, { fr: first })['fr']).toMatchObject({ added: 2, left: {} })
  const again = [line('3', 'abcdf'), line('4', 'eghik'), line('5', 'lmnop')]
  expect(mergePack(folder, about, { fr: again })['fr']).toEqual({
    kept: 2,
    added: 1,
    left: { 'items already in a timeline': 2 },
  })
  expect(read(folder).map(({ id }) => id)).toEqual(['1', '2', '5'])
})

it('[PACK-15] the date is that of the last import that brought something', () => {
  const folder = empty()
  const day = (extracted: string, ...ids: string[]) => {
    mergePack(folder, { ...about, extracted }, { fr: ids.map((id) => draft(id)) })
    return JSON.parse(readFileSync(join(folder, 'pack.json'), 'utf8')).extracted
  }
  expect(day('2026-01-01', '1')).toBe('2026-01-01')
  expect(day('2026-02-02', '1')).toBe('2026-01-01')
  expect(day('2026-03-03', '1', '2')).toBe('2026-03-03')
})

it('[PACK-15] a pack without a date does not get one from an import that brings nothing', () => {
  const folder = empty()
  mergePack(folder, about, { fr: [draft('1')] })
  mergePack(folder, { ...about, extracted: '2026-02-02' }, { fr: [draft('1')] })
  expect(readFileSync(join(folder, 'pack.json'), 'utf8')).not.toContain('extracted')
})

it('[PACK-15] the date given to an import is that of its newest download', () => {
  const cache = empty()
  for (const [name, day] of [
    ['b', '2026-03-03'],
    ['a', '2026-02-02'],
  ] as const) {
    write(join(cache, name), {})
    utimesSync(join(cache, name), new Date(day), new Date(day))
  }
  expect(extractedOn(cache)).toBe('2026-03-03')
})

it.each(['2026-13-45', '2026-02-31', '2026', '28/12/2026'])(
  '[PACK-15] a pack extracted on %s is left out, and named',
  (extracted) => {
    const folder = empty()
    mergePack(join(folder, 'odd'), { ...about, extracted }, { fr: [draft('1')] })
    mergePack(join(folder, 'fine'), { ...about, extracted: '2028-02-29' }, { fr: [draft('1')] })
    const { library, problems } = loadLibrary([folder])
    expect(library.packs.map(({ name }) => name)).toEqual(['fine'])
    expect(problems.filter((problem) => /odd: pack left out: .*extracted/.test(problem))).toHaveLength(1)
  },
)

/** One fact of Wikidata on an item: what it is, its text and the language of it. */
type Fact = [item: string, links: number, what: string, text: string, lang?: string]
const table = (rows: Record<string, string | number | undefined>[]) =>
  JSON.stringify({
    results: {
      bindings: rows.map((row) =>
        Object.fromEntries(
          Object.entries(row).flatMap(([name, value]) => (value === undefined ? [] : [[name, { value: `${value}` }]])),
        ),
      ),
    },
  })
const photo = (name: string) => `http://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}`

const chosenFacts: Fact[] = [
  // Two pictures and other names; the name in every language is under `mul`.
  ['Q937', 300, 'name', 'Albert Einstein', 'mul'],
  ['Q937', 300, 'other', 'Al Bert', 'fr'],
  ['Q937', 300, 'other', 'Barack Obama', 'fr'],
  ['Q937', 300, 'image', photo('Small one.jpg')],
  ['Q937', 300, 'image', photo('LeadersNuclearSummit.JPG')],
  ['Q76', 200, 'name', 'Barack Obama', 'mul'],
  ['Q76', 200, 'image', photo('Obama.jpg')],
  // Without a French name, without a picture, with a drawing only.
  ['Q207', 190, 'name', 'George W. Bush', 'en'],
  ['Q207', 190, 'image', photo('Bush.jpg')],
  ['Q5284', 180, 'name', 'Bill Gates', 'mul'],
  ['Q615', 170, 'name', 'Lionel Messi', 'mul'],
  ['Q615', 170, 'image', photo('Messi.svg')],
  ['Q12418', 100, 'name', 'La Joconde', 'fr'],
  ['Q12418', 100, 'name', 'Mona Lisa', 'en'],
  ['Q12418', 100, 'maker', 'Léonard de Vinci', 'fr'],
  ['Q12418', 100, 'maker', 'Leonardo da Vinci', 'en'],
  ['Q12418', 100, 'image', photo('Mona Lisa.jpg')],
  ['Q44578', 100, 'name', 'Titanic', 'mul'],
  ['Q44578', 100, 'film', '597'],
]
const sizes: Record<string, [width: number, author?: string, licence?: string]> = {
  'Small one.jpg': [300, 'Nobody'],
  'LeadersNuclearSummit.JPG': [2000, 'A  Photographer', 'Q18199165'],
  'Obama.jpg': [700],
  'Bush.jpg': [2000],
  'Messi.svg': [2000],
  'Mona Lisa.jpg': [2000],
}
/** One in each generation, one of them told twice, and one without a French name. */
const numbers = [25, 152, 252, 387, 494, 650, 722, 810, 906]
const pokemonFacts: Fact[] = [
  ...numbers.flatMap((number, i): Fact[] => [
    [`Q9${number}`, 50 - i, 'name', `Fr${number}`, 'fr'],
    [`Q9${number}`, 50 - i, 'name', `En${number}`, 'en'],
    [`Q9${number}`, 50 - i, 'number', `${number}`],
  ]),
  ['Q8025', 10, 'name', 'Fr25 again', 'mul'],
  ['Q8025', 10, 'number', '25'],
  ['Q8026', 10, 'name', 'En26', 'en'],
  ['Q8026', 10, 'number', '26'],
]
const pictureSites: Download = async (url, form) => {
  const query = form!['query']!
  const answer = (facts: Fact[]) =>
    table(facts.map(([id, links, what, text, lang = '']) => ({ item: `http://x/${id}`, links, what, text, lang })))
  if (url.includes('commons')) {
    return table(
      Object.entries(sizes)
        .filter(([name]) => query.includes(`<${photo(name)}>`))
        .map(([name, [width, author, licence]]) => ({
          ...{ image: photo(name), width, author },
          licence: licence && `http://x/${licence}`,
        })),
    )
  }
  expect(url).toBe('https://query.wikidata.org/sparql')
  if (query.includes('wdt:P1685 ?any')) return answer(pokemonFacts)
  if (query.includes('wd:Q18199165')) {
    return table([{ item: 'http://x/Q18199165', text: 'Creative Commons Attribution-ShareAlike 4.0 International' }])
  }
  return answer(chosenFacts.filter(([id]) => new RegExp(`wd:${id}\\b`).test(query)))
}

describe('the import of the pictures', () => {
  it('[PICT-18] keeps the items with two names and a photo, once each', async () => {
    const { pack, report } = await play(pictures, pictureSites)
    expect(report['fr']).toEqual({ kept: 0, added: 4 + numbers.length, left: {} })
    const own = (lang: 'fr' | 'en', theme: string) => pack.questions[lang]!.filter((one) => one.theme === theme)
    for (const lang of ['fr', 'en'] as const) {
      expect(own(lang, 'people')).toMatchObject([
        { answer: 'Albert Einstein', difficulty: 1, credit: 'A Photographer, CC BY-SA 4.0, Wikimedia Commons' },
        { answer: 'Barack Obama', credit: 'Obama.jpg, Wikimedia Commons' },
      ])
    }
    // Films are played with a key only.
    const drafts = await pictures.load(pictureSites)
    expect(drafts.fr!.filter(({ theme }) => theme === 'screen')).toMatchObject([{ answer: 'Titanic', tmdb: 597 }])
    // The real folder of this file: the first two characters of the MD5 of its name.
    const [einstein, obama] = own('fr', 'people') as { url: string; accept: string[] }[]
    const file = 'LeadersNuclearSummit.JPG'
    expect(einstein!.url).toBe(`https://upload.wikimedia.org/wikipedia/commons/thumb/6/6c/${file}/960px-${file}`)
    expect(obama!.url).toMatch(/\/500px-Obama\.jpg$/)
    // The other names are accepted, without the answer of another question.
    expect(einstein!.accept).toEqual(['Einstein', 'Al Bert'])
    expect(own('fr', 'general')).toMatchObject([
      {
        ...{ answer: 'La Joconde', accept: ['Mona Lisa'] },
        ...{ explanation: 'Peint par Léonard de Vinci.' },
        credit: 'Léonard de Vinci, domaine public, Wikimedia Commons',
      },
    ])
    for (const [lang, prefix] of [['fr', 'Fr'], ['en', 'En']] as const) {
      expect(own(lang, 'pokemon').map((one) => [(one as PictureQuestion).answer, one.subtheme])).toEqual(
        numbers.map((number, i) => [`${prefix}${number}`, `Génération ${i + 1}`]),
      )
    }
    expect(own('fr', 'pokemon')[0]).toMatchObject({ accept: ['En25'], effect: 'silhouette' })
  })
})
