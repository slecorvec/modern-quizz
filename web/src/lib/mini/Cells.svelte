<script lang="ts">
  import type { Snippet } from 'svelte'
  import { t } from '../i18n.svelte.ts'
  import { stateOf } from './props.ts'

  /** The cells of a grid: to tap when `onpick` is there. */
  interface Props {
    columns: number
    count: number
    given?: number[]
    right?: number[]
    /** Memory: the cells that are lit. */
    lit?: number[]
    disabled?: boolean
    onpick?: (value: number) => void
    /** What is in a cell, for a screen reader. */
    label?: (i: number) => string
    content?: Snippet<[number]>
  }
  let {
    columns,
    count,
    given = [],
    right,
    lit = [],
    disabled = false,
    onpick,
    label,
    content,
  }: Props = $props()
</script>

<div class={['cells', { look: !onpick }]} style:--columns={columns}>
  {#each { length: count }, i (i)}
    {const { classes, mark } = $derived(stateOf(i, given, right))}
    {const state = $derived(['cell', classes, { lit: lit.includes(i) }])}
    {#if onpick}
      <button
        class={state}
        {disabled}
        aria-label={t('cellNumber', { n: i + 1, what: label?.(i) ?? '' })}
        onclick={() => onpick(i)}
      >
        {@render content?.(i)}
      </button>
    {:else}
      <span class={state}>
        {@render content?.(i)}
        {#if mark}<b>{mark}</b>{/if}
      </span>
    {/if}
  {/each}
</div>

<style>
  .cells {
    --side: min(var(--most, 60px), (100vw - 2rem) / var(--columns) - 4px);
    display: grid;
    grid-template-columns: repeat(var(--columns), var(--side));
    grid-auto-rows: var(--side);
    gap: 4px;
    justify-content: center;
  }
  .look {
    --side: 1.9em;
    gap: 0.15em;
  }
  .cell {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 0;
    padding: 0;
    border: 2px solid var(--line);
    border-radius: 8px;
    background: var(--surface);
  }
  button.cell :global(svg) {
    width: 2rem;
    height: 2rem;
  }
  .look .cell :global(svg) {
    width: 1.2em;
    height: 1.2em;
  }
  button.cell:disabled {
    opacity: 1;
  }
  .lit,
  .chosen {
    background: var(--lamp);
    border-color: var(--lamp);
  }
  .good {
    outline: 3px solid var(--right);
  }
  .bad {
    outline: 3px dashed var(--wrong);
  }
  .cell b {
    position: absolute;
    right: -0.1em;
    bottom: -0.35em;
    padding: 0 0.15em;
    border-radius: 4px;
    background: var(--surface);
    font-size: 0.8em;
    line-height: 1.1;
  }
  .good b {
    color: var(--right);
  }
  .bad b {
    color: var(--wrong);
  }
  @media (orientation: landscape) and (max-height: 480px) {
    .cells:not(.look) {
      --side: min(var(--most, 60px), (100dvh - 2.5rem) / 5 - 4px);
    }
  }
</style>
