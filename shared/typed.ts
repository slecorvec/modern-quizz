/** Comparison of typed answers: docs/round-types.md, "Typed answers". */

const article = /^(?:le|la|les|l|un|une|des|du|the|a|an) (?=.)/

export function normalise(text: string): string {
  const words = text
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(article, '')
  // "Command & Conquer", "Command and Conquer": the link word never decides.
  return words.replace(/ (?:et|and)(?= )/g, '').replaceAll(' ', '')
}

/** Letters missing, added, replaced or swapped with their neighbour. */
export function distance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...new Array<number>(b.length).fill(0),
  ])
  for (let j = 0; j <= b.length; j++) rows[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      let best = Math.min(
        rows[i - 1]![j]! + 1,
        rows[i]![j - 1]! + 1,
        rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, rows[i - 2]![j - 2]! + 1)
      }
      rows[i]![j] = best
    }
  }
  return rows[a.length]![b.length]!
}

const allowedErrors = (length: number) => (length <= 3 ? 0 : length <= 6 ? 1 : 2)
const digits = (text: string) => (text.match(/\p{N}+/gu) ?? []).join(' ')

export function judgeTyped(
  text: string,
  accepted: string[],
  wrong: string[] = [],
): 'right' | 'close' | 'wrong' {
  const given = normalise(text)
  if (!given) return 'wrong'
  const targets = accepted.map(normalise)
  if (targets.includes(given)) return 'right'
  // "24" is enough for "24 ans": the unit is in the question.
  const quantity = (target: string) => /^(\p{N}+)\p{L}+$/u.exec(target)?.[1]
  if (targets.some((target) => quantity(target) === given)) return 'right'

  let nearest = Infinity
  for (const target of targets) {
    if (digits(target) !== digits(given)) continue
    const errors = distance(given, target)
    if (errors <= allowedErrors(target.length)) nearest = Math.min(nearest, errors)
  }
  if (nearest === Infinity) return 'wrong'
  const wrongIsNearer = wrong.some((choice) => distance(given, normalise(choice)) <= nearest)
  return wrongIsNearer ? 'wrong' : 'close'
}
