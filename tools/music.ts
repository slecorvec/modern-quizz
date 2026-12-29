import { execFile } from 'node:child_process'
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { langs, type Lang } from '../shared/types.ts'
import { anthems, excerpt, prepare, soundsIn, type Cut, type Tags } from './excerpts.ts'
import { downloader } from './source.ts'
import { titles } from './sources/deezer.ts'

/** Prepares the music of the blind test. See docs/music.md. */
const usage = `Usage:
  npm run music -- library <folder> [--out my-music] [--lang fr|en] [--all]
      cuts the excerpts of the titles that this folder of music holds; --all: of every song
  npm run music -- anthems [--out my-packs/anthems]
      downloads the national anthems whose recording is free`

const root = fileURLToPath(new URL('..', import.meta.url))
const run = promisify(execFile)

const cut: Cut = async (from, start, to) => {
  // Under another name until it is whole: a command that was stopped leaves nothing half made.
  const half = `${to}.part`
  const args = ['-nostdin', '-v', 'error', '-y', '-ss', String(start), '-t', String(excerpt), '-i', from]
  args.push('-map', '0:a:0', '-map_metadata', '-1', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100')
  args.push('-ac', '2', '-b:a', '128k', '-f', 'mp3', half)
  try {
    await run('ffmpeg', args, { timeout: 120_000 })
    renameSync(half, to)
  } catch (error) {
    rmSync(half, { force: true })
    throw error
  }
}

async function tagsOf(path: string): Promise<Tags | null> {
  try {
    const args = ['-v', 'error', '-show_entries', 'format=duration:format_tags:stream_tags', '-of', 'json']
    const { stdout } = await run('ffprobe', [...args, path], { timeout: 30_000 })
    const { format, streams = [] } = JSON.parse(stdout) as {
      format: { duration?: string; tags?: Record<string, string> }
      streams?: { tags?: Record<string, string> }[]
    }
    // Ogg files keep their tags in the stream, the others in the container.
    const tags = Object.fromEntries(
      [...streams.map(({ tags }) => tags ?? {}), format.tags ?? {}].flatMap((some) =>
        Object.entries(some).map(([name, value]) => [name.toLowerCase(), value]),
      ),
    )
    const artists = ['artist', 'album_artist', 'composer'].flatMap((name) => {
      const value = tags[name]
      return value ? [value, ...value.split(/\s*[;/]\s*/)] : []
    })
    return { artists: [...new Set(artists)], title: tags['title'] ?? '', length: Number(format.duration) || 0 }
  } catch {
    return null
  }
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
const known = command === 'anthems' || (command === 'library' && folder)
if (!known || !langs.includes(values.lang as Lang)) {
  console.error(usage)
  process.exit(1)
}
try {
  await run('ffmpeg', ['-version'])
  await run('ffprobe', ['-version'])
} catch {
  console.error('ffmpeg is needed: https://ffmpeg.org (apt install ffmpeg, brew install ffmpeg)')
  process.exit(1)
}

if (command === 'anthems') {
  const out = resolve(values.out ?? join(root, 'my-packs', 'anthems'))
  const data = process.env['DATA_DIR'] ?? join(root, 'data')
  // Commons limits those who ask too fast.
  const politely: Cut = async (...what) => {
    await new Promise((done) => setTimeout(done, 300))
    await cut(...what)
  }
  const { made, left } = await anthems(out, downloader(join(data, 'import', 'anthems')), politely)
  console.log(`${made} anthems in ${out}, with their credits in CREDITS.txt`)
  if (left.length > 0) console.log(`Left out:\n  ${left.join('\n  ')}`)
} else {
  const out = resolve(values.out ?? join(root, 'my-music'))
  const files = soundsIn(resolve(folder!)).filter((path) => !path.startsWith(`${out}/`))
  console.log(`${files.length} sounds to look at`)
  const lang = values.lang as Lang
  const report = await prepare(files, tagsOf, cut, { out, titles: titles(), lang, all: values.all })
  console.log(`${report.made} excerpts made in ${out}, ${report.there} already there`)
  if (report.failed.length > 0) console.log(`Not readable:\n  ${report.failed.join('\n  ')}`)
  mkdirSync(out, { recursive: true })
  const list = report.missing.map(({ artist, title, song, answer }) =>
    song ? `${artist} - ${title}` : `${artist} - ${title} (${answer[lang]})`,
  )
  writeFileSync(join(out, 'missing.txt'), `${list.join('\n')}\n`)
  console.log(`${list.length} titles are not in this folder: see missing.txt`)
}
console.log('Restart the server to play them.')
