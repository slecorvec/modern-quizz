import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Ajv } from 'ajv'
import type { OrderQuestion, Question } from '../shared/types.ts'
import { Library, type Pack, type Theme } from './library.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))

const schemas = fileURLToPath(new URL('../packs/schema/', import.meta.url))
/** 2026-12-28, and a day that exists. */
const date = (text: string) => {
  const time = Date.parse(`${text}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(`${text}T`)
}
const ajv = new Ajv({ allErrors: true, discriminator: true, formats: { date } })
const validPack = ajv.compile<Omit<Pack, 'name' | 'questions'>>(
  read(join(schemas, 'pack.schema.json')) as object,
)
const validQuestion = ajv.compile(read(join(schemas, 'question.schema.json')) as object)
const explain = (errors: typeof ajv.errors) =>
  (errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`).join(', ')
/** What the format refuses in a question, if anything. */
export function questionFault(question: unknown): string | undefined {
  if (!validQuestion(question)) return explain(validQuestion.errors)
  const { items = [] } = question as Partial<OrderQuestion>
  for (const field of ['label', 'value'] as const) {
    if (new Set(items.map((item) => item[field])).size < items.length) {
      return `/items must have different ${field}s`
    }
  }
  return
}

export interface LoadReport {
  library: Library
  /** What was left out, and why: shown at startup, checked by the tests. */
  problems: string[]
}

/** Loads every pack of the given folders. A bad question is left out, never fatal. */
export function loadLibrary(folders: string[]): LoadReport {
  const problems: string[] = []
  const themes = new Map<string, Theme>()
  const packs = new Map<string, Pack>()
  for (const folder of folders) {
    let names: string[]
    try {
      names = readdirSync(folder).sort()
    } catch (error) {
      // No folder: the host has no pack of their own.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') problems.push((error as Error).message)
      continue
    }
    if (names.includes('themes.json')) {
      for (const theme of read(join(folder, 'themes.json')) as Theme[]) themes.set(theme.id, theme)
    }
    for (const name of names) {
      const path = join(folder, name)
      if (name.endsWith('.zip')) problems.push(`${name}: unzip it, only folders are read`)
      if (name === 'schema' || name.startsWith('.') || !statSync(path).isDirectory()) continue
      try {
        const pack = loadPack(path, name, problems)
        if (packs.has(name)) problems.push(`${name}: replaced by the one in ${folder}`)
        packs.set(name, pack)
      } catch (error) {
        problems.push(`${name}: pack left out: ${(error as Error).message}`)
      }
    }
  }
  for (const pack of packs.values()) {
    for (const [lang, questions] of Object.entries(pack.questions)) {
      pack.questions[lang] = questions.filter(({ key, theme }) => {
        if (themes.has(theme)) return true
        problems.push(`${key}: unknown theme "${theme}"`)
        return false
      })
    }
  }
  return { library: new Library([...themes.values()], [...packs.values()]), problems }
}

function loadPack(path: string, name: string, problems: string[]): Pack {
  const about = read(join(path, 'pack.json'))
  if (!validPack(about)) throw new Error(`pack.json: ${explain(validPack.errors)}`)
  const pack: Pack = { ...about, name, questions: {} }
  for (const file of readdirSync(path)) {
    const lang = /^questions\.([a-z]{2})\.json$/.exec(file)?.[1]
    if (!lang) continue
    const content = read(join(path, file)) as { questions?: unknown }
    if (!Array.isArray(content.questions)) throw new Error(`${file}: "questions" is missing`)
    const seen = new Set<string>()
    pack.questions[lang] = content.questions.flatMap((entry: unknown, i): Question[] => {
      const fault = questionFault(entry)
      if (fault) {
        problems.push(`${name}/${file}[${i}]: ${fault}`)
        return []
      }
      const { id } = entry as { id: string }
      if (seen.has(id)) {
        problems.push(`${name}/${file}[${i}]: identifier "${id}" used twice`)
        return []
      }
      seen.add(id)
      return [{ ...(entry as Question), key: `${name}/${id}` }]
    })
  }
  return pack
}
