<script lang="ts">
  import { blockOf, repeated, sizeOf } from '../../../shared/sudoku.ts'
  import { t } from './i18n.svelte.ts'

  /** A sudoku: to fill when `onpick` is there, else to look at. */
  interface Props {
    givens: number[]
    cells?: number[]
    /** Shows it solved; with `cells`, marks the ones that were wrong or missing. */
    solution?: number[]
    /** Shows `cells` instead, with their mistakes. */
    own?: boolean
    picked?: number | null
    disabled?: boolean
    onpick?: (at: number) => void
  }
  let { givens, cells, solution, own = false, picked = null, disabled = false, onpick }: Props = $props()

  const size = $derived(sizeOf(givens))
  const block = $derived(blockOf(size))
  const place = (at: number) => ({ row: Math.floor(at / size), column: at % size })
  const label = (at: number) => {
    const { row, column } = place(at)
    const value = shown[at] || t('empty')
    return t('cell', { row: row + 1, column: column + 1, value })
  }
  const shown = $derived((own ? cells : solution) ?? cells ?? givens)
  const twice = $derived(own && cells && solution ? repeated(cells, solution) : null)
  const kind = (at: number) => {
    const { row, column } = place(at)
    const asked = givens[at] === 0
    const missed = asked && solution && cells && cells[at] !== solution[at]
    return [
      'cell',
      {
        given: !asked,
        asked: asked && solution && cells,
        wrong: missed && own && cells![at],
        missing: missed && own && !cells![at],
        mended: missed && !own,
        twice: twice?.has(at),
        below: row % block.height === 0 && row > 0,
        after: column % block.width === 0 && column > 0,
      },
    ]
  }
</script>

<div class="grid" style:--size={size}>
  {#each shown as value, at (at)}
    {#if onpick}
      <button
        class={kind(at)}
        aria-label={label(at)}
        aria-pressed={picked === at}
        disabled={disabled || givens[at] !== 0}
        onclick={() => onpick(at)}
      >
        {value || ''}
      </button>
    {:else}
      <span class={kind(at)}>{value || ''}</span>
    {/if}
  {/each}
</div>

<style>
  .grid {
    --cell: 48px;
    display: grid;
    grid-template-columns: repeat(var(--size), var(--cell));
    grid-auto-rows: var(--cell);
    justify-content: center;
  }
  .cell {
    font-weight: 700;
    font-size: calc(var(--cell) * 0.5);
    line-height: 1;
    display: grid;
    place-items: center;
    min-height: 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 0;
    background: var(--surface);
    font-variant-numeric: tabular-nums;
  }
  /* Blocks: a thick line on the side of the neighbour. */
  .below {
    border-top: 3px solid var(--ink);
  }
  .after {
    border-left: 3px solid var(--ink);
  }
  button:active:not(:disabled) {
    transform: none;
  }
  .given,
  .given:disabled {
    background: var(--sunken);
    font-weight: 800;
    opacity: 1;
  }
  button:not(.given),
  .asked {
    color: light-dark(#1d5fd1, #8fb8ff);
  }
  button[aria-pressed='true'] {
    background: var(--lamp);
    color: var(--on-lamp);
  }
  /* Filled, framed or hatched: told apart without the colours too. */
  .wrong {
    background: var(--wrong);
    color: var(--surface);
  }
  .mended {
    background: var(--right);
    color: var(--surface);
  }
  .twice {
    box-shadow: inset 0 0 0 3px var(--wrong);
  }
  .missing {
    background: repeating-linear-gradient(45deg, transparent 0 4px, var(--line) 4px 6px);
  }
</style>
