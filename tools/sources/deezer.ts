import { readFileSync } from 'node:fs'
import { bare, trackQuestion } from '../../shared/tracks.ts'
import { normalise } from '../../shared/typed.ts'
import { langs, type Lang } from '../../shared/types.ts'
import type { Download, Draft, Source } from '../source.ts'

/** What to look for: this list is ours, Deezer only says where each excerpt is. */
export interface Wanted {
  theme: string
  difficulty: number
  /** By language: a track is only in the packs of the languages where it is known. */
  answer: Partial<Record<Lang, string>>
  accept: string[]
  /** Songs only: asked too. */
  song: boolean
  artist: string
  acceptArtist: string[]
  title: string
}

const several = (text = '') => text.split(';').map((part) => part.trim()).filter(Boolean)

export function readList(text: string): Wanted[] {
  let songs = true
  return text.split('\n').flatMap((line): Wanted[] => {
    if (!line.trim() || line.startsWith('#')) return []
    if (line.startsWith('[')) {
      songs = line === '[songs]'
      return []
    }
    const cells = line.split('|').map((cell) => cell.trim())
    const difficulty = Number(cells[0])
    if (songs) {
      const [, spoken = '', artist = '', title = '', accept, names] = cells
      return [
        {
          theme: 'music',
          difficulty,
          answer: Object.fromEntries(spoken.split(' ').map((lang) => [lang, title])),
          accept: several(accept),
          song: true,
          artist,
          acceptArtist: several(names),
          title,
        },
      ]
    }
    const [, theme = '', fr = '', en = '', artist = '', title = '', accept] = cells
    return [
      {
        theme,
        difficulty,
        answer: { fr, ...(en !== '-' && { en: en === '=' ? fr : en }) },
        accept: several(accept),
        song: false,
        artist,
        acceptArtist: [],
        title,
      },
    ]
  })
}

/** The titles of the online blind test, which are also those worth having as files. */
export const titles = () =>
  readList(readFileSync(new URL('deezer-titles.txt', import.meta.url), 'utf8'))

interface Found {
  id: number
  title: string
  preview: string
  rank: number
  artist: { name: string }
}

const others =
  /\b(?:live|remix(?:ed)?|mix|karaoke|cover|tribute|instrumental|acoustic|acoustique|re-?recorded|demo|sped|slowed|dub|variation|medley|en concert|en public)\b/i

/** "Henry Mancini & His Orchestra" is Henry Mancini, but "iam marsudiyono" is not IAM. */
function sameArtist(found: string, wanted: string): boolean {
  const count = wanted.split(/\s+/).length
  const first = found.split(/\s+/).slice(0, count).join(' ')
  return normalise(found) === normalise(wanted) || (count > 1 && normalise(first) === normalise(wanted))
}

/** Whether this recording is the one that was asked for, and not a cover, a concert or a remix. */
export function matches({ artist, title }: Wanted, by: string, name: string): boolean {
  return (
    sameArtist(by, artist) &&
    (normalise(bare(name)) === normalise(bare(title)) ||
      normalise(name).startsWith(normalise(title))) &&
    (others.test(title) || !others.test(name))
  )
}

/** The best known one when there are several. */
export const choose = (wanted: Wanted, found: Found[]): Found | undefined =>
  found
    .filter((track) => track.preview && matches(wanted, track.artist.name, track.title))
    .sort((a, b) => b.rank - a.rank)[0]

const api = 'https://api.deezer.com/search?limit=50&q='

export const deezer: Source = {
  about: {
    title: 'Deezer (en ligne)',
    author: 'Knowledge Party',
    licence: '0BSD',
    attribution:
      'Excerpts of the online blind test: Deezer (https://www.deezer.com), whose terms reserve them for ' +
      'its own widget. Switch this pack off to respect them.',
    version: '1',
  },

  async load(download) {
    const drafts: Record<Lang, Draft[]> = { fr: [], en: [] }
    for (const wanted of titles()) {
      const track = await search(wanted, download)
      if (!track) {
        console.warn(`  not found: ${wanted.artist} - ${wanted.title}`)
        continue
      }
      for (const lang of langs) {
        const answer = wanted.answer[lang]
        if (answer) drafts[lang].push(toDraft(wanted, answer, track.id, lang))
      }
    }
    return drafts
  },
}

async function search(wanted: Wanted, download: Download): Promise<Found | undefined> {
  const { artist, title } = wanted
  for (const query of [`artist:"${artist}" track:"${bare(title)}"`, `${artist} ${bare(title)}`]) {
    const { data = [] } = JSON.parse(await download(api + encodeURIComponent(query))) as {
      data?: Found[]
    }
    const track = choose(wanted, data)
    if (track) return track
  }
  return
}

function toDraft(wanted: Wanted, answer: string, id: number, lang: Lang): Draft {
  const { theme, difficulty, song, artist, title } = wanted
  const known = [answer, ...wanted.accept].map(normalise)
  const accept = wanted.accept.filter((name, i) => known.indexOf(normalise(name)) === i + 1)
  return {
    id: `dz-${id}`,
    type: 'audio',
    theme,
    difficulty,
    text: trackQuestion({ theme, answer }, '', lang).text,
    ...(song && { artist }),
    answer,
    ...(accept.length > 0 && { accept }),
    ...(wanted.acceptArtist.length > 0 && { acceptArtist: wanted.acceptArtist }),
    ...(!song && { explanation: `${title}, ${artist}` }),
    deezer: id,
    status: 'unverified',
  }
}
