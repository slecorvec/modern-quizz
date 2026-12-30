<script lang="ts">
  import { i18n, t } from '../i18n.svelte.ts'
  import Choices from './Choices.svelte'
  import Glyph from './Glyph.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'count'> = $props()
  /** Out of line, always in the same way: a picture rather than a table. */
  const shift = (i: number, by: number) => `${(((i * by) % 7) - 3) * 4}%`
</script>

<div class={['count', { look: !onpick }]}>
  <p>
    {t('howMany')}
    <span role="img" aria-label={i18n.names.shapes[item.target]}><Glyph shape={item.target} /></span>
  </p>
  <div class="picture" style:--columns={item.columns}>
    {#each item.cells as cell, i (i)}
      <span class={{ target: right && cell?.shape === item.target }}>
        {#if cell}
          <i style:translate="{shift(i, 5)} {shift(i, 3)}"><Glyph {...cell} /></i>
        {/if}
      </span>
    {/each}
  </div>
  <Choices count={item.choices.length} {given} {right} {onpick}>
    {#snippet content(i)}<span class="number">{item.choices[i]}</span>{/snippet}
  </Choices>
</div>

<style>
  .count {
    display: grid;
    gap: 0.6rem;
    justify-items: center;
  }
  p {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4em;
    font-size: 1.25rem;
    font-weight: 750;
  }
  .picture {
    --side: min(44px, (100vw - 3rem) / var(--columns));
    display: grid;
    grid-template-columns: repeat(var(--columns), var(--side));
    grid-auto-rows: calc(var(--side) * 0.85);
    padding: 0.4rem;
    border-radius: var(--radius);
    background: var(--surface);
  }
  .picture span {
    display: grid;
    place-items: center;
  }
  .picture :global(svg) {
    width: calc(var(--side) * 0.6);
    height: calc(var(--side) * 0.6);
  }
  .look {
    gap: 0.3em;
    font-size: inherit;
  }
  .look p {
    font-size: 1em;
  }
  .look .picture {
    --side: 1.5em;
    padding: 0.2em;
  }
  .look .target {
    outline: 2px solid var(--right);
    outline-offset: -1px;
    border-radius: 4px;
  }
  .count :global(button) {
    min-height: 52px;
    padding-inline: 0;
  }
  .count :global(.choices) {
    grid-template-columns: repeat(4, 1fr);
  }
  @media (orientation: landscape) and (max-height: 480px) {
    .count :global(.choices) {
      grid-template-columns: 1fr 1fr;
    }
    .count:not(.look) {
      grid-template: auto 1fr / auto minmax(8rem, 1fr);
      gap: 0.4rem 0.8rem;
    }
    .count:not(.look) .picture {
      --side: 38px;
      grid-area: 1 / 1 / -1 / 1;
      align-self: center;
    }
  }
</style>
