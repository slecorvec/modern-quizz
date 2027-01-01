import { betweenNotes, questionNotes, tunes, type Note } from './notes.ts'
import { recall, remember } from './i18n.svelte.ts'
import { Synth } from './synth.ts'

const memory = 'quiz.volume'
/** What a browser had kept; the whole volume at first. */
const readVolume = () => {
  const kept = Number.parseFloat(recall(memory) ?? '')
  return kept >= 0 && kept <= 1 ? kept : 1
}

/** Which countdown is running: that of a question, or the one that leads to the next. */
export type Countdown = 'question' | 'between'

/** Short sounds made on the spot: no file, no rights. */
class Sound {
  on = $state(true)
  /** The browser plays nothing until somebody clicks or types on the page. */
  blocked = $state(true)
  /** From 0 to 1; that of the music and of the clips too. */
  volume = $state(readVolume())
  private context: AudioContext | null = null
  private synth: Synth | null = null
  /** Somebody has used the button of this tab: no other tab changes it any more. */
  private chosen = false

  /** One tab per game has the sound: one opened while another plays it starts switched off. */
  join(code: string) {
    const context = (this.context = new AudioContext())
    this.synth = new Synth(context)
    this.synth.volume = this.volume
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
    this.chosen = true
    if (this.on && this.blocked) return
    this.on = !this.on
    this.play([tunes.phones[0]!])
  }

  setVolume(volume: number) {
    this.volume = volume
    if (this.synth) this.synth.volume = volume
    remember(memory, String(volume))
  }

  /** What a game sounds like, in five seconds: to be heard from the back of the room before the start. */
  async test() {
    this.chosen = true
    this.on = true
    await this.context?.resume()
    this.blocked = this.context?.state !== 'running'
    // Tapped again, it starts once the one before is over.
    const now = performance.now()
    if (now < this.tested) return
    this.tested = now + 5000
    this.play(tunes.phones)
    for (const beat of [7, 6, 5]) this.play(questionNotes(beat, 10), 8.2 - beat)
    this.play(tunes.intermission, 4)
  }
  private tested = 0

  private play(notes: Note[], wait = 0) {
    if (this.on && !this.blocked) this.synth?.play(notes, wait)
  }

  /** The answers open, or a vote; `wait`: as below. */
  phones = (wait = 0) => this.play(tunes.phones, wait)
  timesUp = () => this.play(tunes.timesUp)
  /** After "time's up", when it has just rung. */
  intermission = (wait = 0) => this.play(tunes.intermission, wait)
  podium = () => this.play(tunes.podium)

  beat(countdown: Countdown, beat: number, total: number) {
    this.play((countdown === 'question' ? questionNotes : betweenNotes)(beat, total))
  }
}
export const sound = new Sound()
