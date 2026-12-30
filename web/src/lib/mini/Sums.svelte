<script lang="ts">
  import Choices from './Choices.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'sums'> = $props()
</script>

<div class={['sum', { look: !onpick }]}>
  <p class="number">{item.text}{#if !onpick}{' ='}{/if}</p>
  <Choices count={item.choices.length} {given} {right} {onpick}>
    {#snippet content(i)}<span class="number">{item.choices[i]}</span>{/snippet}
  </Choices>
</div>

<style>
  .sum {
    display: grid;
    gap: 1rem;
  }
  p {
    font-weight: 750;
  }
  .sum:not(.look) p {
    display: grid;
    place-items: center;
    min-height: 6rem;
    font-size: 2.6rem;
    font-weight: 800;
  }
  .look {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4em;
  }
</style>
