<script lang="ts">
  /** The timer: a row of studio lamps going out one after the other. */
  interface Props {
    left: number
    total: number
    /** Not running yet: unseen, but its room is kept. */
    waiting?: boolean
  }
  let { left, total, waiting = false }: Props = $props()
  const count = $derived(Math.max(1, Math.min(30, Math.round(total))))
  const lit = $derived(Math.ceil((left / total) * count))
</script>

<div class={['lamps', { last: left <= 5, waiting }]} role="timer" aria-label="{Math.ceil(left)} s">
  <span class="bulbs" aria-hidden="true">
    {#each { length: count }, i (i)}<i class={{ lit: i < lit }}></i>{/each}
  </span>
  <b class="number" aria-hidden="true">{Math.ceil(left)}</b>
</div>

<style>
  .lamps {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .waiting {
    visibility: hidden;
  }
  .bulbs {
    flex: 1;
    display: flex;
    gap: clamp(1px, 0.4vw, 5px);
    min-width: 0;
  }
  i {
    flex: 1;
    height: clamp(8px, 1.6vmin, 16px);
    border-radius: 99px;
    background: var(--lamp-off);
  }
  i.lit {
    background: var(--lamp);
  }
  .last i.lit {
    background: var(--wrong);
  }
  b {
    min-width: 2ch;
    text-align: right;
    font-size: 1.5rem;
    font-weight: 800;
  }
</style>
