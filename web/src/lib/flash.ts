/** Seen from the corner of the eye, on every phone: an iPhone never vibrates. */
export function flash(times: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const veil = document.createElement('div')
  veil.className = 'flash'
  document.body.append(veil)
  const frames = [{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }]
  void veil.animate(frames, { duration: 450, iterations: times }).finished.finally(() => veil.remove())
}
