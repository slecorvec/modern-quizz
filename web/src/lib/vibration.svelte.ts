import { recall, remember } from './i18n.svelte.ts'
import { pulses, pulseWatch, type Moment, type Pulse } from './pulses.ts'

const name = 'quiz.vibration'

/**
 * No browser of an iPhone offers it. Firefox on Android no longer does; before, it answered that it had
 * vibrated, but never did. The others ask that the page has been touched since it was opened.
 */
class Vibration {
  readonly able = typeof navigator.vibrate === 'function' && !/Firefox/.test(navigator.userAgent)
  /** Another browser of the same phone would vibrate. */
  readonly elsewhere = /Android.*Firefox/.test(navigator.userAgent)
  /** This page in Chrome. Android alone understands such a link. */
  readonly chrome = `intent://${location.host}${location.pathname}#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;end`
  on = $state(recall(name) !== 'off')
  private tell: (ok: boolean) => void = () => {}

  /** Switched on, it vibrates at once: the player checks that it can be felt. */
  set(on: boolean) {
    this.on = on
    remember(name, on ? null : 'off')
    if (on) this.play('open')
  }
  /** Tells whether the browser has accepted, which does not prove that it is felt. */
  private play(pulse: Pulse) {
    if (this.able && this.on) this.tell(navigator.vibrate([...pulses[pulse]]))
  }
  /**
   * To be called while a component is created: follows the game as long as it is on screen. `tell`: the
   * reply of the browser, for the journal.
   */
  follow(moment: () => Moment, tell: (ok: boolean) => void) {
    const watch = pulseWatch()
    this.tell = tell
    $effect(() => {
      const pulse = watch(moment())
      if (pulse) this.play(pulse)
    })
  }
}
export const vibration = new Vibration()
