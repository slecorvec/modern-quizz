import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { extractedOn, mergePack } from './pack.ts'
import { downloader, type Source } from './source.ts'
import { deezer } from './sources/deezer.ts'
import { openQuizzDb } from './sources/openquizzdb.ts'
import { pictures } from './sources/pictures.ts'
import { triviaApi } from './sources/trivia-api.ts'
import { videoGames } from './sources/video-games.ts'
import { wikidata } from './sources/wikidata.ts'
import { wikidataLists } from './sources/wikidata-lists.ts'
import { wwtbm } from './sources/wwtbm.ts'
import { youtubeFilms, youtubeYears } from './sources/youtube.ts'

const sources: Record<string, Source> = {
  deezer,
  openquizzdb: openQuizzDb,
  pictures,
  'trivia-api': triviaApi,
  'video-games': videoGames,
  wikidata,
  'wikidata-lists': wikidataLists,
  wwtbm,
  'youtube-films': youtubeFilms,
  'youtube-years': youtubeYears,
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
  const about = { ...source.about, extracted: extractedOn(cache) }
  const pack = source.pack ?? name
  const model = join(root, 'packs', pack)
  const report = mergePack(join(values.out, pack), about, questions, model)
  for (const [lang, { kept, added, left }] of Object.entries(report)) {
    const reasons = Object.entries(left).map(([reason, count]) => `${count} ${reason}`)
    console.log(`  ${lang}: ${kept} kept, ${added} added; left out: ${reasons.join(', ') || 'none'}`)
  }
}
console.log(`Written in ${values.out}. Restart the server to play them, if it reads this folder.`)
