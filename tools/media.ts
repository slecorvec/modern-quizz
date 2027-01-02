import { execFile } from 'node:child_process'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { Posters } from '../server/tmdb.ts'
import { langs, type Lang } from '../shared/types.ts'
import { copyPictures, cutFilms, excerpt, filmsIn, type Fetched } from './own-media.ts'

/** Fills the folders of videos and pictures of the server. See docs/own-media.md. */
const usage = `Usage:
  npm run media -- films <folder> [--out my-videos]
      cuts an excerpt of each film of the film clips that this folder of films holds
  npm run media -- pictures [--out my-pictures] [--lang fr|en] [--all]
      copies the pictures that the packs take online, film posters included when TMDB_KEY is set;
      --all: those of Wikimedia too, which are free`

const root = fileURLToPath(new URL('..', import.meta.url))
const packs = join(root, 'packs')
const run = promisify(execFile)

async function lengthOf(path: string): Promise<number> {
  const args = ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]
  return Number((await run('ffprobe', args, { timeout: 30_000 })).stdout)
}

async function cut(from: string, start: number, to: string) {
  // Under another name until it is whole: a command that was stopped leaves nothing half made.
  const half = `${to}.part`
  const args = ['-nostdin', '-v', 'error', '-y', '-ss', String(start), '-t', String(excerpt), '-i', from]
  args.push('-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1')
  args.push('-vf', "scale='min(1280,iw)':-2", '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'veryfast')
  args.push('-crf', '23', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '2', '-c:a', 'aac')
  args.push('-b:a', '128k', '-movflags', '+faststart', '-f', 'mp4', half)
  try {
    await run('ffmpeg', args, { timeout: 600_000 })
    renameSync(half, to)
  } catch (error) {
    rmSync(half, { force: true })
    throw error
  }
}

/** One request a second. */
async function ask(url: string): Promise<Fetched> {
  await wait(1000)
  const reply = await fetch(url, {
    headers: { 'user-agent': 'knowledge-party/1.0' },
    signal: AbortSignal.timeout(20_000),
  })
  const body = new Uint8Array(await reply.arrayBuffer())
  return { status: reply.status, type: reply.headers.get('content-type') ?? '', body }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    lang: { type: 'string', default: 'fr' },
    all: { type: 'boolean', default: false },
  },
})
const [command, folder] = positionals
const known = command === 'pictures' || (command === 'films' && folder)
if (!known || !langs.includes(values.lang as Lang)) {
  console.error(usage)
  process.exit(1)
}

const out = resolve(values.out ?? join(root, command === 'films' ? 'my-videos' : 'my-pictures'))
const films = async () => {
  try {
    await run('ffmpeg', ['-version'])
    await run('ffprobe', ['-version'])
  } catch {
    console.error('ffmpeg is needed: https://ffmpeg.org (apt install ffmpeg, brew install ffmpeg)')
    process.exit(1)
  }
  const found = filmsIn(resolve(folder!)).filter((path) => !path.startsWith(`${out}/`))
  console.log(`${found.length} films to look at`)
  return cutFilms(found, lengthOf, cut, { packs, out })
}
const pictures = () => {
  const key = process.env['TMDB_KEY']?.trim()
  const posters = key ? new Posters(key) : null
  const poster = posters ? { poster: (film: number, lang: Lang) => posters.get(film, lang) } : {}
  return copyPictures(ask, { packs, out, lang: values.lang as Lang, all: values.all, ...poster })
}

const report = await (command === 'films' ? films() : pictures())
console.log(`${report.made} files made in ${out}, ${report.there} already there`)
if (report.failed.length > 0) console.log(`Failed:\n  ${report.failed.join('\n  ')}`)
writeFileSync(join(out, 'missing.txt'), report.missing.map((line) => `${line}\n`).join(''))
console.log(`${report.missing.length} are still online only: see missing.txt`)
console.log('Restart the server to play them.')
