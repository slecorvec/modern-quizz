<script lang="ts">
  import { t } from '../i18n.svelte.ts'
  import Cells from './Cells.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'positions'> = $props()
  let seen = $state(false)
  // A page reloaded once cells have been tapped does not show them again: it finds them just after.
  const showing = $derived(onpick !== undefined && given.length === 0 && !seen)
  $effect(() => {
    const timer = setTimeout(() => (seen = true), item.seconds * 1000)
    return () => clearTimeout(timer)
  })
</script>

<div class="memory">
  {#if onpick}
    <p role="status">
      {showing ? t('watch') : t('yourTurnNow', { n: given.length, total: item.lit.length })}
    </p>
  {/if}
  <Cells
    columns={item.columns}
    count={item.cells}
    {given}
    {right}
    lit={showing || !onpick ? item.lit : []}
    disabled={showing}
    onpick={onpick && ((i) => given.includes(i) || onpick(i))}
  />
</div>

<style>
  .memory {
    display: grid;
    gap: 0.8rem;
    text-align: center;
  }
  p {
    font-size: 1.25rem;
    font-weight: 750;
  }
  /* The largest grid takes all the height. */
  @media (orientation: landscape) and (max-height: 480px) {
    .memory:has(p) {
      grid-template-columns: 5.5rem auto;
      align-items: center;
    }
  }
</style>
