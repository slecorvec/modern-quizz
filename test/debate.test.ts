import { expect, it } from 'vitest'
import {
  characterKinds,
  deal,
  pictureOf,
  place,
  rank,
  readOwn,
  restore,
  setAside,
  sourceOf,
  swap,
  win,
  type Character,
} from '../shared/debate.ts'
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

it('[DEBATE-04] the winner of a duel meets the next character', () => {
  let table = win(win(deal('duel', names), true), true)
  expect([table.champion, table.wins, table.pile[0]]).toEqual(['c0', 2, 'c3'])
  table = win(table, false)
  expect([table.champion, table.wins, table.pile[0]]).toEqual(['c3', 1, 'c4'])
  const last = deal('duel', ['a'])
  expect(win(last, true)).toBe(last)
  const nobody = deal('duel', [])
  expect(nobody.champion).toBeNull()
  expect(win(nobody, false)).toBe(nobody)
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
  expect(restore(win(deal('duel', ['c0', 'c1']), true), known)).toBeNull()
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
