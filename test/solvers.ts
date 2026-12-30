import type { Blocks, Glyph, MiniItem, Term } from '../shared/minigames.ts'

/**
 * Finds the right answers of a mini-game from what a player sees, by other ways than those that drew it:
 * all of them, so that a test can tell when there are several.
 */

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

/** What every rule of a wide family that fits the numbers says of the next one. */
export function nextOf(terms: number[]): number[] {
  const found: number[] = []
  const n = terms.length
  // Each number from the two before: a × last + b × the one before + c.
  for (const a of [-1, 0, 0.5, 1, 2, 3]) {
    for (const b of [-1, 0, 1, 2]) {
      const c = terms[2]! - a * terms[1]! - b * terms[0]!
      const rule = (i: number) => a * terms[i - 1]! + b * terms[i - 2]! + c
      const fits = terms.every((term, i) => i < 2 || near(term, rule(i)))
      // Two operations in turn look alike with few numbers: they are tried below, one by one.
      if (fits && !(a === 0 && n < 6)) found.push(rule(n))
    }
  }
  // Two operations in turn, the same twice included.
  const operations = [
    ...Array.from({ length: 121 }, (_, i) => (x: number) => x + i - 60),
    ...[2, 3, 4, 0.5].map((by) => (x: number) => x * by),
  ]
  for (const first of operations) {
    if (!near(first(terms[0]!), terms[1]!) || !near(first(terms[2]!), terms[3]!)) continue
    for (const second of operations) {
      const rule = (i: number) => (i % 2 === 1 ? first : second)(terms[i - 1]!)
      if (terms.every((term, i) => i === 0 || near(term, rule(i)))) found.push(rule(n))
    }
  }
  return [...new Set(found.map((value) => Math.round(value * 1e6) / 1e6))]
}

const text = ({ shape, turn }: Glyph) => `${shape} ${turn}`

/** A symbol after others: its shape comes back every so often, and so does its direction. */
function follows(terms: Glyph[], next: Glyph): boolean {
  const all = [...terms, next]
  const periodic = <T>(values: T[], period: number) =>
    values.every((value, i) => i < period || value === values[i - period])
  const periods = Array.from({ length: terms.length - 2 }, (_, i) => i + 1)
  const shapes = periods.some((period) => periodic(all.map(({ shape }) => shape), period))
  const steps = all.slice(1).map(({ turn }, i) => (turn - all[i]!.turn + 4) % 4)
  return shapes && (periodic(steps, 1) || periods.some((period) => periodic(all.map(({ turn }) => turn), period)))
}

/** Every way to lay a shape, as text: its four turns, never its mirror image. */
function turnsOf(blocks: Blocks): string[] {
  const lines = (test: (row: number, column: number) => boolean) =>
    Array.from({ length: 6 }, (_, row) =>
      Array.from({ length: 6 }, (_, column) => (test(row, column) ? '#' : '.')).join(''),
    )
  const crop = (rows: string[]) => {
    const kept = rows.filter((row) => row.includes('#'))
    const left = Math.min(...kept.map((row) => row.indexOf('#')))
    return kept.map((row) => row.slice(left).replace(/\.+$/, '')).join('/')
  }
  const has = (x: number, y: number) => blocks.some(([a, b]) => a === x && b === y)
  return [
    crop(lines((row, column) => has(column, row))),
    crop(lines((row, column) => has(row, 5 - column))),
    crop(lines((row, column) => has(5 - column, 5 - row))),
    crop(lines((row, column) => has(5 - row, column))),
  ]
}

/** The choices or the cells that are right; for a memory game, all there is to repeat. */
export function rightAnswers(item: MiniItem): number[] {
  const where = <T>(list: T[], test: (value: T, i: number) => boolean) =>
    list.flatMap((value, i) => (test(value, i) ? [i] : []))
  switch (item.game) {
    case 'sequence': {
      if (typeof item.terms[0] === 'number') {
        const next = nextOf(item.terms as number[])
        return where(item.choices as number[], (choice) => next.some((value) => near(value, choice)))
      }
      return where(item.choices, (choice: Term) => follows(item.terms as Glyph[], choice as Glyph))
    }
    case 'odd': {
      const names = item.cells.map(text)
      // Alone, among cells that are all the same.
      return where(names, (name) => names.filter((other) => other === name).length === 1 && new Set(names).size === 2)
    }
    case 'stroop':
      return [item.ink]
    case 'sums': {
      const [a, sign, b] = item.text.split(' ') as [string, string, string]
      const [x, y] = [Number(a), Number(b)]
      const value = { '+': x + y, '−': x - y, '×': x * y, '÷': x / y }[sign]
      return where(item.choices, (choice) => choice === value)
    }
    case 'count': {
      let n = 0
      for (const cell of item.cells) if (cell?.shape === item.target) n++
      return where(item.choices, (choice) => choice === n)
    }
    case 'positions':
      return item.lit
    case 'simon':
      return item.pads
    case 'rotation': {
      const [same] = turnsOf(item.shape)
      return where(item.choices, (choice) => turnsOf(choice).includes(same!))
    }
    case 'difference':
      return where(item.after, (glyph, i) => text(glyph) !== text(item.before[i]!))
  }
}
