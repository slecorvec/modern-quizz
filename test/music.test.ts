import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../server/game.ts'
import { Library } from '../server/library.ts'
import { loadLibrary, questionFault } from '../server/packs.ts'
import { bare, labelOf, readTrack } from '../shared/tracks.ts'
import { normalise } from '../shared/typed.ts'
import type { AudioQuestion, Question, Settings } from '../shared/types.ts'
import { anthems, prepare, type Tags } from '../tools/excerpts.ts'
import { choose, deezer, readList, titles, type Wanted } from '../tools/sources/deezer.ts'
import {
  ask,
  browse,
  everyone,
  four,
  gain,
  give,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  song,
  started,
  teamId,
  typed,
  two,
  until,
  view,
} from './engine.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const works = ['Rocky', 'Gladiator', 'Titanic', 'Amadeus', 'Vertigo', 'Alien']
const bands = ['Queen', 'Nirvana', 'Blondie', 'Oasis', 'Metallica', 'Eagles']
const track = (theme: string, i: number, over: Partial<AudioQuestion> = {}): AudioQuestion => ({
  type: 'audio',
  key: `t/${theme}-${i}`,
  theme,
  difficulty: 1,
  text: 'What is it?',
  answer: theme === 'songs' ? `Chanson ${'ABCDEF'[i]}` : works[i]!,
  ...(theme === 'songs' && { artist: bands[i]! }),
  deezer: 9000 + i,
  ...over,
})
const six = (theme: string) => [0, 1, 2, 3, 4, 5].map((i) => track(theme, i))
const libraryOf = (questions: Question[]) => {
  const themes = [...new Set(questions.map(({ theme }) => theme))]
  return new Library(
    themes.map((id) => ({ id, fr: id, en: id })),
    [{ name: 't', title: 'T', author: 'A', licence: '0BSD', questions: { fr: questions } }],
  )
}
const music = (theme: string, over: Partial<Settings> = {}) => ({
  kinds: ['music' as const],
  rounds: 1,
  themes: [theme],
  ...over,
})
/** The question of the table, once it runs. */
const running = ({ state, game }: ReturnType<typeof lobby>) =>
  game['find'](state.current!.key) as AudioQuestion
const rightChoice = (table: ReturnType<typeof lobby>) => four(labelOf(running(table)))(table)
const wrongChoice = (table: ReturnType<typeof lobby>) => {
  const right = table.state.current!.deal!.choices.indexOf(labelOf(running(table)))
  return { mode: 'four' as const, choice: (right + 1) % 4 }
}
const title: Parameters<typeof ask>[1][1] = (table) => typed(running(table).answer)(table)

describe('points', () => {
  it('[MUSIC-01] four choices, and a free answer for a film', () => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan', 'Eva'],
      library: libraryOf(six('films')),
      settings: music('films'),
    })
    for (let i = 0; i < 5; i++) setScore(table, i, 100)
    ask(
      table,
      [0, rightChoice, 2],
      [1, wrongChoice, 2],
      [2, title, 2],
      [3, (t) => typed(running(t).answer.slice(0, -1))(t), 2],
      [4, typed('Nothing like it'), 2],
    )
    expect(everyone(table, gain)).toEqual([150, -25, 225, 169, -25])
  })

  it('[MUSIC-02] each half of a song', () => {
    const nicks = ['Ana', 'Bob', 'Cleo', 'Dan', 'Eva', 'Fay', 'Gus']
    const table = started({ nicks, library: libraryOf(six('songs')), settings: music('songs') })
    for (let i = 0; i < nicks.length; i++) setScore(table, i, 100)
    const close = (text: string) => `${text}x`
    ask(
      table,
      [0, (t) => song(running(t).artist!, running(t).answer)(t), 2],
      [1, (t) => song(running(t).artist!, '')(t), 2],
      [2, (t) => song('Mozart', running(t).answer)(t), 2],
      [3, (t) => song(close(running(t).artist!), close(running(t).answer))(t), 2],
      [4, (t) => song(running(t).artist!, close(running(t).answer))(t), 2],
      [5, song('Mozart', 'Requiem'), 2],
      [6, song('', 'Requiem'), 2],
    )
    expect(everyone(table, gain)).toEqual([225, 113, 113, 169, 197, -25, -25])
    const verdicts = everyone(table, (t, i) => view(t, i).result!.verdict)
    expect(verdicts).toEqual(['right', 'partial', 'partial', 'close', 'close', 'wrong', 'wrong'])
    // A refused half can be claimed, as a refused answer.
    const claims = everyone(table, (t, i) => view(t, i).result!.claim)
    expect(claims).toEqual([null, 'possible', 'possible', null, null, 'possible', 'possible'])
    table.game.claim(table.ids[1]!)
    expect(table.events.claimed).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/ – \?$/))
    const spread = table.game.hostView().spread!
    expect(spread.typed).toHaveLength(5)
    expect(spread.typed.filter(({ right }) => right)).toHaveLength(3)
  })

  it('[MUSIC-03] a team with one half, both, and nothing', () => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1, 2] },
      library: libraryOf(six('songs')),
      settings: music('songs'),
    })
    ask(
      table,
      [0, (t) => song(running(t).artist!, 'Requiem')(t), 2],
      [1, (t) => song(running(t).artist!, running(t).answer)(t), 2],
      [2, song('Mozart', 'Requiem'), 2],
      [3, nothing, 2],
    )
    expect(gain(table, 0)).toBe(169)
  })

  it('[MUSIC-04] an answer that does not fit is refused, and can be given again', () => {
    for (const [theme, bad, good] of [
      ['songs', [song('', ' '), typed('Queen'), two('x')], song('Queen', '')],
      ['films', [song('Queen', 'x'), typed(' ')], typed('Rocky')],
    ] as const) {
      const table = started({ library: libraryOf(six(theme)), settings: music(theme) })
      until(table, 'question')
      for (const answer of bad) {
        give(table, 0, answer, 0)
        expect(view(table, 0).answer).toBeNull()
      }
      give(table, 0, (t) => ({ mode: 'two', choice: t.state.current!.deal!.choices.length - 1 }), 0)
      expect(view(table, 0).answer).toBeNull()
      give(table, 0, good, 0)
      expect(view(table, 0).answer).not.toBeNull()
      table.game.dispose()
    }
  })
})

describe('tracks', () => {
  it('[MUSIC-05] nothing tells which one is right before the reveal', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    const seen = new Set<string>()
    for (let i = 0; i < 40 && phase(table) !== 'reveal'; i++) {
      const phone = view(table, 0)
      const main = table.game.hostView()
      const told = JSON.stringify([phone, table.events.prepare.mock.lastCall])
      expect(told).not.toMatch(/deezer|900\d|"track"|t\/songs/)
      expect(phone.solution).toBeNull()
      expect(main.solution).toBeNull()
      expect(main.question?.choices).toBeUndefined()
      // The number of the track is for the main screen alone.
      expect(main.track).toMatchObject({ id: table.state.current!.id, from: 'deezer' })
      if (phone.question) expect(phone.question).toMatchObject({ song: true, choices: { length: 4 } })
      seen.add(phase(table))
      pass(table, 1)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['intro', 'reading', 'question']))
    until(table, 'reveal')
    const { question, solution } = view(table, 0)
    expect(question!.choices).toContain(solution!.answer)
    expect(solution!.answer).toMatch(/^\w+ – Chanson [A-F]$/)
  })

  it('[MUSIC-06] four different choices of the same theme, else no round', () => {
    const films = [...six('films'), track('films', 7, { answer: 'Rocky', deezer: 1 })]
    const short = [0, 1, 2].map((i) => track('few', i)).concat(track('few', 3, { answer: 'rocky' }))
    const library = libraryOf([...films, ...short])
    for (let i = 0; i < 30; i++) {
      const settings = music('films', { themes: ['films', 'few'], rounds: 2 })
      const table = started({ library, settings })
      expect(table.state.round!.theme).toBe('films')
      const { choices } = table.state.current!.deal!
      expect(new Set(choices).size).toBe(4)
      for (const choice of choices) expect(works).toContain(choice)
      expect(choices.filter((choice) => choice === labelOf(running(table)))).toHaveLength(1)
      table.game.dispose()
    }
    const alone = lobby({ library, settings: music('few') })
    alone.game.admin({ do: 'start' })
    expect(phase(alone)).toBe('lobby')
    expect(alone.game.hostView().startable).toBe(false)
    // With its own wrong choices, a track needs no other.
    const own = [track('few', 0, { wrong: ['Jaws', 'Psycho', 'Heat'] })]
    const table = started({ library: libraryOf(own), settings: music('few') })
    expect(table.state.current!.deal!.choices.toSorted()).toEqual(['Heat', 'Jaws', 'Psycho', 'Rocky'])
  })

  it('[MUSIC-07] the question waits for the music', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    table.playsMusic = false
    until(table, 'loading')
    const { id } = table.state.current!
    table.game.markReady(table.ids[0]!, id)
    pass(table, 5)
    expect(phase(table)).toBe('loading')
    // Another question than the one that is waited for.
    table.game.markTrack(id + 1, true)
    expect(phase(table)).toBe('loading')
    table.game.markTrack(id, true)
    expect(phase(table)).toBe('reading')

    const { key } = table.state.current!
    until(table, 'reveal')
    until(table, 'loading')
    const { key: second, id: now } = table.state.current!
    expect(second).not.toBe(key)
    table.game.markTrack(id, false)
    expect(table.state.current!.key).toBe(second)
    // Loaded early, then the main screen is opened again.
    table.game.markTrack(now, true)
    until(table, 'reveal')
    table.game.markTrack(table.state.current!.id, true)
    table.game.forgetTrack()
    until(table, 'loading')
    pass(table, 5)
    expect(phase(table)).toBe('loading')
  })

  it('[MUSIC-08] a track that cannot be played is replaced, then the round ends', () => {
    const table = started({
      nicks: ['Ana', 'Bob', 'Cleo', 'Dan'],
      teams: { Reds: [0, 1], Blues: [2, 3] },
      library: libraryOf([...six('songs'), ...six('films')]),
      settings: music('songs', { themes: ['songs', 'films'], rounds: 2, actions: true }),
    })
    ask(table, [0, rightChoice, 2], [2, rightChoice, 3])
    const before = everyone(table, score)
    expect(table.game.buy(table.ids[0]!, { do: 'double', price: 50 })).toBeNull()
    table.playsMusic = false
    const { theme } = table.state.round!
    const refused = new Set<string>()
    const refuse = () => {
      refused.add(table.state.current!.key)
      table.game.markTrack(table.state.current!.id, false)
    }
    // Known as early as the reveal.
    refuse()
    expect(phase(table)).toBe('reveal')
    until(table, 'loading')
    expect(refused).not.toContain(table.state.current!.key)
    expect(running(table).theme).toBe(theme)
    expect(table.state.bought).toMatchObject([{ team: teamId(table, 'Reds'), do: 'double' }])
    refuse()
    expect(phase(table)).toBe('loading')
    refuse()
    expect(refused.size).toBe(3)
    expect(phase(table)).toBe('ranking')
    expect(everyone(table, score)).toEqual(before)
    expect(table.game.hostView().themeChoice!.options).not.toContain(theme)

    // The next round starts anew, and goes on with the tracks that are left.
    table.playsMusic = true
    until(table, 'question')
    const { index } = table.state.round!
    table.game.admin({ do: 'next' })
    expect(phase(table)).toBe('reveal')
    expect(table.state.round!.index).toBe(index)
  })

  it('[MUSIC-08] two failures, twice, do not end the round', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    for (let i = 0; i < 2; i++) {
      table.playsMusic = false
      until(table, 'loading')
      for (let n = 0; n < 2; n++) table.game.markTrack(table.state.current!.id, false)
      expect(phase(table)).toBe('loading')
      table.playsMusic = true
      ask(table, [0, rightChoice, 2])
      expect(score(table, 0)).toBe(150 * (i + 1))
    }
  })

  it('[MUSIC-36] in a mixed round, a track of another theme when its own has none left', () => {
    const rest = six('films').map((one) => ({ ...one, wrong: ['A', 'B', 'C'] }))
    const alone = { ...track('songs', 0), wrong: ['A', 'B', 'C'] }
    let seen = 0
    for (let i = 0; i < 40; i++) {
      const table = started({ library: libraryOf([alone, ...rest]), settings: music('songs', { themes: ['songs', 'films'], mixed: true, questions: { music: 3 } }) })
      table.playsMusic = false
      until(table, 'loading')
      const { round } = table.state
      if (running(table).theme === 'songs') {
        seen++
        const { length } = round!.keys
        table.game.markTrack(table.state.current!.id, false)
        expect(running(table).theme).toBe('films')
        expect(round!.keys).toHaveLength(length)
      }
      table.game.dispose()
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('[MUSIC-08] the last track left is not replaced', () => {
    const library = libraryOf(six('songs').slice(0, 4))
    const table = started({ library, settings: music('songs') })
    table.playsMusic = false
    table.game.markTrack(table.state.current!.id, false)
    until(table, 'loading')
    expect(table.state.round!.keys).toHaveLength(3)
    table.playsMusic = true
    for (let i = 0; i < 3; i++) ask(table, [0, rightChoice, 2])
    expect(score(table, 0)).toBe(450)
    until(table, 'podium')
  })

  it('[MUSIC-09] a silent main screen pauses the game, which resumes alone', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    table.playsMusic = false
    until(table, 'loading')
    pass(table, 9.5)
    expect(table.state.paused).toBeNull()
    pass(table, 1)
    expect(table.game.hostView().paused).toEqual({ resumeAt: null, auto: true, music: true })
    expect(view(table, 0).paused).toMatchObject({ music: true })
    // Resumed by hand, without the music: it waits again.
    table.game.admin({ do: 'resume' })
    expect(table.state.paused).toBeNull()
    pass(table, 10.5)
    expect(table.state.paused).toMatchObject({ music: true })
    table.game.markTrack(table.state.current!.id, true)
    expect(table.state.paused).toBeNull()
    pass(table, 3.5)
    expect(phase(table)).toBe('reading')
  })

  it('[MUSIC-09] a track that cannot be played ends the pause too', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    table.playsMusic = false
    until(table, 'loading')
    pass(table, 10.5)
    expect(table.state.paused).toMatchObject({ music: true })
    const { key } = table.state.current!
    table.game.markTrack(table.state.current!.id, false)
    expect(table.state.paused).toBeNull()
    expect(phase(table)).toBe('loading')
    expect(table.state.current!.key).not.toBe(key)
  })

  it('[MUSIC-09] a pause of the admin is not ended by the music', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    table.playsMusic = false
    until(table, 'loading')
    table.game.admin({ do: 'pause' })
    table.game.markTrack(table.state.current!.id, true)
    expect(table.state.paused).not.toBeNull()
    table.game.admin({ do: 'resume' })
    until(table, 'reading')
  })

  it('[MUSIC-27] "Next" gives up a track that loads, which is not a failure', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    table.playsMusic = false
    until(table, 'loading')
    const seen = new Set([table.state.current!.key])
    for (let i = 0; i < 4; i++) {
      table.game.admin({ do: 'next' })
      expect(phase(table)).toBe('loading')
      seen.add(table.state.current!.key)
    }
    expect(seen.size).toBe(5)
  })

  it('[MUSIC-30] a title held by several sources is played once, from a file', () => {
    const online = [
      track('video-games', 0, { answer: 'The Elder Scrolls V: Skyrim', accept: ['Skyrim'] }),
      track('video-games', 1, { answer: 'Halo' }),
      track('video-games', 2, { answer: 'Portal' }),
      track('video-games', 3, { answer: 'Doom' }),
      track('video-games', 4, { answer: 'Journey' }),
    ]
    const { deezer: _, ...portal } = track('video-games', 9, { answer: 'Portal' })
    const library = libraryOf([...online, { ...portal, media: 'portal.mp3' }])
    for (let i = 0; i < 30; i++) {
      const settings = music('video-games', { ownMusic: true, rounds: 2 })
      const table = lobby({ library, settings })
      table.game.setTracks(['games/Skyrim.mp3', 'games/Halo.mp3'])
      table.game.admin({ do: 'start' })
      const played: string[] = []
      browse(table, () => {
        if (phase(table) !== 'question' || played.includes(table.state.current!.key)) return
        const { key, deal } = table.state.current!
        played.push(key)
        const names = deal!.choices.filter((choice) => /Skyrim/.test(choice))
        expect(names.length).toBeLessThan(2)
        expect(new Set(deal!.choices).size).toBe(4)
      })
      expect(played.toSorted()).toEqual([
        'local/games/Halo.mp3',
        'local/games/Skyrim.mp3',
        't/video-games-3',
        't/video-games-4',
        't/video-games-9',
      ])
    }
    const few = lobby({
      library: libraryOf(online.slice(0, 3)),
      settings: music('video-games', { ownMusic: true }),
    })
    few.game.setTracks(['games/Skyrim.mp3'])
    expect(few.game.hostView().startable).toBe(false)
  })

  it('[MUSIC-30] a song held under another name of its artist', () => {
    const named = (n: number) => ({ artist: bands[n]!, answer: `Chanson ${'ABCD'[n]}` })
    const online = [0, 1, 2, 3].map((n) => track('music', n, named(n)))
    const abba = { artist: 'The Artists', acceptArtist: ['Abba'], answer: 'Waterloo' }
    const table = lobby({
      library: libraryOf([track('music', 9, abba), ...online]),
      settings: music('music', { ownMusic: true, rounds: 2 }),
    })
    table.game.setTracks(['Abba - Waterloo.mp3'])
    table.game.admin({ do: 'start' })
    browse(table, () => {
      if (phase(table) !== 'question' || !table.state.current!.key.endsWith('Waterloo.mp3')) return
      give(table, 0, song('The Artists', 'Waterloo'), 0)
    })
    expect(score(table, 0)).toBe(225)
    expect(table.state.used.filter((key) => /Waterloo|music-9/.test(key))).toEqual([
      'local/Abba - Waterloo.mp3',
    ])
  })

  it('[MUSIC-32] a track loaded during the reveal, then the sound switched off', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    until(table, 'reveal')
    table.playsMusic = false
    until(table, 'loading')
    table.game.markTrack(table.state.current!.id, true)
    until(table, 'reveal')
    // Too early: only the word said while the question loads counts.
    table.game.markTrack(table.state.current!.id, true)
    until(table, 'loading')
    pass(table, 10.5)
    expect(table.state.paused).toMatchObject({ music: true })
  })

  it('[MUSIC-32] the main screen loses the music in the middle of a question', () => {
    const table = started({ library: libraryOf(six('songs')), settings: music('songs') })
    until(table, 'question')
    table.playsMusic = false
    const { id } = table.state.current!
    table.game.markTrack(id - 1, false)
    expect(table.state.paused).toBeNull()
    table.game.markTrack(id, false)
    expect(table.state.paused).toMatchObject({ music: true, resumeAt: null })
    pass(table, 60)
    expect(phase(table)).toBe('question')
    table.game.markTrack(id, true)
    pass(table, 3.5)
    expect(table.state.paused).toBeNull()
    expect(table.state.current!.id).toBe(id)
  })

  it('[MUSIC-10] no start without the folder, whatever else could be played', () => {
    const settings = { kinds: ['risk' as const, 'music' as const], ownMusic: true }
    const table = lobby({ settings })
    expect(table.game.hostView().startable).toBe(false)
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('lobby')
    table.game.setTracks(['Queen - Innuendo.mp3'])
    expect(table.game.hostView().startable).toBe(true)
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('intro')
  })

  it('[MUSIC-10] the folder of the admin survives a restart', () => {
    const files = works.map((name) => `Music/films/${name}.mp3`)
    const library = libraryOf([])
    const table = lobby({ library, settings: music('screen', { ownMusic: true }) })
    expect(table.game.hostView().startable).toBe(false)
    table.game.admin({ do: 'start' })
    expect(phase(table)).toBe('lobby')
    expect(table.game.setTracks([...files, 'Music/cover.jpg'])).toEqual({
      themes: { screen: 6 },
      ignored: 1,
    })
    expect(table.game.hostView().startable).toBe(true)
    table.game.admin({ do: 'start' })
    expect(table.game.setTracks([])).toBeNull()
    ask(table, [0, rightChoice, 2])
    until(table, 'question')
    const { ref } = table.game.hostView().track!
    expect(files).toContain(ref)
    // Nothing about these files is kept for the owner of the server.
    expect(table.events.asked).not.toHaveBeenCalled()

    table.game.dispose()
    const state = JSON.parse(JSON.stringify(table.state)) as typeof table.state
    const game = new Game(state, library, table.game['rules'], table.events)
    game.restore()
    expect(state.paused).not.toBeNull()
    expect(game.playerView(table.ids[0]!)!.me.score).toBe(150)
    expect(game.hostView().track).toMatchObject({ from: 'local', ref: expect.stringMatching(/films/) })
    expect(files).toContain(game.hostView().track!.ref)
    game.dispose()
  })
})

describe('names of files', () => {
  it.each([
    ['Queen - Bohemian Rhapsody.mp3', { theme: 'music', artist: 'Queen', answer: 'Bohemian Rhapsody' }],
    ['x/01 - Queen - Innuendo.flac', { theme: 'music', artist: 'Queen', answer: 'Innuendo' }],
    ['x/01. Queen – Innuendo (Remastered 2011) [Live].ogg', { theme: 'music', artist: 'Queen', answer: 'Innuendo' }],
    ['Nena - 99 Luftballons.mp3', { theme: 'music', artist: 'Nena', answer: '99 Luftballons' }],
    ['Jay-Z - 99 Problems.mp3', { theme: 'music', artist: 'Jay-Z', answer: '99 Problems' }],
    ['A - B - C.mp3', { theme: 'music', artist: 'A', answer: 'B - C' }],
    ['Daft_Punk_-_One_More_Time.MP3', { theme: 'music', artist: 'Daft Punk', answer: 'One More Time' }],
    ['Musique/Années 80/Images - Les démons de minuit.mp3', { theme: 'music', artist: 'Images', answer: 'Les démons de minuit' }],
    ['Music/films/Rocky.mp3', { theme: 'screen', answer: 'Rocky' }],
    ['Music/Séries/vieilles/Dallas - Générique.mp3', { theme: 'screen', answer: 'Dallas' }],
    ['Music/Movies/Jaws - Main Title.m4a', { theme: 'screen', answer: 'Jaws' }],
    ['Jeux vidéo/Halo - Theme.wav', { theme: 'video-games', answer: 'Halo' }],
    ['games/Halo.opus', { theme: 'video-games', answer: 'Halo' }],
    ['hymnes/France - La Marseillaise.oga', { theme: 'geography', answer: 'France' }],
    ['Anthems/Wales.aac', { theme: 'geography', answer: 'Wales' }],
    ['films/chansons/Queen - Flash.mp3', { theme: 'music', artist: 'Queen', answer: 'Flash' }],
    ['Queen.mp3', null],
    ['Queen - .mp3', null],
    ['films/cover.jpg', null],
    ['films/.hidden.mp3', null],
  ])('[MUSIC-11] %s', (path, expected) => {
    expect(readTrack(path)).toEqual(expected)
  })
})

describe('music on the server', () => {
  const write = (root: string, files: Record<string, string>) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), text)
    }
  }
  const temporary = () => mkdtempSync(join(tmpdir(), 'music-'))
  const themes = JSON.stringify(
    ['music', 'screen'].map((id) => ({ id, fr: id, en: id })),
  )
  const audio = (id: string, over: object) => ({
    id,
    type: 'audio',
    theme: 'screen',
    difficulty: 1,
    text: 'T',
    answer: 'Rocky',
    status: 'unverified',
    ...over,
  })

  it('[MUSIC-12] a folder of files is a pack of its own', () => {
    const [packs, folder] = [temporary(), temporary()]
    write(packs, { 'themes.json': themes })
    write(folder, { 'films/Rocky.mp3': '', 'Queen - Innuendo.mp3': '', 'README.md': '', 'x.jpg': '' })
    const { library, problems } = loadLibrary([packs], folder)
    expect(problems).toEqual(['my-music: 1 files left out, for example x.jpg'])
    for (const lang of ['fr', 'en']) {
      const questions = library.packs[0]!.questions[lang]!
      expect(questions.map(({ theme }) => theme)).toEqual(['music', 'screen'])
      const files = questions.map(({ key }) => library.file(lang, key))
      expect(files).toEqual([join(folder, 'Queen - Innuendo.mp3'), join(folder, 'films/Rocky.mp3')])
    }
    const [fr, en] = ['fr', 'en'].map((lang) => library.packs[0]!.questions[lang]![0]!.text)
    expect(fr).not.toBe(en)
    // Whatever the difficulty of the game.
    const settings = { ...lobby().state.settings, packs: ['my-music'], themes: ['screen'] }
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      expect(library.available({ ...settings, difficulty }, 'music', new Set())).toHaveLength(1)
    }
    expect(loadLibrary([packs], join(folder, 'missing'))).toMatchObject({ problems: [] })
  })

  it('[MUSIC-12] a pack with its media folder, and what it refuses', () => {
    const packs = temporary()
    write(packs, {
      'themes.json': themes,
      'secret.mp3': '',
      'mine/pack.json': '{"title":"T","author":"A","licence":"0BSD"}',
      'mine/media/rocky.mp3': '',
      'mine/questions.fr.json': JSON.stringify({
        questions: [
          audio('good', { media: 'rocky.mp3', start: 12 }),
          audio('online', { deezer: 12 }),
          audio('missing', { media: 'jaws.mp3' }),
          audio('outside', { media: '../../secret.mp3' }),
          audio('hidden', { media: '..' }),
          audio('both', { media: 'rocky.mp3', deezer: 12 }),
          audio('none', {}),
        ],
      }),
    })
    const { library, problems } = loadLibrary([packs])
    const keys = library.packs[0]!.questions['fr']!.map(({ key }) => key)
    expect(keys).toEqual(['mine/good', 'mine/online'])
    expect(problems).toHaveLength(5)
    expect(library.file('fr', 'mine/good')).toBe(join(packs, 'mine/media/rocky.mp3'))
    expect(library.file('fr', 'mine/online')).toBeNull()
  })

  it('[MUSIC-21] the online pack of the repository has full rounds, without any file', () => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const pack = library.packs.find(({ name }) => name === 'deezer')!
    for (const lang of ['fr', 'en']) {
      const tracks = pack.questions[lang] as AudioQuestion[]
      expect(new Set(tracks.map(({ deezer }) => deezer)).size).toBe(tracks.length)
      expect(JSON.stringify(tracks)).not.toMatch(/https?:|\.mp3/)
      for (const theme of ['music', 'screen', 'video-games']) {
        const normal = tracks.filter((entry) => entry.theme === theme && entry.difficulty <= 3)
        expect(normal.length, `${lang} ${theme}`).toBeGreaterThanOrEqual(10)
        expect(normal.every(({ artist }) => !!artist === (theme === 'music'))).toBe(true)
      }
    }
  })
})

describe('tools', () => {
  const temporary = () => mkdtempSync(join(tmpdir(), 'music-'))
  const skyrim = {
    ...track('video-games', 0, { answer: 'The Elder Scrolls V: Skyrim', accept: ['Skyrim'] }),
  }
  const file = 'games/The Elder Scrolls V Skyrim - Dragonborn.mp3'

  it('[MUSIC-23] a file has the other names that a pack knows', () => {
    const [packs, folder] = [temporary(), temporary()]
    const { key: _, ...entry } = skyrim
    mkdirSync(join(packs, 'mine'))
    mkdirSync(join(folder, 'games'))
    writeFileSync(join(folder, file), '')
    writeFileSync(join(packs, 'themes.json'), '[{"id":"video-games","fr":"J","en":"G"}]')
    writeFileSync(join(packs, 'mine/pack.json'), '{"title":"T","author":"A","licence":"0BSD"}')
    const questions = [{ ...entry, id: 'a', status: 'unverified' }]
    writeFileSync(join(packs, 'mine/questions.fr.json'), JSON.stringify({ questions }))
    const { library, problems } = loadLibrary([packs], folder)
    expect(problems).toEqual([])
    const wrong = ['A', 'B', 'C']
    library.packs.find(({ name }) => name === 'my-music')!.questions['fr']!.forEach((one) =>
      Object.assign(one, { wrong }),
    )
    const server = started({ library, settings: music('video-games', { packs: ['my-music'] }) })
    expect(server.state.current!.key).toBe(`my-music/${file}`)
    ask(server, [0, typed('Skyrim'), 2])
    expect(gain(server, 0)).toBe(225)

    const table = lobby({ library, settings: music('video-games', { packs: [], ownMusic: true }) })
    const others = ['Halo', 'Portal', 'Celeste'].map((name) => `games/${name}.mp3`)
    table.game.setTracks([file, ...others])
    table.game.admin({ do: 'start' })
    for (let i = 0; i < 4; i++) {
      until(table, 'question')
      const own = table.state.current!.key === `local/${file}`
      ask(table, [0, own ? typed('Skyrim') : nothing, 2])
      expect(gain(table, 0)).toBe(own ? 225 : 0)
    }
    expect(score(table, 0)).toBe(225)
  })

  const list = `
[songs]
1 | fr en | Queen | Innuendo
2 | fr | IAM | Taxi
[works]
1 | screen | Les Dents de la mer | Jaws | John Williams | Main Title (Theme from "Jaws") | Jaws
2 | screen | La Chèvre | - | Vladimir Cosma | La Cabra
`
  it('[MUSIC-24] only takes the recording that was asked for', () => {
    const found = (id: number, name: string, title: string, rank = 1, preview = 'x') => ({
      id,
      title,
      preview,
      rank,
      artist: { name },
    })
    const [queen, iam, jaws, goat] = readList(list) as [Wanted, Wanted, Wanted, Wanted]
    expect(
      choose(queen, [
        found(1, 'Queen Tribute Band', 'Innuendo', 90),
        found(2, 'Queen', 'Innuendo (Live)', 90),
        found(3, 'Queen', 'Innuendo - Remix', 90),
        found(4, 'Queen', 'Innuendo', 90, ''),
        found(5, 'Queen', 'Innuendo (Remastered 2011)', 5),
        found(6, 'Queen', 'Innuendo', 8),
      ])?.id,
    ).toBe(6)
    expect(choose(iam, [found(1, 'iam marsudiyono', 'Taxi')])).toBeUndefined()
    expect(
      choose(jaws, [
        found(1, 'John Williams', 'Main Title "Somewhere in My Memory" (From "Home Alone")', 9),
        found(2, 'John Williams & Orchestra', 'Main Title (Theme From "Jaws")'),
      ])?.id,
    ).toBe(2)
    expect(jaws.answer).toEqual({ fr: 'Les Dents de la mer', en: 'Jaws' })
    expect(goat.answer).toEqual({ fr: 'La Chèvre' })
  })

  it('[MUSIC-24] writes a pack that the server accepts', async () => {
    const download = async (url: string) => {
      const asked = new URL(url).searchParams.get('q')!
      const data = asked.includes('Goldman')
        ? [{ id: 7, title: 'Envole-moi', preview: 'x', rank: 1, artist: { name: 'Jean-Jacques Goldman' } }]
        : asked.includes('Rocky') || asked.includes('Gonna Fly Now')
          ? [{ id: 8, title: 'Gonna Fly Now', preview: 'x', rank: 1, artist: { name: 'Bill Conti' } }]
          : []
      return JSON.stringify({ data })
    }
    const named = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { fr, en } = await deezer.load(download)
    expect(named.mock.calls.flat()).toContain('  not found: Queen - Bohemian Rhapsody')
    named.mockRestore()
    expect(fr!.map(({ deezer }) => deezer)).toEqual([7, 8])
    expect(en!.map(({ deezer }) => deezer)).toEqual([8])
    expect(fr![0]).toMatchObject({ artist: 'Jean-Jacques Goldman', answer: 'Envole-moi', theme: 'music' })
    expect(fr![1]).toMatchObject({ answer: 'Rocky', explanation: 'Gonna Fly Now, Bill Conti' })
    for (const draft of [...fr!, ...en!]) expect(questionFault(draft)).toBeUndefined()
  })

  it('[MUSIC-25] cuts what a library holds', async () => {
    const out = temporary()
    const library: Record<string, Tags | null> = {
      '/m/1.flac': { artists: ['Queen'], title: 'Innuendo (Remastered)', length: 390 },
      '/m/2.flac': { artists: ['Queen'], title: 'Innuendo (Live)', length: 390 },
      '/m/IAM - Taxi.mp3': { artists: [], title: '', length: 50 },
      '/m/4.mp3': { artists: ['Orchestra', 'John Williams'], title: 'Main Title (Theme from "Jaws")', length: 200 },
      '/m/5.mp3': { artists: ['AC/DC'], title: 'Who: Made / Who?', length: 40 },
      '/m/6.mp3': null,
      '/m/unnamed.mp3': { artists: [], title: '', length: 100 },
    }
    const cut = vi.fn(async (_from: string, _start: number, to: string) => writeFileSync(to, ''))
    const go = (over = {}) =>
      prepare(Object.keys(library), async (path) => library[path]!, cut, {
        out,
        titles: readList(list),
        lang: 'fr',
        ...over,
      })
    const first = await go()
    expect(first).toMatchObject({ made: 3, there: 0, failed: [] })
    expect(first.missing.map(({ title }) => title)).toEqual(['La Cabra'])
    const made = Object.fromEntries(cut.mock.calls.map(([from, start, to]) => [from, [start, to]]))
    expect(made).toEqual({
      '/m/1.flac': [45, join(out, 'songs/Queen - Innuendo.mp3')],
      '/m/IAM - Taxi.mp3': [13, join(out, 'songs/IAM - Taxi.mp3')],
      '/m/4.mp3': [0, join(out, 'films/Les Dents de la mer - Main Title (Theme from Jaws).mp3')],
    })
    expect(await go()).toMatchObject({ made: 0, there: 3 })
    cut.mockClear()
    expect(await go({ all: true })).toMatchObject({ made: 2, there: 3 })
    const others = cut.mock.calls.map(([, start, to]) => [start, to.slice(out.length + 1)])
    expect(others.toSorted()).toEqual([
      [10, 'songs/AC DC - Who Made Who.mp3'],
      [45, 'songs/Queen - Innuendo (Live).mp3'],
    ])
    expect(readTrack('songs/AC DC - Who Made Who.mp3')).toEqual({
      theme: 'music',
      artist: 'AC DC',
      answer: 'Who Made Who',
    })
    cut.mockRejectedValue(new Error('unreadable'))
    expect(await go({ out: temporary() })).toMatchObject({ made: 0, failed: { length: 3 } })
  })

  it('[MUSIC-25] every title of the list keeps its name in that of its file', async () => {
    for (const lang of ['fr', 'en'] as const) {
      const wanted = titles().filter(({ answer }) => answer[lang])
      const cut = vi.fn(async () => {})
      const files = wanted.map((_, i) => String(i))
      const tagsOf = async (i: string) => {
        const { artist, title } = wanted[Number(i)]!
        return { artists: [artist], title, length: 200 }
      }
      const out = temporary()
      const report = await prepare(files, tagsOf, cut, { out, titles: wanted, lang })
      expect(report).toMatchObject({ made: wanted.length, missing: [] })
      const read = (cut.mock.calls as unknown as [string, number, string][]).map(([, , to]) =>
        readTrack(to.replace(`${out}/`, '')),
      )
      const same = (text: string) => normalise(text)
      for (const { theme, answer, artist, song } of wanted) {
        const found = read.find(
          (one) =>
            one?.theme === theme &&
            same(one.answer) === same(bare(answer[lang]!)) &&
            (!song || same(one.artist!) === same(artist)),
        )
        expect(found, `${artist} - ${answer[lang]}`).toBeDefined()
      }
    }
  })

  it('[MUSIC-26] keeps the anthems that are free', async () => {
    const [packs, cut] = [temporary(), vi.fn()]
    const out = join(packs, 'anthems')
    const row = (n: number, fr: string, en: string, file: string) => ({
      anthem: { value: `http://www.wikidata.org/entity/Q${n}` },
      fr: { value: fr },
      en: { value: en },
      titleFr: { value: `Hymne ${n}` },
      audio: { value: `http://commons.wikimedia.org/wiki/Special:FilePath/${file}` },
      links: { value: '360' },
    })
    const bindings = [
      row(1, 'Allemagne', 'Germany', 'German%20one.ogg'),
      row(1, 'Allemagne', 'Germany', 'German%20two.ogg'),
      row(2, 'Espagne', 'Spain', 'Spain.ogg'),
      row(3, 'Italie', 'Italy', 'Italy.ogg'),
      row(4, 'Norvège', 'Norway', 'Norway.ogg'),
    ]
    const page = (title: string, licence: string) => ({
      title: `File:${title}`,
      videoinfo: [
        {
          url: `https://example.org/${title}`,
          descriptionurl: `https://example.org/about/${title}`,
          extmetadata: {
            LicenseShortName: { value: licence },
            Artist: { value: '<a href="x">Navy &amp; Band</a><' },
          },
        },
      ],
    })
    const asked: string[] = []
    const download = async (url: string) => {
      asked.push(url)
      return JSON.stringify(
        url.includes('sparql')
          ? { results: { bindings } }
          : {
              query: {
                pages: [
                  page('German one.ogg', 'Public domain'),
                  page('Spain.ogg', 'CC BY-ND 4.0'),
                  page('Italy.ogg', 'CC BY-SA 3.0'),
                  page('Norway.ogg', 'CC0'),
                ],
              },
            },
      )
    }
    cut.mockImplementation(async (from: string, _: number, to: string) => {
      if (from.includes('Norway')) throw new Error('refused')
      writeFileSync(to, '')
    })
    const { made, left } = await anthems(out, download, cut)
    expect(made).toBe(2)
    expect(left).toEqual(['Spain: CC BY-ND 4.0', 'Norway: not downloaded'])
    expect(cut).toHaveBeenCalledTimes(3)
    expect(asked).toHaveLength(2)
    expect(readFileSync(join(out, 'CREDITS.txt'), 'utf8').split('\n')).toEqual([
      'Germany: Navy & Band, Public domain, excerpt of https://example.org/about/German one.ogg',
      'Italy: Navy & Band, CC BY-SA 3.0, excerpt of https://example.org/about/Italy.ogg',
      '',
    ])
    writeFileSync(join(packs, 'themes.json'), '[{"id":"geography","fr":"G","en":"G"}]')
    const { library, problems } = loadLibrary([packs])
    expect(problems).toEqual([])
    const answers = (lang: string) =>
      (library.packs[0]!.questions[lang] as AudioQuestion[]).map(({ answer }) => answer)
    expect([answers('fr'), answers('en')]).toEqual([
      ['Allemagne', 'Italie'],
      ['Germany', 'Italy'],
    ])
  })
})
