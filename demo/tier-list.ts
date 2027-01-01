import type { BrowserContext, Page } from '@playwright/test'
import { deal, rank, sourceOf, win, type Character, type Table } from '../shared/tier-list.ts'
import characters from '../web/src/lib/characters.json' with { type: 'json' }

/** Only those whose picture is free, from Wikimedia Commons: these screens are published. */
const free = (characters as Character[]).filter(({ image }) => image?.startsWith('commons'))
const names = free.map(({ name }) => name)
/** The page of each picture: its author and its licence, which a screen only links to. */
export const credits = free.map((card) => ({ name: card.name, url: sourceOf(card)! }))

/** A tier list well under way. */
export function tiers(): Table {
  let table = deal('tiers', names.toReversed(), 20)
  for (const [i, tier] of [0, 1, 0, 2, 1, 3, 0, 2, 4, 1, 2, 3, 1].entries()) table = rank(table, tier, table.pile[0]!, i === 6 ? table.tiers[0]![0] : undefined)
  return table
}
/** A tournament in its second round. */
export function tournament(): Table {
  let table = deal('duel', names, 16)
  for (const votes of [[4, 2], [1, 5], [3, 2], [5, 1], [2, 4], [6, 0], [1, 4], [4, 2], [5, 1], [2, 3]]) table = win(table, votes[0]! > votes[1]! ? 0 : 1, votes)
  return table
}

/** Opens the page on a ranking, and phones that vote on it; all of them but the first one do. */
export async function openTierList(context: BrowserContext, address: string, table: Table, phones: Page[], choices: number[]) {
  await context.addInitScript((kept) => localStorage.setItem('quiz.tierList', kept), JSON.stringify({ table, question: 0, counts: { tiers: 20, duel: 16 }, seconds: 60 }))
  const page = await context.newPage()
  await page.goto(`${address}/tier-list`, { waitUntil: 'domcontentloaded' })
  const code = (await page.locator('.votes .code').textContent())!.slice(-5)
  for (const phone of phones) await phone.goto(`${address}/${code}`)
  for (const [i, phone] of phones.slice(1).entries()) await phone.locator('.tiers button, .two button').nth(choices[i]!).click()
  // The pictures come from Wikimedia: when it does not answer, the initials are shown instead.
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => console.warn('Some pictures are missing'))
  return page
}
