import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Library } from '../server/library.ts'
import { loadLibrary } from '../server/packs.ts'
import { labelOf } from '../shared/tracks.ts'
import type { AudioQuestion, Difficulty, Settings } from '../shared/types.ts'
import { browse, lobby, phase, started, type Table } from './engine.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const song = (id: string, artist: string, difficulty: number): AudioQuestion => ({
  type: 'audio',
  key: `t/${id}`,
  theme: 'music',
  difficulty,
  text: '?',
  artist,
  answer: `Chanson ${id}`,
  deezer: Number(id.charCodeAt(0)) * 100 + Number(id.slice(1)),
})
/** `everywhere`: also in the English questions. */
const libraryOf = (fr: AudioQuestion[], everywhere: AudioQuestion[] = []) =>
  new Library(
    [{ id: 'music', fr: 'music', en: 'music' }],
    [
      {
        name: 't',
        title: 'T',
        author: 'A',
        licence: '0BSD',
        questions: { fr: [...fr, ...everywhere], en: everywhere },
      },
    ],
  )
const music: Partial<Settings> = { kinds: ['music'], themes: ['music'], rounds: 1 }

/** Each question played, with its wrong choices as titles, in order. */
function play(table: Table) {
  const seen: { key: string; right: string; wrong: string[] }[] = []
  browse(table, () => {
    if (phase(table) !== 'question') return
    const { key, deal } = table.state.current!
    if (seen.at(-1)?.key === key) return
    const right = labelOf(table.game['find'](key) as AudioQuestion)
    expect(new Set(deal!.choices).size).toBe(4)
    expect(deal!.choices).toContain(right)
    seen.push({ key, right, wrong: deal!.choices.filter((choice) => choice !== right) })
  })
  table.game.dispose()
  return seen
}

describe('wrong choices of the blind test', () => {
  it.each(['easy', 'normal', 'hard'] as const)('[MUSIC-33] nothing to eliminate, in %s', (difficulty) => {
    const { library } = loadLibrary([new URL('../packs', import.meta.url).pathname])
    const settings = { ...music, difficulty, packs: ['deezer'] }
    const stock = library.available(
      { ...settings, lang: 'fr' } as Settings,
      'music',
      new Set(),
    ).length
    for (let i = 0; i < 15; i++) {
      const played = new Set<string>()
      const shown = new Map<string, number>()
      const questions = play(lobby({ library, settings }))
      expect(questions).toHaveLength(10)
      for (const { right, wrong } of questions) {
        const artist = right.split(' – ')[0]!
        for (const label of wrong) {
          expect(played).not.toContain(label)
          // In hard, the one by the same artist comes even when it has been seen.
          const same = difficulty === 'hard' && label.startsWith(`${artist} – `)
          if (!same && shown.size + played.size + 4 < stock) expect(shown.get(label) ?? 0).toBe(0)
        }
        played.add(right)
        for (const label of [right, ...wrong]) shown.set(label, (shown.get(label) ?? 0) + 1)
      }
    }
  })

  // The right one is a0, by Alpha, at level 2 and only known in French.
  const local = [
    song('a0', 'Alpha', 2),
    song('a1', 'Alpha', 1),
    song('b0', 'Bravo', 2),
    song('b1', 'Bravo', 2),
    song('c0', 'Charlie', 3),
    song('c1', 'Charlie', 1),
  ]
  const known = ['d0', 'd1', 'e0', 'e1'].map((id) => song(id, id < 'e' ? 'Delta' : 'Echo', 2))
  /** How often each wrong choice comes, for that song. */
  function choices(difficulty: Difficulty, used: string[] = []) {
    const counts: Record<string, number> = {}
    // The level 3 to 5 of a hard game would leave most of them out.
    const all = [...local, ...known].map((one) => ({
      ...one,
      difficulty: one.difficulty + (difficulty === 'hard' ? 2 : 0),
    }))
    const table = started({
      library: libraryOf(all.slice(0, local.length), all.slice(local.length)),
      settings: { ...music, difficulty: difficulty === 'easy' ? 'normal' : difficulty },
    })
    table.state.settings.difficulty = difficulty
    table.state.used = ['t/a0', ...used]
    const right = table.game['find']('t/a0') as AudioQuestion
    for (let i = 0; i < 400; i++) {
      for (const label of table.game['trackChoices'](right)) {
        const id = label.slice(-2)
        counts[id] = (counts[id] ?? 0) + 1
      }
    }
    table.game.dispose()
    expect(counts['a0']).toBe(400)
    delete counts['a0']
    return counts
  }

  it('[MUSIC-34] any in easy, plausible in normal, one of the same artist in hard', () => {
    expect(Object.keys(choices('easy')).toSorted()).toEqual(
      ['a1', 'b0', 'b1', 'c0', 'c1', 'd0', 'd1', 'e0', 'e1'].toSorted(),
    )
    const normal = choices('normal')
    // The two of the same level, then one of those a level away.
    expect(normal).toMatchObject({ b0: 400, b1: 400 })
    expect(Object.keys(normal).toSorted()).toEqual(['a1', 'b0', 'b1', 'c0', 'c1'])
    expect(choices('hard')).toEqual({ a1: 400, b0: 400, b1: 400 })
    const without = choices('hard', ['t/a1'])
    expect(without).toMatchObject({ b0: 400, b1: 400 })
    expect(Object.keys(without).toSorted()).toEqual(['b0', 'b1', 'c0', 'c1'])
  })

  it('[MUSIC-35] too few left: other levels first, then what was played', () => {
    const four = ['a0', 'b0', 'c0', 'd0'].map((id) => song(id, `Band ${id[0]!.repeat(4)}`, 1))
    const far = ['e0', 'f0'].map((id) => song(id, `Band ${id[0]!.repeat(4)}`, 5))
    const others = far.map(labelOf)
    for (let i = 0; i < 30; i++) {
      const seen = play(lobby({ library: libraryOf([...four, ...far]), settings: music }))
      expect(seen).toHaveLength(4)
      const past = seen.map((_, n) => seen.slice(0, n).map(({ right }) => right))
      const from = (n: number, list: string[]) => seen[n]!.wrong.filter((one) => list.includes(one))
      expect([0, 1, 2, 3].map((n) => from(n, others).length)).toEqual([0, 1, 2, 2])
      expect([0, 1, 2, 3].map((n) => from(n, past[n]!).length)).toEqual([0, 0, 0, 1])

      const alone = play(lobby({ library: libraryOf(four), settings: music }))
      const before = alone.map(({ wrong }, n) => {
        const heard = alone.slice(0, n).map(({ right }) => right)
        return wrong.filter((one) => heard.includes(one)).length
      })
      expect(before).toEqual([0, 1, 2, 3])
    }
  })
})
