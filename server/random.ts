import { randomBytes, randomInt } from 'node:crypto'

const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ' // no I, L or O: read aloud or copied by hand

const word = (length: number) =>
  Array.from({ length }, () => letters[randomInt(letters.length)]).join('')

export const makeCode = () => word(4)
export const makeRecovery = () => word(6)
export const makeKey = (bytes: number) => randomBytes(bytes).toString('base64url')

/** What a mini-game is drawn from. */
export const makeSeed = () => randomInt(2 ** 32)

export function shuffle<T>(items: readonly T[]): T[] {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}

/** Two nicknames that differ only by case, accents or spaces are the same. */
export const nickKey = (nick: string) =>
  nick
    .normalize('NFKD')
    .replace(/[\p{M}\p{Z}]/gu, '')
    .toLowerCase()
