import type { Note } from './notes.ts'

/** Turns notes into sound: each one is filtered, and several at once never saturate. */
export class Synth {
  private readonly context: BaseAudioContext
  private readonly bus: AudioNode
  private readonly master: GainNode
  /** A few harmonics, as a small bell. */
  private readonly bell: PeriodicWave

  constructor(context: BaseAudioContext) {
    this.context = context
    this.bus = new DynamicsCompressorNode(context, { threshold: -14, ratio: 6, release: 0.15 })
    this.master = new GainNode(context)
    this.bus.connect(this.master).connect(context.destination)
    this.bell = new PeriodicWave(context, { real: [0, 1, 0, 0.35, 0, 0, 0.12] })
  }

  /** From 0 to 1, the notes already struck included. */
  set volume(volume: number) {
    this.master.gain.value = volume
  }

  /** `wait`: seconds before the first note. */
  play(notes: Note[], wait = 0) {
    for (const note of notes) this.strike(note, this.context.currentTime + wait + note.at)
  }

  private strike({ wave, pitch, to, long, loud, filter, swell }: Note, from: number) {
    const { context } = this
    const oscillator = new OscillatorNode(context, {
      frequency: pitch,
      ...(wave === 'bell' ? { type: 'custom', periodicWave: this.bell } : { type: wave }),
    })
    if (to) {
      oscillator.frequency.setValueAtTime(pitch, from)
      oscillator.frequency.exponentialRampToValueAtTime(to, from + long * 0.6)
    }
    const muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: filter, Q: 0.5 })
    const volume = new GainNode(context, { gain: 0 })
    oscillator.connect(muffle).connect(volume).connect(this.bus)
    const { gain } = volume
    gain.setValueAtTime(0, from)
    if (swell) {
      gain.linearRampToValueAtTime(loud, from + long * 0.25)
      gain.setValueAtTime(loud, from + long * 0.75)
      gain.linearRampToValueAtTime(0, from + long)
    } else {
      gain.linearRampToValueAtTime(loud, from + 0.006)
      gain.exponentialRampToValueAtTime(0.0005, from + long)
    }
    oscillator.start(from)
    oscillator.stop(from + long + 0.02)
  }
}
