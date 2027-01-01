import type { Attachment } from 'svelte/attachments'

/** Smaller changes of the height are the bars of the browser. */
const least = 150
/** For the keyboard to slide in. */
const patience = 700

/** The greatest height seen for each width, that is without a keyboard, in portrait and landscape. */
const tallest = new Map<number, number>()
function measure() {
  const { width, height } = visualViewport!
  tallest.set(Math.round(width), Math.max(height, tallest.get(Math.round(width)) ?? 0))
}
if (typeof visualViewport !== 'undefined' && visualViewport) {
  measure()
  visualViewport.addEventListener('resize', measure)
}
const shown = () => {
  if (!visualViewport) return true
  const { width, height } = visualViewport
  return (tallest.get(Math.round(width)) ?? 0) - height > least
}

/**
 * A text field of a phone. Touched while it is locked, before the answers open, it has the focus without
 * a keyboard; some phones then never open it, since touching a field that has the focus changes nothing
 * for them. The focus is taken away and given back: at the opening, then at each touch without a keyboard.
 * `tell`: whether the keyboard has come after that, for the journal.
 */
export const keyboard = (tell: (ok: boolean) => void): Attachment<HTMLInputElement> => (field) => {
  let touched = false
  let focused = false
  /** It types although the page keeps its height: a floating keyboard, or a real one. */
  let types = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function again() {
    field.blur()
    field.focus()
    clearTimeout(timer)
    timer = setTimeout(() => tell(shown() || types), patience)
  }
  const down = ({ pointerType }: PointerEvent) => {
    touched = pointerType === 'touch'
    focused = document.activeElement === field
  }
  const click = () => {
    if (touched && focused && !field.readOnly && !types && !shown()) again()
  }
  const input = () => (types ||= !shown())
  const unlocked = new MutationObserver(() => {
    if (touched && !field.readOnly && document.activeElement === field && !shown()) again()
  })
  field.addEventListener('pointerdown', down)
  field.addEventListener('click', click)
  field.addEventListener('input', input)
  unlocked.observe(field, { attributeFilter: ['readonly'] })
  return () => {
    clearTimeout(timer)
    unlocked.disconnect()
    field.removeEventListener('pointerdown', down)
    field.removeEventListener('click', click)
    field.removeEventListener('input', input)
  }
}
