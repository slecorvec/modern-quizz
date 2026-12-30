import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Category } from '../shared/letters.ts'
import { normalise } from '../shared/typed.ts'
import type { Lang } from '../shared/types.ts'

/** The word lists of the "categories" round, and what counts as the same word. */

/** Where a surname alone is enough: "Hugo" for "Victor Hugo". */
const people: Category[] = ['person', 'music']
/** Where what follows a colon or a dash can be left out. */
const titles: Category[] = ['film', 'game']
/** From that many letters, one error is forgiven. */
const longEnough = 6

const digits = (text: string) => text.replace(/\P{N}+/gu, ' ').trim()
const roman = /^[ivxl]+$/

/** The word without the mark of its plural; both sides of a comparison go through it. */
function singular(word: string, lang: Lang): string {
  if (word.length < 4) return word
  if (lang === 'fr') return word.replace(/aux$/, 'al').replace(/[sx]$/, '')
  return word
    .replace(/ies$/, 'y')
    .replace(/(s|x|z|ch|sh)es$/, '$1')
    .replace(/([^s])s$/, '$1')
}

/** At most one letter missing, added, replaced or swapped with its neighbour. */
function oneError(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let start = 0
  while (start < a.length && a[start] === b[start]) start++
  let end = 0
  const most = Math.min(a.length, b.length) - start
  while (end < most && a.at(-1 - end) === b.at(-1 - end)) end++
  const [x, y] = [a.slice(start, a.length - end), b.slice(start, b.length - end)]
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && x[0] === y[1] && x[1] === y[0])
}

const near = (a: string, b: string) =>
  Math.min(a.length, b.length) >= longEnough && digits(a) === digits(b) && oneError(a, b)

/** Two words typed by the players are one: accents, article, plural, or one error. */
export function sameWord(a: string, b: string, lang: Lang): boolean {
  const [x, y] = [singular(normalise(a), lang), singular(normalise(b), lang)]
  return x === y || near(x, y)
}

interface List {
  /** From each form of each name to the line it comes from. */
  forms: Map<string, string>
  /** The same forms by first letter, to look for one with an error. */
  byLetter: Map<string, string[]>
  /** How many lines have a name that starts with each letter. */
  sizes: Map<string, number>
}

export class WordLists {
  private readonly folder: string
  private readonly lists = new Map<string, List>()

  constructor(folder = join(import.meta.dirname, 'words')) {
    this.folder = folder
  }

  /** What the lists know under that name: the same value for two names of the same thing, else null. */
  find(lang: Lang, category: Category, text: string): string | null {
    const { forms, byLetter } = this.list(lang, category)
    const word = normalise(text)
    const stem = singular(word, lang)
    const known = forms.get(word) ?? forms.get(stem)
    if (known !== undefined) return known
    const close = byLetter.get(stem[0] ?? '')?.find((form) => near(form, stem))
    return close === undefined ? null : forms.get(close)!
  }

  /** How many words of a category start with a letter. */
  count(lang: Lang, category: Category, letter: string): number {
    return this.list(lang, category).sizes.get(letter.toLowerCase()) ?? 0
  }

  /** Each file is read once, the first time that it is needed. */
  private list(lang: Lang, category: Category): List {
    const key = `${lang}/${category}`
    const known = this.lists.get(key)
    if (known) return known
    const text = readFileSync(join(this.folder, lang, `${category}.txt`), 'utf8')
    const list = readList(text, lang, category)
    this.lists.set(key, list)
    return list
  }
}

export function readList(text: string, lang: Lang, category: Category): List {
  const forms = new Map<string, string>()
  const sizes = new Map<string, number>()
  const parts = new Map<string, string>()
  for (const line of text.split('\n')) {
    if (!line) continue
    const names = line.split('|')
    const id = normalise(names[0]!)
    for (const name of names) {
      const word = normalise(name)
      for (const form of [word, singular(word, lang)]) if (!forms.has(form)) forms.set(form, id)
      for (const part of partsOf(name, category)) {
        // Two people with the same surname: it is a word of its own.
        parts.set(part, parts.has(part) && parts.get(part) !== id ? part : id)
      }
    }
    for (const first of new Set(names.map((name) => normalise(name)[0] ?? ''))) {
      sizes.set(first, (sizes.get(first) ?? 0) + 1)
    }
  }
  for (const [part, id] of parts) if (!forms.has(part)) forms.set(part, id)
  const byLetter = new Map<string, string[]>()
  for (const form of forms.keys()) {
    const same = byLetter.get(form[0] ?? '')
    if (same) same.push(form)
    else byLetter.set(form[0] ?? '', [form])
  }
  return { forms, byLetter, sizes }
}

/** The surnames, or the title alone, that are enough. */
function partsOf(name: string, category: Category): string[] {
  if (titles.includes(category)) {
    const [title = '', ...more] = name.split(/\s*:\s+|\s+[-–]\s+|,\s+/)
    return more.length > 0 && normalise(title).length > 2 ? [normalise(title)] : []
  }
  if (!people.includes(category)) return []
  const words = name.split(' ')
  return words
    .slice(1)
    .map((_, i) => normalise(words.slice(i + 1).join(' ')))
    .filter((part) => part.length > 2 && !roman.test(part))
}

/** Shared by the games: read once by the server. */
export const wordLists = new WordLists()
