<script lang="ts">
  import type { Blocks } from '../../../../shared/minigames.ts'
  import { t } from '../i18n.svelte.ts'
  import Choices from './Choices.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'rotation'> = $props()
  /** In the middle of the same square, whatever its size: they are drawn at the same scale. */
  const place = (blocks: Blocks) => {
    const width = Math.max(...blocks.map(([x]) => x)) + 1
    const height = Math.max(...blocks.map(([, y]) => y)) + 1
    return `translate(${(4 - width) / 2} ${(4 - height) / 2})`
  }
</script>

{#snippet drawing(blocks: Blocks)}
  <svg viewBox="-0.1 -0.1 4.2 4.2" aria-hidden="true">
    <g transform={place(blocks)}>
      {#each blocks as [x, y] (`${x} ${y}`)}
        <rect x={x + 0.04} y={y + 0.04} width="0.92" height="0.92" rx="0.12" />
      {/each}
    </g>
  </svg>
{/snippet}

<div class={['rotation', { look: !onpick }]}>
  <div class="model">{@render drawing(item.shape)}</div>
  {#if !onpick}<span aria-hidden="true">↻</span>{/if}
  <Choices
    count={item.choices.length}
    {given}
    {right}
    {onpick}
    label={(i) => t('shapeNumber', { n: i + 1 })}
  >
    {#snippet content(i)}{@render drawing(item.choices[i]!)}{/snippet}
  </Choices>
</div>

<style>
  .rotation {
    display: grid;
    gap: 0.8rem;
    justify-items: center;
  }
  svg {
    width: 4.6rem;
    height: 4.6rem;
    display: block;
  }
  .model {
    padding: 0.4rem 1.5rem;
    border-radius: var(--radius);
    background: var(--sunken);
  }
  .model svg {
    width: 6rem;
    height: 6rem;
  }
  rect {
    fill: currentColor;
  }
  .look {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5em;
  }
  .look .model {
    padding: 0.2em;
  }
  .look svg {
    width: 2.6em;
    height: 2.6em;
  }
  @media (orientation: landscape) and (max-height: 480px) {
    .rotation:not(.look) {
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
    }
    .model {
      padding: 0.4rem;
    }
  }
</style>
