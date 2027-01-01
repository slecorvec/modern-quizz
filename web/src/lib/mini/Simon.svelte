<script lang="ts">
  import { i18n, t } from '../i18n.svelte.ts'
  import type { Shape } from '../../../../shared/minigames.ts'
  import Glyph from './Glyph.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick, first = false }: Props<'simon'> = $props()
  /** A pad has a place, a symbol and a colour. */
  const symbols: Shape[] = ['star', 'heart', 'moon', 'drop']
  /** Two lights per second, each one off for a moment so that two equal ones are seen. */
  const [every, off] = [500, 130]
  /** Before the first light: time to look down at the phone, then only to see a new sequence begin. */
  const lead = $derived(first ? 2000 : every)

  let step = $state(-1)
  let dark = $state(false)
  // As for a memory grid: not shown again once it has been started.
  const showing = $derived(onpick !== undefined && given.length === 0 && step < item.pads.length)
  $effect(() => {
    if (!showing) return
    const lasts = step < 0 ? lead : every
    const timers = [
      setTimeout(() => (dark = true), lasts - off),
      setTimeout(() => {
        dark = false
        step++
      }, lasts),
    ]
    return () => timers.forEach(clearTimeout)
  })
  const lit = $derived(showing && !dark ? item.pads[step] : undefined)
</script>

{#if onpick}
  <div class="simon">
    <p role="status">
      {showing ? t('watch') : t('yourTurnNow', { n: given.length, total: item.pads.length })}
    </p>
    <div class="pads">
      {#each symbols as shape, i (shape)}
        <button
          class={['pad', `pad${i}`, { lit: lit === i, waits: showing }]}
          aria-label={i18n.names.shapes[shape]}
          disabled={showing}
          onclick={() => onpick(i)}
        >
          <Glyph {shape} />
        </button>
      {/each}
    </div>
  </div>
{:else}
  <ol>
    {#each item.pads as pad, i (i)}
      {const good = $derived(right === undefined || given.length === 0 || given[i] === pad)}
      <li class={['small', `pad${pad}`]}>
        <Glyph shape={symbols[pad]!} />{#if !good}<b>✗</b>{/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  .simon {
    display: grid;
    gap: 0.8rem;
    text-align: center;
  }
  p {
    font-size: 1.25rem;
    font-weight: 750;
  }
  .pads {
    display: grid;
    grid-template-columns: repeat(2, min(8.5rem, 40vw));
    grid-auto-rows: min(8.5rem, 40vw);
    gap: 0.6rem;
    justify-content: center;
  }
  .pad {
    color: #fff;
    border: 4px solid transparent;
  }
  .pad :global(svg) {
    width: 3rem;
    height: 3rem;
  }
  .pad:disabled {
    opacity: 1;
  }
  .pad0 {
    background: var(--a);
  }
  .pad1 {
    background: var(--b);
  }
  .pad2 {
    background: var(--c);
  }
  .pad3 {
    background: var(--d);
  }
  /* Told by the light, the frame and the size of the symbol. */
  .waits:not(.lit) {
    filter: brightness(0.55);
  }
  .lit,
  .pad:active:not(:disabled) {
    background: var(--lamp);
    color: var(--on-lamp);
    border-color: var(--ink);
    transform: scale(1.04);
  }
  ol {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3em;
  }
  .small {
    position: relative;
    color: #fff;
    border-radius: 0.4em;
    padding: 0.2em;
  }
  .small :global(svg) {
    width: 1.1em;
    height: 1.1em;
  }
  .small b {
    position: absolute;
    right: -0.3em;
    top: -0.5em;
    padding: 0 0.15em;
    border-radius: 4px;
    background: var(--surface);
    color: var(--wrong);
    font-size: 0.8em;
    line-height: 1.2;
  }
  @media (orientation: landscape) and (max-height: 480px) {
    .pads {
      grid-template-columns: repeat(2, 7rem);
      grid-auto-rows: 7rem;
    }
  }
</style>
