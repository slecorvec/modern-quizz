/**
 * The beats of a countdown, which tell the time left without looking: every two seconds, then every
 * second, then twice per second.
 */
export const beatAt = (left: number): number =>
  left > 10 ? Math.ceil(left / 2) * 2 : left > 5 ? Math.ceil(left) : Math.ceil(left * 2) / 2

/** From 0 at the start to 1 at the last beat: they go up. */
export const rise = (beat: number, total: number): number =>
  Math.max(0, (total - beat) / (total - 0.5))
