/** Short sounds made on the spot: no file, no rights. Off until the admin switches them on. */
class Sound {
  on = $state(false)
  private context: AudioContext | null = null

  toggle() {
    this.on = !this.on
    if (this.on) {
      this.context ??= new AudioContext()
      void this.context.resume()
      this.notes([660], 0.08)
    }
  }

  private notes(frequencies: number[], each: number, type: OscillatorType = 'triangle') {
    const { context } = this
    if (!this.on || !context) return
    frequencies.forEach((frequency, i) => {
      const at = context.currentTime + i * each
      const oscillator = new OscillatorNode(context, { type, frequency })
      const gain = new GainNode(context, { gain: 0 })
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(0.18, at + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.001, at + each * 1.6)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(at)
      oscillator.stop(at + each * 1.7)
    })
  }

  start = () => this.notes([523, 659, 784], 0.11)
  tick = () => this.notes([880], 0.05, 'square')
  reveal = () => this.notes([392, 523, 659, 1047], 0.1)
  podium = () => this.notes([523, 523, 523, 698, 880, 784, 880, 1047], 0.15)
}
export const sound = new Sound()
