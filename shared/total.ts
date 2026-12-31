import { letterWeights } from './letters.ts'
import { planKinds, sizeOf } from './plan.ts'
import type { Rules } from './rules.ts'
import { questionless, themeless, type Kind, type Settings } from './types.ts'

/**
 * Questions that can still be asked, by theme: only those switched on. Those of `pair` are by group,
 * with the key of `groupKey`: a round plays a single one.
 */
export type Stock = ReadonlyMap<Kind, ReadonlyMap<string, number>>

export const groupKey = (theme: string, group: number) => `${theme}/${group}`
const themeOf = (key: string) => key.split('/')[0]!

/** `exact`: false when the draw, or a lack of questions, can change the number. */
export interface Total {
  count: number
  exact: boolean
}

const draws = 60
/** The same numbers each time, spread over the draws: the page must not change by itself. */
function seeded(seed: number): () => number {
  let state = seed * 0x9e3779b9
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

/** How many questions a whole game asks. Its rounds follow each other as in the engine. */
export function totalOf(
  rules: Rules,
  settings: Pick<Settings, 'lang' | 'rounds' | 'kinds' | 'mixed' | 'questions' | 'ownMusic'>,
  stock: Stock,
): Total {
  const size = (kind: Kind) => sizeOf(rules, settings, kind)
  const steps = rules.kinds.ladder.questions
  const sum = (kind: Kind, from: Stock) =>
    [...(from.get(kind)?.values() ?? [])].reduce((total, count) => total + count, 0)
  const themesWith = (kind: Kind, from: Stock, least: number) =>
    new Set([...(from.get(kind) ?? [])].flatMap(([key, count]) => (count >= least ? themeOf(key) : [])))
      .size
  const full = (kind: Kind, from: Stock) => themesWith(kind, from, size(kind))
  const weight = (kind: Kind) => {
    if (questionless(kind)) return 1
    if (kind === 'ladder') return sum(kind, stock) >= steps ? 1 : 0
    return (settings.mixed ? 0 : full(kind, stock)) || themesWith(kind, stock, 1)
  }
  const available = settings.kinds.map((kind) => ({ kind, themes: weight(kind) }))

  const totals = Array.from({ length: draws }, (_, i): Total => {
    const left = new Map([...stock].map(([kind, themes]) => [kind, new Map(themes)]))
    // Never the same one twice in a game.
    let letters = Object.keys(letterWeights[settings.lang]).length
    const has = (kind: Kind) => {
      if (kind === 'letters') return letters
      if (questionless(kind)) return Infinity
      return kind === 'ladder' ? weight(kind) : sum(kind, left)
    }
    const fills = (kind: Kind) =>
      settings.mixed && kind !== 'pair' ? has(kind) >= size(kind) : full(kind, left) > 0
    const seen = new Set<Kind>()
    let last: string | undefined
    let count = 0
    // The files of the admin are only known once the game is created.
    let exact = !(settings.ownMusic && settings.kinds.includes('music'))
    for (const planned of planKinds(settings.rounds, available, seeded(i + 1))) {
      let kind: Kind | undefined = planned
      if ((seen.has(planned) && !themeless(planned)) || has(planned) === 0) {
        const others = [planned, ...settings.kinds.filter((one) => one !== planned && !themeless(one))]
        kind =
          others.find((one) => !themeless(one) && fills(one)) ??
          [...others, ...settings.kinds.filter(questionless)].find((one) => has(one) > 0)
        if (kind !== planned) exact = false
      }
      seen.add(planned)
      if (!kind) break
      let asked = size(kind)
      if (kind === 'ladder') take(left.get('risk'), steps)
      else if (kind === 'letters') {
        asked = Math.min(asked, letters)
        letters -= asked
        if (asked < size(kind)) exact = false
      } else if (!questionless(kind)) {
        const themes = left.get(kind)!
        if (!settings.mixed || kind === 'pair') {
          const other = [...themes].filter(([key]) => settings.mixed || themeOf(key) !== last)
          const [key, stocked] = (other.length > 0 ? other : [...themes]).reduce((best, one) =>
            one[1] > best[1] ? one : best,
          )
          if (!settings.mixed) last = themeOf(key)
          asked = Math.min(asked, stocked)
          // What is left of a group does not come back.
          if (stocked > asked && kind !== 'pair') themes.set(key, stocked - asked)
          else themes.delete(key)
        } else {
          asked = Math.min(asked, has(kind))
          take(themes, asked)
        }
        // Several of its questions can be about the same video or the same game, which is asked once.
        if (asked < size(kind) || kind === 'witness' || kind === 'videogame') exact = false
      }
      count += asked
    }
    return { count, exact }
  })
  const counts = totals.map(({ count }) => count)
  return {
    count: Math.round(counts.reduce((total, count) => total + count, 0) / draws),
    exact: totals.every(({ count, exact }) => exact && count === counts[0]),
  }
}

/** The themes in turn, as in a round that draws from all of them. */
function take(themes: Map<string, number> | undefined, count: number) {
  for (let left = count; themes?.size && left > 0; ) {
    for (const [theme, stocked] of [...themes]) {
      if (left === 0) break
      if (stocked > 1) themes.set(theme, stocked - 1)
      else themes.delete(theme)
      left--
    }
  }
}
