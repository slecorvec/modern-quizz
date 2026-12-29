import { rise } from './countdown.ts'

/** Which countdown is running: that of a question, or the one that leads to the next. */
export type Countdown = 'question' | 'between'

/** Short sounds made on the spot: no file, no rights. */
class Sound {
  on = $state(true)
  /** The browser plays nothing until somebody clicks or types on the page. */
  blocked = $state(true)
  private context: AudioContext | null = null
  /** Somebody has used the button of this tab: no other tab changes it any more. */
  private chosen = false

  /** One tab per game has the sound: one opened while another plays it starts switched off. */
  join(code: string) {
    const context = (this.context = new AudioContext())
    const me = Math.random()
    const channel = new BroadcastChannel(`quiz.sound.${code}`)
    channel.onmessage = ({ data }: MessageEvent<{ from?: number; to?: number }>) => {
      if (data.to === me && !this.chosen) this.on = false
      else if (data.from && this.on && !this.blocked) channel.postMessage({ to: data.from })
    }
    const ask = () => channel.postMessage({ from: me })
    context.onstatechange = () => {
      this.blocked = context.state !== 'running'
      // Another tab may have taken the sound while this one was silent.
      if (!this.blocked && !this.chosen) ask()
    }
    this.blocked = context.state !== 'running'
    ask()
  }

  /**
   * At each click or key, only the first one matters. A key counts once released: the click that it
   * makes on the sound button comes just after, and must still find the sound blocked.
   */
  wake() {
    if (this.blocked) void this.context?.resume()
  }

  toggle() {
    // The button says that a click is needed: this one gives the sound, it does not remove it.
    if (this.on && this.blocked) return
    this.on = !this.on
    this.chosen = true
    this.notes([660], 0.08)
  }

  private notes(frequencies: number[], each: number, type: OscillatorType = 'triangle', loud = 0.18) {
    const { context } = this
    if (!this.on || this.blocked || !context) return
    frequencies.forEach((frequency, i) => {
      const at = context.currentTime + i * each
      const oscillator = new OscillatorNode(context, { type, frequency })
      const gain = new GainNode(context, { gain: 0 })
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(loud, at + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.001, at + each * 1.6)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(at)
      oscillator.stop(at + each * 1.7)
    })
  }

  start = () => this.notes([523, 659, 784], 0.11)
  reveal = () => this.notes([392, 523, 659, 1047], 0.1)
  podium = () => this.notes([523, 523, 523, 698, 880, 784, 880, 1047], 0.15)

  /** A dry tick under the question; a soft double note between two questions. */
  beat(countdown: Countdown, beat: number, total: number) {
    // Two octaves, and louder towards the end.
    const up = rise(beat, total)
    if (countdown === 'question') this.notes([220 * 4 ** up], 0.05, 'square', 0.05 + 0.1 * up)
    else this.notes([196 * 2 ** up, 294 * 2 ** up], 0.09, 'sine', 0.08 + 0.1 * up)
  }
}
export const sound = new Sound()
