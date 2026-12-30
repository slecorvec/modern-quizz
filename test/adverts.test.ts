import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadLibrary } from '../server/packs.ts'
import { readTrack } from '../shared/tracks.ts'
import type { AudioQuestion, Lang } from '../shared/types.ts'
import { browse, give, lobby, phase, score, typed, until, view } from './engine.ts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const packs = fileURLToPath(new URL('../packs', import.meta.url))
const brands = ['Zorvane', 'Miltrup', 'Quastel', 'Brindol', 'Fexamo', 'Lorpina']
const files = (names: string[]) => names.map((name) => `pubs/${name}.mp3`)

/** Adverts on the server, and nothing else. */
function libraryOf(names: string[]) {
  const folder = mkdtempSync(join(tmpdir(), 'adverts-'))
  for (const name of files(names)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true })
    writeFileSync(join(folder, name), '')
  }
  return loadLibrary([packs], folder).library
}
const settings = { kinds: ['music' as const], themes: ['adverts'], packs: ['my-music'], rounds: 1 }

it('[AD-01] the folder says that it is an advert, and the file its brand', () => {
  const read = { theme: 'adverts', answer: 'Zorvane' }
  for (const path of [
    'pubs/Zorvane.mp3',
    'Musique/Publicités/Années 80/Zorvane - Le slogan qui dure.ogg',
    'adverts/03 - Zorvane - A slogan - 1998.wav',
    'ADS/Zorvane (1998).m4a',
  ]) {
    expect(readTrack(path), path).toEqual(read)
  }
  expect(readTrack('pubs/--.mp3')).toBeNull()
})

it.each([
  ['fr', 'Quelle marque ?'],
  ['en', 'Which brand?'],
] as [Lang, string][])('[AD-02] a round of adverts, in %s', (lang, text) => {
  const library = libraryOf([...brands.slice(1), 'Zorvane - Un', 'Zorvane - Deux'])
  const table = lobby({ library, settings: { ...settings, lang } })
  table.game.admin({ do: 'start' })
  const played: string[] = []
  let accepted = 0
  browse(table, () => {
    if (!['reading', 'question'].includes(phase(table))) return
    const { key, deal } = table.state.current!
    const { answer } = table.game['find'](key) as AudioQuestion
    const { question } = view(table, 0)
    expect(question!.text).toBe(text)
    expect(JSON.stringify(view(table, 0))).not.toMatch(/pubs|\.mp3|"right"/)
    expect(new Set(deal!.choices).size).toBe(4)
    for (const choice of deal!.choices) expect(brands).toContain(choice)
    expect(deal!.choices).toContain(answer)
    if (phase(table) !== 'question') return
    played.push(answer)
    const before = score(table, 0)
    // The last letter but one is another one.
    give(table, 0, typed(`${answer.slice(0, -2)}x${answer.slice(-1)}`), 0)
    until(table, 'reveal')
    if (score(table, 0) > before) accepted++
  })
  expect(played.toSorted()).toEqual(brands.toSorted())
  expect(accepted).toBe(brands.length)
})

it('[AD-03] four different brands at least, on the server or in the folder of the admin', () => {
  const start = (names: string[], own: boolean) => {
    const library = libraryOf(own ? [] : names)
    const table = lobby({ library, settings: { ...settings, ownMusic: own } })
    if (own) expect(table.game.setTracks(files(names))).toEqual({ themes: { adverts: names.length }, ignored: 0 })
    table.game.admin({ do: 'start' })
    return phase(table)
  }
  const three = [...brands.slice(0, 3), 'Zorvane - Encore']
  expect(start(three, false)).toBe('lobby')
  expect(start(brands.slice(0, 4), true)).toBe('intro')
  expect(start(three, true)).toBe('lobby')
})

it('[AD-04] the repository ships no advert, and no sound', () => {
  const { library } = loadLibrary([packs])
  expect(library.themes.map(({ id }) => id)).toContain('adverts')
  const themes = library.packs.flatMap(({ questions }) => Object.values(questions).flat().map(({ theme }) => theme))
  expect(themes.length).toBeGreaterThan(1000)
  expect(themes).not.toContain('adverts')
  const root = fileURLToPath(new URL('..', import.meta.url))
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n')
  expect(tracked).toContain('my-music/README.md')
  expect(tracked.filter((path) => /\.(?:mp3|m4a|aac|og[ga]|opus|flac|wav|mp4|webm)$/i.test(path))).toEqual([])
})
