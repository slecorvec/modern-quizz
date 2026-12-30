<script lang="ts">
  import Axis from './Axis.svelte'
  import { t } from './i18n.svelte.ts'

  /** Items to put in order: drag a line, or tap it, then tap its new place. */
  interface Props {
    items: string[]
    direction: string
    /** Positions in `items`, in the player's order. */
    order: number[]
    disabled: boolean
    onmove: (order: number[]) => void
  }
  let { items, direction, order, disabled, onmove }: Props = $props()

  let list = $state<HTMLElement>()
  /** The item tapped, waiting for its new place. */
  let picked = $state<number | null>(null)
  let dragged = $state<number | null>(null)
  let from: { item: number; x: number; y: number } | null = null

  function move(item: number, place: number) {
    if (order[place] === item) return
    const others = order.filter((other) => other !== item)
    onmove(others.toSpliced(place, 0, item))
  }
  const placeAt = (x: number, y: number): number | null => {
    const line = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-place]')
    return line && list?.contains(line) ? Number(line.dataset['place']) : null
  }

  function down({ clientX: x, clientY: y, isPrimary }: PointerEvent) {
    const place = placeAt(x, y)
    from = isPrimary && !disabled && place !== null ? { item: order[place]!, x, y } : null
  }
  function drag({ clientX: x, clientY: y, pointerId }: PointerEvent) {
    if (!from) return
    if (dragged === null) {
      // A finger is never quite still: below this, it is a tap.
      if (Math.hypot(x - from.x, y - from.y) < 10) return
      dragged = from.item
      picked = null
      // By the list, which stays in place when its lines move.
      list!.setPointerCapture(pointerId)
    }
    const place = placeAt(x, y)
    if (place !== null && !disabled) move(dragged, place)
  }
  function up() {
    from = null
    dragged = null
  }
  function tap(item: number, place: number) {
    if (picked === null) return (picked = item)
    move(picked, place)
    return (picked = null)
  }
</script>

<p class="soft help">{t('howToOrder')}</p>
<Axis {direction} folds>
  <ol
    class="order"
    bind:this={list}
    onpointerdown={down}
    onpointermove={drag}
    onpointerup={up}
    onpointercancel={up}
  >
    {#each order as item, place (item)}
      <li data-place={place}>
        <button
          class={{ dragged: dragged === item }}
          aria-pressed={picked === item}
          {disabled}
          onclick={() => tap(item, place)}
        >
          <b class="number">{place + 1}</b>
          <span>{items[item]}</span>
          <i aria-hidden="true">⠿</i>
        </button>
      </li>
    {/each}
  </ol>
</Axis>

<style>
  .help {
    font-size: 0.9rem;
    line-height: 1.2;
  }
  .order {
    display: grid;
    gap: 0.4rem;
    /* The finger moves the lines, not the page. */
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  button {
    width: 100%;
    height: 100%;
    justify-content: flex-start;
    text-align: left;
    line-height: 1.15;
    padding: 0.3rem 0.7rem;
    touch-action: none;
    cursor: grab;
  }
  b {
    flex: none;
    width: 1.6rem;
    height: 1.6rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--sunken);
    font-weight: 800;
  }
  span {
    flex: 1;
    min-width: 0;
  }
  i {
    color: var(--soft);
    font-style: normal;
  }
  button[aria-pressed='true'],
  .dragged {
    border-color: var(--lamp);
    background: color-mix(in srgb, var(--lamp) 25%, var(--surface));
  }
  .dragged {
    cursor: grabbing;
  }
  @media (orientation: portrait) and (max-height: 600px) {
    .order {
      gap: 0.25rem;
    }
  }
  @media (orientation: landscape) and (max-height: 500px) {
    .help {
      display: none;
    }
    .order {
      grid-template: repeat(3, minmax(48px, auto)) / 1fr 1fr;
      grid-auto-flow: column;
    }
    /* Two lines of text fit in the 48px of a row: three taller rows overflow the screen. */
    button {
      padding-block: 0.2rem;
    }
  }
</style>
