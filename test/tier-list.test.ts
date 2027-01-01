import { expect, it } from 'vitest'
import {
  canLeave,
  championOf,
  characterKinds,
  deal,
  fightOf,
  genres,
  isOn,
  pictureOf,
  place,
  rank,
  readOwn,
  resize,
  restore,
  setAside,
  settle,
  shift,
  sourceOf,
  subjectOf,
  swap,
  win,
  type Character,
  type Table,
} from '../shared/tier-list.ts'
import { allowedPicture } from '../shared/pictures.ts'
import list from '../web/src/lib/characters.json' with { type: 'json' }

const names = Array.from({ length: 13 }, (_, i) => `c${i}`)
const characters = list as Character[]

it('[DEBATE-02] a card goes from the pile to a tier, from a tier to another one, or aside', () => {
  const table = rank(rank(deal('tiers', names), 0), 0)
  expect(table.tiers[0]).toEqual(['c0', 'c1'])
  expect(table.pile[0]).toBe('c2')
  const moved = rank(table, 4, 'c0')
  expect(moved.tiers).toEqual([['c1'], [], [], [], ['c0']])
  expect(moved.pile).toEqual(table.pile)
  expect(rank(moved, 4, 'c0')).toBe(moved)
  expect(setAside(moved, 'c0').tiers.flat()).toEqual(['c1'])
  expect(setAside(moved).pile[0]).toBe('c3')
  // Somebody from the reserve comes last, while there is anybody.
  const short = setAside(deal('tiers', names, 12))
  expect([short.pile.at(-1), short.pile.length, short.reserve]).toEqual(['c12', 12, []])
  expect(setAside(short).pile).toHaveLength(11)
  const empty = deal('tiers', [])
  expect(rank(empty, 0)).toBe(empty)
  expect(setAside(empty)).toBe(empty)
})

it('[DEBATE-03] ten places filled blindly, and two swaps', () => {
  let table = deal('blind', names)
  for (let i = 0; i < 9; i++) table = place(table, i)
  expect(place(table, 0)).toBe(table)
  // To a free place too.
  table = swap(table, 0, 9)
  expect([table.places[0], table.places[9]]).toEqual([null, 'c0'])
  expect(swap(table, 0, 1)).toBe(table)
  table = swap(table, 1, 2)
  expect(table.places.slice(1, 3)).toEqual(['c2', 'c1'])
  expect(swap(table, 1, 2)).toBe(table)
  expect(place(table, 0).places).not.toContain(null)
})

/** The left one always wins. */
function playOut(table: Table) {
  const fights: string[][] = []
  for (let fight = fightOf(table); fight; fight = fightOf(table)) {
    fights.push(fight.names)
    table = win(table, 0)
  }
  return { table, fights }
}

it('[DEBATE-04] a tournament: the winners meet the winners, until the champion', () => {
  const start = deal('duel', names, 8)
  expect(start.reserve).toEqual(names.slice(8))
  // The second one wins the first fight.
  const { table, fights } = playOut(win(start, 1))
  expect(fights).toEqual([['c2', 'c3'], ['c4', 'c5'], ['c6', 'c7'], ['c1', 'c2'], ['c4', 'c6'], ['c1', 'c4']])
  expect(championOf(table)).toBe('c1')
  expect(win(table, 1)).toBe(table)
  expect(subjectOf(table)).toBeNull()

  const sizes = [13, 12, 2, 1].map((n) => deal('duel', names.slice(0, n), 8).rounds.map(({ length }) => length))
  expect(sizes).toEqual([[8, 4, 2, 1], [8, 4, 2, 1], [2, 1], [1]])
  expect(championOf(deal('duel', ['a'], 8))).toBe('a')
  const nobody = deal('duel', [], 8)
  expect([championOf(nobody), fightOf(nobody), win(nobody, 0)]).toEqual([null, null, nobody])
})

it('[TIER-01] the order inside a tier', () => {
  let table = deal('tiers', names)
  for (const tier of [0, 0, 0, 1]) table = rank(table, tier)
  table = rank(table, 0, 'c2', 'c0')
  expect(table.tiers[0]).toEqual(['c2', 'c0', 'c1'])
  table = rank(table, 0, 'c2', 'c1')
  expect(table.tiers[0]).toEqual(['c0', 'c2', 'c1'])
  expect(rank(table, 0, 'c2', 'c1')).toBe(table)
  expect(rank(table, 0, 'c2', 'c2')).toBe(table)
  // Its own tier alone is no place; its end is one.
  expect(rank(table, 0, 'c0')).toBe(table)
  expect(rank(table, 0, 'c0', null).tiers[0]).toEqual(['c2', 'c1', 'c0'])
  expect(rank(table, 0, 'c1', null)).toBe(table)
  expect(rank(table, 0, 'c3', 'c2').tiers.slice(0, 2)).toEqual([['c0', 'c3', 'c2', 'c1'], []])
  expect(shift(table, 'c2', 1).tiers[0]).toEqual(['c0', 'c1', 'c2'])
  expect(shift(table, 'c2', -1).tiers[0]).toEqual(['c2', 'c0', 'c1'])
  expect(shift(table, 'c0', -1)).toBe(table)
  expect(shift(table, 'c1', 1)).toBe(table)
  expect(shift(table, 'c9', 1)).toBe(table)
})

it('[TIER-02] another number of characters to sort keeps what is ranked', () => {
  const thirty = Array.from({ length: 30 }, (_, i) => `d${i}`)
  let table = deal('tiers', thirty, 20)
  for (let i = 0; i < 5; i++) table = rank(table, i)
  const { tiers } = table
  const sizes = [20, 10, 30, 3, 0].map((count) => {
    table = resize(table, count)
    expect(table.tiers).toBe(tiers)
    expect(new Set([...tiers.flat(), ...table.pile, ...table.reserve]).size).toBe(30)
    return table.pile.length
  })
  expect(sizes).toEqual([15, 5, 25, 0, 25])
  expect(subjectOf(resize(table, 3))).toBeNull()
})

it('[TIER-03] who can be set aside in a tournament', () => {
  const start = deal('duel', names.slice(0, 5), 4)
  const replaced = setAside(start, 'c1')
  expect(replaced.rounds[0]).toEqual(['c0', 'c4', 'c2', 'c3'])
  expect(replaced.reserve).toEqual([])
  expect(setAside(replaced, 'c0')).toBe(replaced)
  const won = win(start, 1)
  expect([canLeave(won, 'c1'), canLeave(won, 'c2')]).toEqual([false, true])
  expect(setAside(won, 'c1')).toBe(won)
})

it('[TIER-04] the percentages of a fight, when there were votes', () => {
  const table = win(win(deal('duel', names, 4), 0, [3, 1]), 1)
  expect(table.shares).toEqual([[75, 25, null, null], [null, null], [null]])
  expect(settle(deal('duel', names, 4), 1, [1, 2]).shares[0]).toEqual([33, 67, null, null])
  expect(win(deal('duel', names, 4), 0, [0, 0]).shares.flat()).not.toContain(0)
})

it('[DEBATE-08] what a browser kept follows the list, and what makes no sense is left out', () => {
  const table = rank(rank(deal('tiers', names), 1), 2)
  const known = new Set(names)
  expect(restore(JSON.parse(JSON.stringify(table)), known)).toEqual(table)
  known.delete('c0')
  known.delete('c5')
  const after = restore(table, known)!
  expect(after.tiers.flat()).toEqual(['c1'])
  expect(after.pile).toHaveLength(10)
  const tournament = win(deal('duel', names.slice(6), 4), 1, [1, 1])
  expect(restore(JSON.parse(JSON.stringify(tournament)), known)).toEqual(tournament)
  expect(restore(tournament, new Set([...known].filter((name) => name !== 'c7')))).toBeNull()
  expect(restore({ ...tournament, rounds: tournament.rounds.slice(1) }, known)).toBeNull()
  expect(restore({ ...tournament, rounds: [...tournament.rounds, []] }, known)).toBeNull()
  const { rounds: full, shares: all } = tournament
  expect(restore({ ...tournament, rounds: full.slice(0, -1), shares: all.slice(0, -1) }, known)).toBeNull()
  // Kept by the debate, as this page was called: neither a reserve nor rounds.
  const { mode: _, reserve, rounds, shares, ...old } = after
  for (const mode of ['tiers', 'blind'] as const) {
    const kept = restore({ ...old, mode, champion: null, wins: 0 }, known)
    expect(kept).toEqual({ ...old, mode, reserve, rounds, shares })
  }
  expect(restore({ ...old, mode: 'duel', champion: 'c1', wins: 2 }, known)).toBeNull()
  for (const wrong of [null, undefined, 1, {}, { ...table, tiers: [[]] }, { ...table, pile: 'c1' }]) {
    expect(restore(wrong, known)).toBeNull()
  }
  for (const wrong of [{ ...table, tiers: 'abcde' }, { ...table, places: 'abcdefghij' }]) {
    expect(restore(wrong, known)).toBeNull()
  }
})

it('[DEBATE-07] the characters of whoever plays: a name, a work or not, never twice', () => {
  expect(readOwn('Kratos | God of War\n\n  Link\nYoda | Star Wars\nLink | Zelda', ['Yoda'])).toEqual([
    { name: 'Kratos', work: 'God of War', kind: 'own' },
    { name: 'Link', work: '', kind: 'own' },
  ])
})

it('[DEBATE-10] the list: unique names, enough of each kind, pictures of Wikimedia only', () => {
  expect(new Set(characters.map(({ name }) => name)).size).toBe(characters.length)
  for (const kind of characterKinds) {
    expect(characters.filter((card) => card.kind === kind).length, kind).toBeGreaterThan(9)
  }
  expect(characters.filter(({ kind }) => !characterKinds.some((one) => one === kind))).toEqual([])
  for (const kind of characterKinds) {
    const own = characters.filter((card) => card.kind === kind)
    expect(genres[kind].length, kind).toBeGreaterThan(2)
    expect(own.filter(({ genre }) => !genres[kind].some((one) => one === genre)).map(({ name }) => name)).toEqual([])
    for (const genre of genres[kind]) {
      expect(own.filter((card) => card.genre === genre).length, `${kind}/${genre}`).toBeGreaterThan(1)
    }
  }
  expect(isOn(characters[0]!, ['film/scifi'])).toBe(false)
  expect(isOn(characters[0]!, ['film/comedy', 'game/scifi'])).toBe(true)
  expect(isOn({ name: 'Kratos', work: '', kind: 'own' }, ['film/scifi'])).toBe(true)
  const pictures = characters.filter(({ image }) => image)
  expect(pictures.length).toBeGreaterThan(characters.length / 2)
  const address = /^(?:commons|en|fr)\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/[^/?#]+(?:\/\d+px-[^/?#]+)?$/
  expect(pictures.filter(({ image }) => !address.test(image!)).map(({ name }) => name)).toEqual([])
  expect(pictures.every((card) => allowedPicture(pictureOf(card)!))).toBe(true)
  const page = /^https:\/\/(?:commons\.wikimedia|en\.wikipedia|fr\.wikipedia)\.org\/wiki\/File:[^/]+\.\w+$/
  expect(pictures.filter((card) => !page.test(sourceOf(card)!)).map(({ name }) => name)).toEqual([])
  const reduced = { name: '', work: '', kind: 'own' as const, image: 'commons/thumb/a/ab/B.jpg/500px-B.jpg' }
  expect(pictureOf(reduced)).toBe('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/B.jpg/500px-B.jpg')
  expect(sourceOf(reduced)).toBe('https://commons.wikimedia.org/wiki/File:B.jpg')
  expect(sourceOf({ name: '', work: '', kind: 'own', image: 'en/a/ab/C.png' })).toBe(
    'https://en.wikipedia.org/wiki/File:C.png',
  )
})
