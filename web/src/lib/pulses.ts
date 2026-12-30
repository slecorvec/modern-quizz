/** When a phone vibrates: in milliseconds, a pulse, a silence, a pulse... */
export const pulses = {
  /** The answers open. */
  open: [300, 150, 300],
  /** The end is near, and this player has not answered. */
  hurry: [600],
  /** At the reveal: somebody has attacked the side of the player. */
  attacked: [200, 100, 200, 100, 200],
} as const
export type Pulse = keyof typeof pulses

/** Seconds before the end; a question that lasts twice that or less has no reminder. */
const near = 5

export interface Moment {
  question: number | null
  /** The answers are open, and wait for this player. */
  called: boolean
  /** Seconds, out of the limit. */
  left: number
  limit: number
  attacked: boolean
}

/** Given each moment of a game in turn, says what the phone must make felt then. */
export function pulseWatch(): (now: Moment) => Pulse | null {
  let called = false
  let attacked = false
  /** The question whose end does not have to be recalled any more. */
  let recalled: number | null = null
  return (now) => {
    const before = { called, attacked }
    ;({ called, attacked } = now)
    if (attacked && !before.attacked) return 'attacked'
    if (!called) return null
    const late = now.left <= near && now.limit > 2 * near && recalled !== now.question
    if (late) recalled = now.question
    if (!before.called) return 'open'
    return late ? 'hurry' : null
  }
}
