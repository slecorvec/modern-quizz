import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readConfig } from '../server/config.ts'
import { loadLibrary } from '../server/packs.ts'
import { sameSubject } from '../server/star.ts'
import type { PictureQuestion, Settings } from '../shared/types.ts'
import { copyPictures, cutFilms, filmsIn } from '../tools/own-media.ts'
import { started } from './engine.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const temporary = () => mkdtempSync(join(tmpdir(), 'own-'))
const write = (folder: string, files: Record<string, string>) => {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true })
    writeFileSync(join(folder, name), content)
  }
  return folder
}
const video = (i: number) => `video-0000${i}`
const common = { theme: 'screen', difficulty: 1, text: 'T', status: 'unverified' }
const clip = (i: number, answer: string, over: object = {}) => ({
  ...common,
  id: `clip-${i}`,
  type: 'clip',
  answer,
  youtube: video(i),
  start: 40,
  ...over,
})
const witness = { ...common, id: 'next-1', type: 'witness', answer: 'A', wrong: ['B', 'C', 'D'] }
const steam = 'https://shared.akamai.steamstatic.com/a.jpg'
const commons = 'https://upload.wikimedia.org/a.jpg'
const picture = (id: string, over: object) => ({ ...common, id, type: 'picture', answer: id, ...over })
/** A folder of packs, whose pack `p` holds these questions in both languages. */
const packsOf = (questions: object[], media: Record<string, string> = {}) =>
  write(temporary(), {
    'themes.json': '[{"id":"screen","fr":"S","en":"S"}]',
    'p/pack.json': '{"title":"P","author":"A","licence":"0BSD"}',
    'p/questions.fr.json': JSON.stringify({ questions }),
    'p/questions.en.json': JSON.stringify({ questions }),
    ...Object.fromEntries(Object.entries(media).map(([name, content]) => [`p/media/${name}`, content])),
  })
const films = ['Rocky', 'Alien', 'Vertigo', 'Heat']
const only = (kind: Settings['kinds'][number], pack: string) => ({ kinds: [kind], rounds: 1, themes: ['screen'], packs: [pack] })

describe('files of the server in the place of what is online', () => {
  it('[OWN-01] a video takes the place of its question, in a pack of its own', () => {
    const questions = [
      ...films.map((name, i) => clip(i, name)),
      clip(9, 'Jaws'),
      { ...witness, youtube: video(8), start: 42.1, cut: 61.5, end: 73 },
    ]
    const videos = write(temporary(), {
      ...Object.fromEntries(films.map((_, i) => [`films/clip-${i}.mp4`, ''])),
      ...{ 'next-1.webm': '', 'clip-7.mp4': '', 'clip-9.avi': '', 'missing.txt': '', 'README.md': '' },
    })
    const { library, problems } = loadLibrary([packsOf(questions)], undefined, false, { videos })
    expect(problems).toEqual(['my-videos: 2 files left out, for example clip-7.mp4'])
    const keys = (name: string, lang: string) =>
      library.packs.find((pack) => pack.name === name)!.questions[lang]!.map(({ key }) => key)
    for (const lang of ['fr', 'en']) {
      expect(keys('p', lang)).toEqual(['p/clip-9'])
      expect(keys('my-videos', lang)).toEqual([...films.map((_, i) => `my-videos/clip-${i}`), 'my-videos/next-1'])
      expect(library.file(lang, 'my-videos/clip-0')).toBe(join(videos, 'films/clip-0.mp4'))
      expect(library.file(lang, 'p/clip-9')).toBeNull()
    }
    // The file starts with the scene: its instants are counted from there.
    expect(library.get('fr', 'my-videos/next-1')).toMatchObject({ start: 0, cut: 19.4, end: 30.9 })

    const film = started({ library, settings: only('film', 'my-videos') })
    expect(film.game.hostView().track).toMatchObject({ from: 'video', ref: null, start: null })
    const next = started({ library, settings: only('witness', 'my-videos') })
    expect(next.game.hostView().track).toMatchObject({ from: 'video', ref: null, start: 0, length: 19.4 })
    expect(next.game.trackFile(next.state.current!.id)).toBe(join(videos, 'next-1.webm'))
  })

  it('[OWN-02] a picture takes the place of its question, a poster without a key too', () => {
    const questions = [
      picture('steam', { url: steam }),
      picture('poster', { tmdb: 603 }),
      picture('other', { tmdb: 604 }),
      picture('free', { url: commons, credit: 'Ada, CC0' }),
      { ...picture('game', { url: steam }), type: 'game', shows: 'screenshot' },
      { ...picture('music', { deezer: 12 }), type: 'game', shows: 'music' },
    ]
    const pictures = write(temporary(), { 'steam.jpg': '', 'poster.webp': '', 'game.png': '', 'music.jpg': '' })
    const { library, problems } = loadLibrary([packsOf(questions)], undefined, false, { pictures })
    expect(problems).toEqual(['my-pictures: 1 files left out, for example music.jpg'])
    const own = library.packs.find(({ name }) => name === 'my-pictures')!.questions['fr']!
    expect(own.map(({ key }) => key)).toEqual(['my-pictures/steam', 'my-pictures/poster', 'my-pictures/game'])
    // TMDB asks for a sentence on the page, for its files too.
    expect(library.packs.find(({ name }) => name === 'my-pictures')!.posters).toBe(true)
    // Nothing is left that the main screen could ask for online.
    for (const one of own) expect(one).toMatchObject({ url: undefined })
    const table = started({ library, settings: only('picture', 'my-pictures') })
    expect(table.game.hostView().picture!.url).toBeNull()
    expect(table.game.pictureSource(table.state.current!.id)).not.toHaveProperty('tmdb')
    // Two files have no address in common.
    const [star] = own as PictureQuestion[]
    expect(sameSubject(library, 'fr', star!)).toEqual(['my-pictures/steam'])
  })

  it('[MEDIA-26] what choose your risk welcomes from these folders', () => {
    const names = ['Ada', 'Bach', 'Curie', 'Darwin', 'Euler']
    const questions = [
      ...Array.from({ length: 12 }, (_, i) => ({ ...common, id: `own-${i}`, type: 'choice', answer: 'A', wrong: ['B', 'C', 'D'] })),
      ...films.map((name, i) => clip(i, name)),
      ...names.map((name, i) => picture(`person-${i}`, { url: commons, answer: name, text: 'Who is it?' })),
      ...names.map((name, i) => picture(`poster-${i}`, { tmdb: i + 1, answer: `Film ${name}`, text: 'Which film is it?' })),
    ]
    const videos = write(temporary(), Object.fromEntries(films.map((_, i) => [`clip-${i}.mp4`, ''])))
    const files = names.flatMap((_, i) => [[`person-${i}.jpg`, ''], [`poster-${i}.jpg`, '']])
    const pictures = write(temporary(), Object.fromEntries(files))
    const { library, problems } = loadLibrary([packsOf(questions)], undefined, false, { videos, pictures })
    expect(problems).toEqual([])
    const came = new Set<string>()
    for (let i = 0; i < 30; i++) {
      const packs = ['p', 'my-videos', 'my-pictures']
      const table = started({ library, settings: { kinds: ['risk'], rounds: 1, themes: ['screen'], packs, mixed: true, guests: true } })
      const { keys } = table.state.round!
      expect(keys).toHaveLength(8)
      for (const key of keys.filter((one) => one.includes('my-'))) {
        const id = /(person|poster|clip)-\d/.exec(key)!
        came.add(id[1]!)
        expect(library.file('fr', key)).toBe(join(id[1] === 'clip' ? videos : pictures, `${id[0]}.${id[1] === 'clip' ? 'mp4' : 'jpg'}`))
        expect(library.get('fr', key)).toMatchObject(id[1] === 'clip' ? { type: 'clip' } : { type: 'game', shows: 'picture', url: undefined })
      }
      table.game.dispose()
    }
    expect([...came].sort()).toEqual(['clip', 'person'])
  })

  it('[OWN-03] without the folders nothing changes; one that was named and cannot be read is told', () => {
    const packs = packsOf([clip(0, 'Rocky')])
    const env = { DATA_DIR: temporary() }
    const none = readConfig(env)
    expect(none).toMatchObject({ musicFolder: '', videosFolder: '', picturesFolder: '', folders: {}, problems: [] })
    const { library, problems } = loadLibrary([packs], none.musicFolder, false, { videos: none.videosFolder })
    expect(problems).toEqual([])
    expect(library.packs.map(({ name }) => name)).toEqual(['p'])

    // A missing folder, then a file in its place: the server starts without it, and says so once.
    for (const [folder, code] of [[join(packs, 'missing'), 'ENOENT'], [join(packs, 'themes.json'), 'ENOTDIR']] as const) {
      const all = { PACKS_DIR: folder, MUSIC_DIR: folder, VIDEOS_DIR: folder, PICTURES_DIR: folder }
      const config = readConfig({ ...env, ...all })
      const state = 'unreachable'
      expect(config.folders).toEqual({ packs: state, music: state, videos: state, pictures: state })
      expect(config.problems).toEqual(
        Object.keys(all).map((name) => `${name}: ${folder} cannot be read (${code}), the game does without it`),
      )
      expect(config.packFolders).not.toContain(folder)
      expect([config.musicFolder, config.videosFolder, config.picturesFolder]).toEqual(['', '', ''])
    }

    // In the data folder, one that exists is enough.
    write(env.DATA_DIR, { 'videos/clip-0.mp4': '' })
    expect(readConfig(env)).toMatchObject({ videosFolder: join(env.DATA_DIR, 'videos'), folders: { videos: 'read' } })
    expect(readConfig({ ...env, PICTURES_DIR: packs })).toMatchObject({ picturesFolder: packs, problems: [] })
  })

  // Nothing is refused to root.
  it.skipIf(process.getuid?.() === 0)('[OWN-09] a folder without the permission to read it, and one inside', () => {
    const videos = write(temporary(), { 'clip-0.mp4': '', 'closed/clip-1.mp4': '' })
    chmodSync(videos, 0o000)
    const config = readConfig({ DATA_DIR: temporary(), VIDEOS_DIR: videos })
    chmodSync(videos, 0o700)
    expect(config).toMatchObject({ videosFolder: '', folders: { videos: 'unreachable' } })
    expect(config.problems).toEqual([expect.stringContaining('EACCES')])
    // One inside only loses its own files, and is named.
    chmodSync(join(videos, 'closed'), 0o000)
    const { library, problems } = loadLibrary([packsOf([clip(0, 'Rocky'), clip(1, 'Alien')])], undefined, false, { videos })
    chmodSync(join(videos, 'closed'), 0o700)
    expect(problems).toEqual([expect.stringContaining('closed')])
    expect(library.packs.at(-1)).toMatchObject({ name: 'my-videos', questions: { fr: [{ key: 'my-videos/clip-0' }] } })
  })

  it('[OWN-04] a pack with videos in its media folder, and what it refuses', () => {
    const scene = { ...witness, start: 10, cut: 25, end: 30 }
    const packs = packsOf(
      [
        ...films.map((name, i) => clip(i, name, { youtube: undefined, media: 'a.mp4' })),
        { ...scene, media: 'a.mp4' },
        { ...scene, id: 'both', media: 'a.mp4', youtube: video(1) },
        { ...scene, id: 'none' },
        { ...scene, id: 'missing', media: 'b.mp4' },
        { ...scene, id: 'outside', media: '../pack.json' },
      ],
      { 'a.mp4': '' },
    )
    const { library, problems } = loadLibrary([packs])
    expect(library.packs[0]!.questions['fr']!.map(({ key }) => key)).toEqual([...films.map((_, i) => `p/clip-${i}`), 'p/next-1'])
    expect(problems).toHaveLength(8)
    // Its instants are those of its file.
    const table = started({ library, settings: only('witness', 'p') })
    expect(table.game.hostView().track).toMatchObject({ from: 'video', start: 10, length: 15, sequel: 5 })
  })
})

describe('the tool that fills the folders', () => {
  it('[OWN-05] an excerpt of each film of the library, and the list of the others', async () => {
    const packs = packsOf([
      ...['Alien', 'Heat', 'Rocky', 'Jaws', '1917'].map((name, i) => clip(i, name)),
      clip(5, 'Le Parrain', { accept: ['The Godfather'] }),
      { ...witness, youtube: video(8), start: 42, cut: 61.5, end: 73, explanation: 'Sintel: the dragon.' },
    ])
    const library = write(temporary(), {
      'Alien (1979)/whatever.mkv': '',
      'Heat.1995.1080p.mkv': '',
      'The Godfather (1972) - 4K.mp4': '',
      // A saga and its extras: the folder does not say which film it is.
      'Jaws/Jaws 2 (1978).mkv': '',
      'Jaws/Jaws 3 (1983).mkv': '',
      '1917 (2019)/Behind the scenes.mkv': '',
      '1917 (2019).mkv': '',
      'Rocky (1976).mkv': '',
      'Rocky (1976).srt': '',
    })
    const out = join(temporary(), 'videos')
    const cuts: [string, number][] = []
    const cut = async (from: string, start: number, to: string) => {
      if (from.includes('Heat')) throw new Error('unreadable')
      cuts.push([from.slice(library.length + 1), start])
      writeFileSync(to, '')
    }
    const again = () => cutFilms(filmsIn(library), async (path) => (path.includes('Rocky') ? 40 : 6000), cut, { packs, out })
    const report = await again()
    expect(cuts).toEqual([
      ['Alien (1979)/whatever.mkv', 1800],
      ['1917 (2019).mkv', 1800],
      ['The Godfather (1972) - 4K.mp4', 1800],
    ])
    expect(readdirSync(out).sort()).toEqual(['clip-0.mp4', 'clip-4.mp4', 'clip-5.mp4'])
    expect(report).toMatchObject({ made: 3, there: 0 })
    expect(report.failed).toHaveLength(2)
    expect(report.missing).toEqual([
      'clip-3.mp4: Jaws',
      'next-1.mp4: Sintel: the dragon. (the scene lasts 19.5 s, then its sequel 11.5 s)',
    ])
    expect(await again()).toMatchObject({ made: 0, there: 3 })
    const { library: loaded, problems } = loadLibrary([packs], undefined, false, { videos: out })
    expect(problems).toEqual([])
    expect(loaded.packs.find(({ name }) => name === 'my-videos')!.questions['en']).toHaveLength(3)
  })

  it('[OWN-06] copies the pictures online, and stops when a site refuses', async () => {
    const packs = packsOf([
      picture('a', { url: `${steam}?a` }),
      picture('page', { url: `${steam}?page` }),
      picture('poster', { tmdb: 603 }),
      picture('free', { url: commons, credit: 'Ada, CC0' }),
      picture('no-1', { url: `${steam}?no` }),
      picture('no-2', { url: `${steam}?no` }),
      picture('late', { url: `${steam}?late` }),
      clip(0, 'Rocky'),
    ])
    const out = join(temporary(), 'pictures')
    const asked: string[] = []
    const ask = async (url: string) => {
      asked.push(url)
      if (url.endsWith('?no')) return { status: 429, type: 'image/jpeg', body: Buffer.from('x') }
      const type = url.endsWith('?page') ? 'text/html' : url === 'poster 603 fr' ? 'image/webp' : 'image/jpeg; q=1'
      return { status: 200, type, body: Buffer.from(url) }
    }
    const where = { packs, out, lang: 'fr' as const }
    const report = await copyPictures(ask, { ...where, poster: async (film, lang) => `poster ${film} ${lang}` })
    expect(readdirSync(out).sort()).toEqual(['a.jpg', 'poster.webp'])
    expect(readFileSync(join(out, 'a.jpg'), 'utf8')).toBe(`${steam}?a`)
    expect(report).toMatchObject({ made: 2, there: 0, missing: ['late.jpg: late'] })
    expect(report.failed).toHaveLength(3)
    expect(asked).not.toContain(commons)

    // Without a key; with those of Wikimedia.
    asked.length = 0
    const other = { ...where, out: join(temporary(), 'pictures') }
    const ok = async (url: string) => ({ ...(await ask(url)), status: 200 })
    expect((await copyPictures(ok, other)).missing).toEqual(['poster.jpg: poster'])
    expect(asked).not.toContain(commons)
    expect(await copyPictures(ok, { ...other, all: true })).toMatchObject({ made: 1, there: 4 })
  })
})
