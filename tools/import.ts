import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { mergePack } from './pack.ts'
import { downloader, type Source } from './source.ts'
import { openQuizzDb } from './sources/openquizzdb.ts'
import { triviaApi } from './sources/trivia-api.ts'
import { wikidata } from './sources/wikidata.ts'

const sources: Record<string, Source> = {
  openquizzdb: openQuizzDb,
  'trivia-api': triviaApi,
  wikidata,
}

const root = fileURLToPath(new URL('..', import.meta.url))
const data = process.env['DATA_DIR'] ?? join(root, 'data')

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string', default: join(data, 'packs') } },
})
const names = positionals.length > 0 ? positionals : Object.keys(sources)
const unknown = names.filter((name) => !Object.hasOwn(sources, name))
if (unknown.length > 0) {
  console.error(`Unknown source: ${unknown.join(', ')}. Known: ${Object.keys(sources).join(', ')}`)
  process.exit(1)
}

for (const name of names) {
  const source = sources[name]!
  console.log(`${name}: downloading, ${source.about.licence}`)
  const cache = join(data, 'import', name)
  const questions = await source.load(downloader(cache))
  // The answers of the site may have been kept from an earlier import.
  const latest = Math.max(...readdirSync(cache).map((file) => statSync(join(cache, file)).mtimeMs))
  const about = { ...source.about, extracted: new Date(latest).toISOString().slice(0, 10) }
  const model = join(root, 'packs', name)
  const report = mergePack(join(values.out, name), about, questions, model)
  for (const [lang, { kept, added, left }] of Object.entries(report)) {
    const reasons = Object.entries(left).map(([reason, count]) => `${count} ${reason}`)
    console.log(`  ${lang}: ${kept} kept, ${added} added; left out: ${reasons.join(', ') || 'none'}`)
  }
}
console.log(`Written in ${values.out}. Restart the server to play them, if it reads this folder.`)
