<script lang="ts">
  import type { Snippet } from 'svelte'
  import { stateOf } from './props.ts'

  /** The answers of an item, side by side. Once revealed, only the right one and the player's. */
  interface Props {
    count: number
    given: number[]
    right?: number[]
    onpick?: (value: number) => void
    label?: (i: number) => string
    content: Snippet<[number]>
  }
  let { count, given, right, onpick, label, content }: Props = $props()
  const all = $derived(Array.from({ length: count }, (_, i) => i))
</script>

{#if onpick}
  <div class="choices">
    {#each all as i (i)}
      <button aria-label={label?.(i)} onclick={() => onpick(i)}>{@render content(i)}</button>
    {/each}
  </div>
{:else}
  {#each all.filter((i) => right?.includes(i) || given.includes(i)) as i (i)}
    {const { classes, mark } = $derived(stateOf(i, given, right))}
    <span class={['one', classes]}>{mark} {@render content(i)}</span>
  {/each}
{/if}

<style>
  .choices {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.6rem;
    width: 100%;
  }
  button {
    min-height: 60px;
    font-size: 1.4rem;
    font-weight: 750;
  }
  .one {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    font-weight: 750;
  }
  .good {
    color: var(--right);
  }
  .bad {
    color: var(--wrong);
    text-decoration: line-through;
  }
</style>
