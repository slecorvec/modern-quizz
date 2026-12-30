import { rise } from './countdown.ts'

/** `bell`: a wave of our own, of the intermissions only. */
export type Wave = 'triangle' | 'sine' | 'sawtooth' | 'bell'
export type Role = 'tick' | 'tock' | 'pulse' | 'tension' | 'bell' | 'tune'

/** A note to synthesise. Frequencies in hertz, times in seconds. */
export interface Note {
  role: Role
  wave: Wave
  pitch: number
  /** The pitch it slides to at once: what makes a knock. */
  to?: number
  /** From the beat, or from the start of the tune. */
  at: number
  long: number
  loud: number
  /** Nothing much is heard above this frequency. */
  filter: number
  /** Swells, instead of being struck. */
  swell?: boolean
}

/** How many beats are left after this one: tick and tock take turns, whatever the tempo. */
const after = (beat: number) =>
  beat > 10 ? 15 + (beat - 10) / 2 : beat > 5 ? 10 + beat - 5 : beat * 2
/** Until the next beat. */
const gap = (beat: number) => (beat > 10 ? 2 : beat > 5 ? 1 : 0.5)

/**
 * The clock of a TV quiz: a soft tick-tock and a low pulse, then a heartbeat under a tension that
 * rises.
 */
export function questionNotes(beat: number, total: number): Note[] {
  const up = rise(beat, total)
  const tick = after(beat) % 2 === 0
  // A fifth higher at the end than at the start.
  const pitch = (tick ? 880 : 659) * 1.5 ** up
  const notes: Note[] = [
    {
      role: tick ? 'tick' : 'tock',
      wave: 'triangle',
      pitch,
      at: 0,
      long: 0.09,
      loud: 0.13 + 0.05 * up,
      filter: 2200,
    },
    { role: 'pulse', wave: 'sine', pitch: 130, to: 65, at: 0, long: 0.22, loud: 0.3, filter: 400 },
  ]
  if (beat > 10) return notes
  const last = beat <= 5
  const near = 1 - beat / 10.5
  notes.push(
    {
      ...notes[1]!,
      at: last ? 0.16 : 0.24,
      loud: last ? 0.26 : 0.2,
    },
    {
      role: 'tension',
      wave: 'sawtooth',
      pitch: 110 * 2 ** (1.5 * near),
      at: 0,
      // Into the next one, so that it never stops.
      long: gap(beat) * 1.25,
      loud: (last ? 0.06 : 0.02) + 0.05 * near,
      filter: 500 + 700 * near,
      swell: true,
    },
  )
  return notes
}

const bell = (pitch: number, at: number, loud: number, long = 0.7): Note => ({
  role: 'bell',
  wave: 'bell',
  pitch,
  at,
  long,
  loud,
  filter: 1800,
})

/** Five notes per octave, which never clash, with the jingle of the intermission nor together. */
const scale = [196, 220, 247, 294, 330, 392, 440, 494, 587, 659, 784, 880, 988]

/** Between two questions: soft bells, which climb too. */
export function betweenNotes(beat: number, total: number): Note[] {
  const step = Math.round(rise(beat, total) * (scale.length - 3))
  return [bell(scale[step]!, 0, 0.1), bell(scale[step + 2]!, 0.12, 0.06)]
}

const brass = (pitch: number, at: number, long: number, loud = 0.2): Note => ({
  role: 'tune',
  wave: 'triangle',
  pitch,
  at,
  long,
  loud,
  filter: 3000,
})

export const tunes = {
  /** The answers open: to your phones! */
  phones: [
    brass(523, 0, 0.12),
    brass(784, 0.1, 0.12),
    brass(523, 0.2, 0.12),
    brass(784, 0.3, 0.12),
    brass(1047, 0.4, 0.45, 0.24),
    brass(659, 0.4, 0.45, 0.14),
  ],
  /** Two low notes that fall: nothing else in the game goes down. */
  timesUp: [
    brass(392, 0, 0.3, 0.26),
    brass(311, 0, 0.3, 0.18),
    brass(262, 0.26, 0.7, 0.28),
    brass(196, 0.26, 0.7, 0.22),
  ],
  /** Back to the main screen. */
  intermission: [
    bell(392, 0, 0.11, 0.9),
    bell(494, 0.14, 0.1, 0.9),
    bell(587, 0.28, 0.1, 0.9),
    bell(784, 0.42, 0.12, 1.4),
  ],
  podium: [523, 523, 523, 698, 880, 784, 880, 1047].map((pitch, i) =>
    brass(pitch, i * 0.15, i === 7 ? 0.7 : 0.24),
  ),
} satisfies Record<string, Note[]>
