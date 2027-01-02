import { readFileSync } from 'node:fs'
import { normalise } from '../../shared/typed.ts'
import { clues, langs, type Lang } from '../../shared/types.ts'
import type { Draft, Source } from '../source.ts'

type Clue = (typeof clues)[number]
const texts: Record<Clue, Record<Lang, string>> = {
  screenshot: { fr: 'De quel jeu vidéo vient cette image ?', en: 'Which video game is this picture from?' },
  artwork: { fr: 'De quel jeu vidéo est-ce l’illustration ?', en: 'Which video game is this the artwork of?' },
  logo: { fr: 'De quel jeu vidéo est-ce le logo ?', en: 'Which video game has this logo?' },
  music: { fr: 'De quel jeu vidéo vient cette musique ?', en: 'Which video game is this music from?' },
  sound: { fr: 'De quel jeu vidéo vient ce son ?', en: 'Which video game is this sound from?' },
}
const steam = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps'

const several = (text = '') => text.split(';').map((part) => part.trim()).filter(Boolean)
const inBoth = (fr: string, en = '='): Record<Lang, string> => ({ fr, en: en === '=' ? fr : en })

/** One line of the list: a question per clue that it gives, in each language. */
export function readGames(text: string): Record<Lang, Draft[]> {
  const drafts: Record<Lang, Draft[]> = { fr: [], en: [] }
  let section = ''
  const add = (names: Record<Lang, string>, accept: string[], shows: Clue, own: Pick<Draft, 'id' | 'difficulty'> & Partial<Draft>, heard?: Record<Lang, string>) => {
    for (const lang of langs) {
      const answer = names[lang]
      const others = [...accept, ...Object.values(names)]
      const kept = others.filter((name, i) => {
        const known = [answer, ...others.slice(0, i)].map(normalise)
        return !known.includes(normalise(name))
      })
      drafts[lang].push({
        type: 'game',
        theme: 'video-games',
        text: texts[shows][lang],
        shows,
        answer,
        ...(kept.length > 0 && { accept: kept }),
        ...(heard && { explanation: heard[lang] }),
        ...own,
        status: 'unverified',
      })
    }
  }
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue
    if (line.startsWith('[')) {
      section = line.slice(1, -1)
      continue
    }
    const cells = line.split('|').map((cell) => cell.trim())
    if (section === 'pictures') {
      const [app, fr = '', en, accept, screenshot, artwork, logo] = cells
      const names = inBoth(fr, en)
      const others = several(accept)
      const source = `https://store.steampowered.com/app/${app}`
      const picture = (clue: Clue, level: string, file: string) =>
        add(names, others, clue, { id: `steam-${app}-${clue}`, difficulty: Number(level), url: `${steam}/${app}/${file}`, source })
      if (screenshot) picture('screenshot', ...(screenshot.split(' ') as [string, string]))
      if (artwork) picture('artwork', artwork, 'library_hero.jpg')
      if (logo) picture('logo', logo, 'logo.png')
    } else {
      const [track, level, fr = '', en, accept, heard = ''] = cells
      const [first = '', second] = heard.split('/')
      add(
        inBoth(fr, en),
        several(accept),
        section === 'music' ? 'music' : 'sound',
        { id: `dz-${track}`, difficulty: Number(level), deezer: Number(track) },
        inBoth(first, second),
      )
    }
  }
  return drafts
}

export const videoGames: Source = {
  about: {
    title: 'Retrouve le jeu vidéo',
    author: 'Knowledge Party',
    licence: '0BSD',
    attribution:
      'Which video game: pictures and logos from Steam, excerpts from Deezer, each one under its own ' +
      'licence and never copied. The list of games is ours.',
    version: '1',
  },
  pack: 'which-game',
  async load() {
    return readGames(readFileSync(new URL('video-games.txt', import.meta.url), 'utf8'))
  },
}
