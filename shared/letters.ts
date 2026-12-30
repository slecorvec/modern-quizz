/** Letters, categories and check of the words of a "categories" round: docs/round-types.md. */

import { normalise } from './typed.ts'
import type { Lang } from './types.ts'

export const categories = [
  'firstname',
  'country',
  'city',
  'animal',
  'plant',
  'fruit',
  'food',
  'job',
  'sport',
  'instrument',
  'colour',
  'object',
  'clothing',
  'body',
  'brand',
  'person',
  'film',
  'music',
  'game',
  'character',
] as const
export type Category = (typeof categories)[number]

export const categoryNames: Record<Lang, Record<Category, string>> = {
  fr: {
    firstname: 'Prénom',
    country: 'Pays',
    city: 'Ville',
    animal: 'Animal',
    plant: 'Plante, arbre ou fleur',
    fruit: 'Fruit ou légume',
    food: 'Nourriture',
    job: 'Métier',
    sport: 'Sport',
    instrument: 'Instrument de musique',
    colour: 'Couleur',
    object: 'Objet',
    clothing: 'Vêtement ou accessoire',
    body: 'Partie du corps',
    brand: 'Marque',
    person: 'Personne célèbre',
    film: 'Film ou série',
    music: 'Chanteur ou groupe',
    game: 'Jeu vidéo',
    character: 'Personnage imaginaire',
  },
  en: {
    firstname: 'First name',
    country: 'Country',
    city: 'City',
    animal: 'Animal',
    plant: 'Plant, tree or flower',
    fruit: 'Fruit or vegetable',
    food: 'Food',
    job: 'Job',
    sport: 'Sport',
    instrument: 'Musical instrument',
    colour: 'Colour',
    object: 'Object',
    clothing: 'Clothes',
    body: 'Part of the body',
    brand: 'Brand',
    person: 'Famous person',
    film: 'Film or series',
    music: 'Singer or band',
    game: 'Video game',
    character: 'Made-up character',
  },
}

/** Chances of each letter: the ones that start many words come more often. Absent: never drawn. */
export const letterWeights: Record<Lang, Record<string, number>> = {
  fr: weights('ABCLMPRST', 'DEFGNV', 'HIJOU'),
  en: weights('BCLMPRST', 'ADFGHNW', 'EIJKOUV'),
}

function weights(...groups: [often: string, less: string, rare: string]): Record<string, number> {
  return Object.fromEntries(
    groups.flatMap((group, index) => [...group].map((letter) => [letter, 3 - index])),
  )
}

/** Categories asked with one letter, and the longest word a phone can send. */
export const perLetter = 5
export const longestWord = 40

/** Whether a word starts with the letter: accents, capitals and a leading article are ignored. */
export function fitsLetter(letter: string, word: string): boolean {
  const written = normalise(word)
  return written.length > 1 && written[0] === letter.toLowerCase() && !article.test(word.trim())
}

/** An article alone is no word; what may become one says nothing yet of the word to come. */
const article = /^(?:l['’]?|la|les?|une?|des|du|the|an?)$/i
const beginning = /^(?:l['’]?|la|les?|u|une?|de?|des|du|t|th|the|an?)$/i

/** For the phone, as the player types: is it already certain that the word does not fit? */
export const misfits = (letter: string, word: string): boolean =>
  /[\p{L}\p{N}]/u.test(word) &&
  !fitsLetter(letter, word) &&
  !beginning.test(word.trim()) &&
  normalise(word) !== letter.toLowerCase()
