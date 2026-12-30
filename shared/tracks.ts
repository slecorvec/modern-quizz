import type { AudioQuestion, Lang } from './types.ts'

/** Blind test: what the name of a sound file says. See docs/pack-format.md, "A folder of music". */

export interface Track {
  theme: string
  answer: string
  artist?: string
}

const sound = /\.(?:mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i
const themes: [theme: string, names: string[]][] = [
  ['music', ['songs', 'chansons', 'musique', 'music']],
  ['screen', ['films', 'movies', 'series']],
  ['video-games', ['games', 'jeux', 'jeux-video']],
  ['geography', ['anthems', 'hymnes']],
  ['adverts', ['adverts', 'ads', 'pubs', 'publicites']],
]
export const folderThemes = themes.map(([theme]) => theme)
/** What is asked in each theme; any other one needs its own text, in a pack. */
const texts: Record<string, Record<Lang, string>> = {
  music: { fr: 'Quel est ce morceau, et de qui ?', en: 'What is this song, and who is it by?' },
  screen: {
    fr: 'De quel film ou de quelle série vient cette musique ?',
    en: 'Which film or series is this music from?',
  },
  'video-games': {
    fr: 'De quel jeu vidéo vient cette musique ?',
    en: 'Which video game is this music from?',
  },
  geography: { fr: 'De quel pays est-ce l’hymne ?', en: 'Which country has this anthem?' },
  adverts: { fr: 'Quelle marque ?', en: 'Which brand?' },
}
export const maxLabel = 60

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')

/** Null for a file that is not a sound, or whose name does not say what is needed. */
export function readTrack(path: string): Track | null {
  const folders = path.split('/')
  const file = folders.pop()!
  if (file.startsWith('.') || !sound.test(file)) return null
  // The deepest folder that says something decides.
  const names = folders.map(plain).reverse()
  const named = names.flatMap((name) => themes.find(([, all]) => all.includes(name))?.[0] ?? [])
  const theme = named[0] ?? 'music'
  const [first = '', ...others] = file
    .replace(sound, '')
    .normalize('NFC')
    .replaceAll('_', ' ')
    // The number of the track: "01 - ", "01. ", but not the "99" of "99 Luftballons".
    .replace(/^\s*\d{1,3}(?:\s+-|\.)\s+/, '')
    .split(/\s+[-–—]\s+/)
    .map(bare)
  const fits = (text: string) => /[\p{L}\p{N}]/u.test(text) && text.length <= maxLabel
  if (theme !== 'music') return fits(first) ? { theme, answer: first } : null
  const answer = others.join(' - ')
  return fits(first) && fits(answer) ? { theme, answer, artist: first } : null
}

/** Without "(Remastered 2011)" or "[Live]" at the end. */
export function bare(text: string): string {
  const short = text.trim().replace(/(?:\s*(?:\([^()]*\)|\[[^[\]]*\]))+$/, '')
  return short || text.trim()
}

export const trackQuestion = (track: Track, key: string, lang: Lang): AudioQuestion => ({
  type: 'audio',
  key,
  // Unknown: played whatever the difficulty of the game.
  difficulty: 0,
  text: texts[track.theme]![lang],
  ...track,
})

/** What a choice and the reveal show. */
export const labelOf = ({ answer, artist }: Pick<AudioQuestion, 'answer' | 'artist'>) =>
  artist ? `${artist} – ${answer}` : answer
