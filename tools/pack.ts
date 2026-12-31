import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { questionFault } from '../server/packs.ts'
import { judgeTyped, normalise } from '../shared/typed.ts'
import type { About, Draft } from './source.ts'

export interface Merged {
  kept: number
  added: number
  /** New questions left out, by reason. */
  left: Record<string, number>
}

const read = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new Error(`${path}: ${(error as Error).message}`)
  }
}

/** Same question, whatever its spelling, spaces and punctuation. */
const signature = ({ text, type, explanation = '', answer, artist = '', items, fits }: Draft) =>
  // Every song asked by its year has the same text: only the explanation tells them apart.
  `${normalise(text)}|${normalise(type === 'year' ? explanation : artist)}|${normalise(String(answer ?? fits ?? items?.map(({ label }) => label)))}`

/** The items of a timeline, told apart by what is asked of them. */
const placedItems = ({ text, items = [] }: Draft) =>
  items.map(({ label }) => `${normalise(text)}|${normalise(label)}`)

/**
 * Adds the new questions of a source to a pack. What the pack already holds never changes, since
 * it may have been corrected, and what was removed from it does not come back. A new pack starts
 * from `model`, the one of the repository: it will take its place.
 */
export function mergePack(
  folder: string,
  about: About,
  questions: Partial<Record<string, Draft[]>>,
  model = folder,
): Record<string, Merged> {
  mkdirSync(folder, { recursive: true })
  const from = existsSync(join(folder, 'pack.json')) ? folder : model
  const present = read(join(from, 'pack.json')) as About | undefined
  const skip = new Set(present?.skip)
  const skipText = new Set([...skip].map(normalise))
  const report: Record<string, Merged> = {}
  for (const [lang, drafts = []] of Object.entries(questions)) {
    const file = `questions.${lang}.json`
    const list = ((read(join(from, file)) as { questions: Draft[] } | undefined)?.questions ?? []).slice()
    const ids = new Set(list.map(({ id }) => id))
    const known = new Set(list.map(signature))
    // One new fact regroups the items of a source: the same ones would come back in other fives.
    const used = new Set(list.flatMap(placedItems))
    const merged: Merged = { kept: list.length, added: 0, left: {} }
    for (const draft of drafts) {
      const fault = ids.has(draft.id)
        ? 'already there'
        : skip.has(draft.id) || skipText.has(normalise(draft.text))
          ? 'removed from the pack'
          : known.has(signature(draft))
            ? 'same question'
            : placedItems(draft).some((item) => used.has(item))
              ? 'items already in a timeline'
              : (schemaFault(draft) ?? choicesFault(draft))
      if (fault) {
        merged.left[fault] = (merged.left[fault] ?? 0) + 1
        continue
      }
      ids.add(draft.id)
      known.add(signature(draft))
      list.push(draft)
      merged.added++
    }
    writeFileSync(join(folder, file), print(list))
    report[lang] = merged
  }
  // The licence always follows the source, and the date the last import that brought something; the
  // rest belongs to the pack.
  const { licence, extracted, ...rest } = about
  const fresh = extracted && Object.values(report).some(({ added }) => added > 0)
  const merged = { ...rest, ...present, licence, ...(fresh && { extracted }) }
  writeFileSync(join(folder, 'pack.json'), `${JSON.stringify(merged, null, 2)}\n`)
  return report
}

/** The day of the newest download: the answers of a site may be kept from an earlier import. */
export function extractedOn(cache: string): string {
  const times = readdirSync(cache).map((file) => statSync(join(cache, file)).mtimeMs)
  // A list that is ours is downloaded from nowhere.
  return new Date(times.length > 0 ? Math.max(...times) : Date.now()).toISOString().slice(0, 10)
}

/** Which fields do not fit the format: nearly always a text or a choice that is too long. */
function schemaFault(draft: Draft): string | undefined {
  const fields = questionFault(draft)?.matchAll(/\/([a-z]\w*)/g)
  if (fields) return `not fit: ${[...new Set([...fields].map(([, name]) => name))].join(' and ')}`
}

function choicesFault({ answer, wrong, typed }: Draft): string | undefined {
  if (typeof answer !== 'string' || !wrong) return
  const labels = [answer, ...wrong].map((label) => label.toLowerCase().trim())
  if (new Set(labels).size < labels.length) return 'same choice twice'
  if (typed === false) return
  if (!normalise(answer)) return 'answer without a letter'
  if (wrong.some((label) => judgeTyped(label, [answer], wrong) !== 'wrong')) return 'choices too close'
}

/** One question per line: a change of one question is a change of one line. */
const print = (questions: Draft[]) =>
  `{\n  "questions": [\n${questions.map((question) => `    ${line(question)}`).join(',\n')}\n  ]\n}\n`

const line = (entry: object): string =>
  `{${Object.entries(entry)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `"${key}": ${spaced(value)}`)
    .join(', ')}}`
const spaced = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(spaced).join(', ')}]`
    : typeof value === 'object'
      ? line(value as object)
      : JSON.stringify(value)
