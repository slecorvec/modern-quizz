<script lang="ts">
  import type { Term } from '../../../../shared/minigames.ts'
  import { i18n, number } from '../i18n.svelte.ts'
  import Choices from './Choices.svelte'
  import Glyph from './Glyph.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'sequence'> = $props()
  const nameOf = (term: Term) =>
    typeof term === 'number' ? number(term) : i18n.names.shapes[term.shape]
</script>

{#snippet one(term: Term)}
  {#if typeof term === 'number'}{term}{:else}<Glyph {...term} />{/if}
{/snippet}

<div class={['sequence', { look: !onpick }]}>
  <p>
    {#each item.terms as term, i (i)}<span>{@render one(term)}</span>{/each}
    {#if onpick}<b>?</b>{/if}
  </p>
  <Choices
    count={item.choices.length}
    {given}
    {right}
    {onpick}
    label={(i) => nameOf(item.choices[i]!)}
  >
    {#snippet content(i)}{@render one(item.choices[i]!)}{/snippet}
  </Choices>
</div>

<style>
  .sequence {
    display: grid;
    gap: 1rem;
  }
  p {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.3em 0.7em;
    font-weight: 750;
    font-variant-numeric: tabular-nums;
  }
  .sequence:not(.look) p {
    font-size: 1.5rem;
    min-height: 5.5rem;
  }
  p b {
    color: var(--soft);
  }
  .look {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2em 0.8em;
  }
</style>
