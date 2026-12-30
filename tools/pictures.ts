import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

/**
 * Asks each address of the hidden pictures of a pack whether it answers with an image, slowly, without
 * downloading it: `node tools/pictures.ts [folder of the pack]`. The ids of those that do not are printed:
 * they go to `skip` in the `pack.json` of the pack, and their questions out of it.
 */
const folder = process.argv[2] ?? fileURLToPath(new URL('../packs/pictures', import.meta.url))
const addresses = new Map<string, string>()
for (const file of readdirSync(folder).filter((name) => /^questions\..*json$/.test(name))) {
  const { questions } = JSON.parse(readFileSync(join(folder, file), 'utf8')) as {
    questions: { id: string; url?: string }[]
  }
  for (const { id, url } of questions) if (url) addresses.set(url, id)
}

const pause = 1000
let refused = 0
let faults = 0
for (const [url, id] of addresses) {
  await wait(pause)
  const answer = await fetch(url, {
    method: 'HEAD',
    headers: { 'user-agent': 'quiz-pack-import/1.0' },
    signal: AbortSignal.timeout(20_000),
  }).catch((error: Error) => error)
  const said = answer instanceof Error ? answer.message : `${answer.status} ${answer.headers.get('content-type')}`
  if (/^200 image\//.test(said)) continue
  console.log(`${id}: ${said} ${url}`)
  faults++
  // Asked to slow down: once. Then the site is asked nothing more.
  if (!/^(?:403|429) /.test(said)) continue
  if (++refused === 2) {
    console.error('The site refuses: stopped before the end.')
    process.exit(1)
  }
  await wait(60_000)
}
console.log(`${addresses.size} addresses, ${faults} without an image`)
process.exitCode = faults > 0 ? 1 : 0
