/**
 * A number typed on a phone, in French or in English; null when it is not one. A single separator
 * followed by three digits is taken for thousands, unless zero comes before it.
 * Sixteen digits or more are not a guess any more, and the server would refuse them.
 */
export function readNumber(text: string): number | null {
  const typed = text.replace(/[\s'’]/g, '')
  if (!/^\d[\d.,]{0,14}$/.test(typed)) return null
  const signs = [...typed.matchAll(/[.,]/g)]
  const last = signs.at(-1)
  const grouped = /^[1-9]\d{0,2}([.,])\d{3}(\1\d{3})*$/.test(typed)
  if (!last || grouped) return Number(typed.replace(/[.,]/g, ''))
  // Whatever comes before the decimal sign is grouped by the other one.
  const [whole, decimals] = [typed.slice(0, last.index), typed.slice(last.index + 1)]
  const other = last[0] === '.' ? ',' : '.'
  if (signs.length > 1 && !new RegExp(`^\\d{1,3}(\\${other}\\d{3})+$`).test(whole)) return null
  return Number(`${whole.replaceAll(other, '')}.${decimals || 0}`)
}
