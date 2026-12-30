<script lang="ts">
  /** One box for the page: it explains the element with `data-tip` under the mouse or the keyboard. */
  const id = 'tip'
  const patience = 400
  const margin = 8

  let shown = $state.raw<{ target: HTMLElement; text: string } | null>(null)
  let box = $state<HTMLElement>()
  let aimed: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function aim(at: EventTarget | null, delay: number) {
    const target = at instanceof Element ? at.closest<HTMLElement>('[data-tip]') : null
    if (target === aimed) return
    hide()
    aimed = target
    if (target) timer = setTimeout(() => (shown = { target, text: target.dataset['tip']! }), delay)
  }

  /** The element stays aimed at: the box does not come back before the mouse has left it. */
  function hide() {
    clearTimeout(timer)
    shown = null
  }

  /** Below the element, above it when there is no room, and never out of the screen. */
  function place() {
    if (!shown || !box) return
    const around = shown.target.getBoundingClientRect()
    const { width, height } = box.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    const below = around.bottom + margin
    const lowest = clientHeight - height - margin
    // The element itself may be out of the screen, once the page has moved.
    const top = below <= lowest ? below : Math.min(around.top - height - margin, lowest)
    box.style.left = `${Math.max(margin, Math.min(around.left, clientWidth - width - margin))}px`
    box.style.top = `${Math.max(margin, top)}px`
  }

  $effect(() => {
    if (!shown || !box) return
    place()
    // For a screen reader, the box describes the control inside the element.
    const { target } = shown
    const inside = target.contains(document.activeElement) ? document.activeElement : null
    const control = inside ?? target.querySelector('input, button') ?? target
    const own = control.getAttribute('aria-describedby')
    control.setAttribute('aria-describedby', own ? `${own} ${id}` : id)
    return () => {
      if (own) control.setAttribute('aria-describedby', own)
      else control.removeAttribute('aria-describedby')
    }
  })
  $effect(() => () => clearTimeout(timer))
</script>

<svelte:window
  onpointerover={({ target, pointerType }) => pointerType !== 'touch' && aim(target, patience)}
  onpointerdown={hide}
  onfocusin={({ target }) => (target as Element).matches(':focus-visible') && aim(target, 0)}
  onfocusout={() => aim(null, 0)}
  onkeydown={({ key }) => key === 'Escape' && hide()}
  onscrollcapture={place}
  onresize={place}
/>

{#if shown}<div {id} role="tooltip" bind:this={box}>{shown.text}</div>{/if}

<style>
  div {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 10;
    width: max-content;
    max-width: min(24rem, 100vw - 1rem);
    padding: 0.5rem 0.8rem;
    border-radius: 8px;
    background: var(--ink);
    color: var(--bg);
    font-size: 0.95rem;
    line-height: 1.3;
    overflow-wrap: anywhere;
    /* The element that it covers can still be clicked. */
    pointer-events: none;
  }
</style>
