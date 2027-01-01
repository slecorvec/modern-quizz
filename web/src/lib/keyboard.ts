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
 * A text field of a phone. An iPhone that has given the focus to a locked field never opens its keyboard
 * afterwards, even when the focus is taken away and given back: until the answers open, the fields are
 * disabled, not only read-only. `tell`, for the journal: no keyboard has come after a touch, then it has.
 */
export const keyboard = (tell: (ok: boolean) => void): Attachment<HTMLInputElement> => (field) => {
  let touched = false
  /** It types although the page keeps its height: a floating keyboard, or a real one. */
  let types = false
  let missing = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const down = ({ pointerType }: PointerEvent) => (touched = pointerType === 'touch')
  const click = () => {
    if (!touched) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      const ok = types || shown()
      if (!ok || missing) tell(ok)
      missing = !ok
    }, patience)
  }
  const input = () => (types ||= !shown())
  field.addEventListener('pointerdown', down)
  field.addEventListener('click', click)
  field.addEventListener('input', input)
  return () => {
    clearTimeout(timer)
    field.removeEventListener('pointerdown', down)
    field.removeEventListener('click', click)
    field.removeEventListener('input', input)
  }
}
