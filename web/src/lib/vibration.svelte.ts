import { recall, remember } from './i18n.svelte.ts'
import { flash } from './flash.ts'
import { pulses, pulseWatch, type Moment, type Pulse } from './pulses.ts'

const name = 'quiz.vibration'

/**
 * No browser of an iPhone offers it. Firefox on Android does, and answers that it has vibrated, but
 * never does. The others ask that the page has been touched since it was opened.
 */
class Vibration {
  readonly able = typeof navigator.vibrate === 'function' && !/Firefox/.test(navigator.userAgent)
  on = $state(recall(name) !== 'off')

  /** Switched on, it vibrates at once: the player checks that it can be felt. */
  set(on: boolean) {
    this.on = on
    remember(name, on ? null : 'off')
    if (on) this.play('open')
  }
  private play(pulse: Pulse) {
    if (this.able && this.on) navigator.vibrate([...pulses[pulse]])
  }
  /** To be called while a component is created: follows the game as long as it is on screen, and flashes too. */
  follow(moment: () => Moment) {
    const watch = pulseWatch()
    $effect(() => {
      const pulse = watch(moment())
      if (!pulse) return
      this.play(pulse)
      if (pulse !== 'attacked') flash(pulse === 'open' ? 2 : 1)
    })
  }
}
export const vibration = new Vibration()
