<script lang="ts">
  import type { Snippet } from 'svelte'
  import { endsOf } from '../../../shared/ends.ts'

  /** Timeline: names the two ends of a list, joined by an axis. */
  interface Props {
    /** The sentence of the question, shown as it is when it has no ends to name. */
    direction: string
    /**
     * Small landscape phones: the list goes on in a second column, so the axis lies above it, in the
     * grid of the parent.
     */
    folds?: boolean
    children: Snippet
  }
  let { direction, folds = false, children }: Props = $props()
  const ends = $derived(endsOf(direction))
</script>

{#if ends}
  <div class={['axis', { folds }]}>
    <p class="end first"><i aria-hidden="true">▲</i> {ends[0]}</p>
    {@render children()}
    <p class="end last"><i aria-hidden="true">▼</i> {ends[1]}</p>
  </div>
{:else}
  <p><b>{direction}</b></p>
  {@render children()}
{/if}

<style>
  .axis {
    --rail: 1.3em;
    position: relative;
    display: grid;
    gap: 0.25em;
    padding-left: var(--rail);
  }
  .axis::before {
    content: '';
    position: absolute;
    left: calc(var(--rail) * 0.35 - 1.5px);
    top: 0.9em;
    bottom: 0.9em;
    width: 3px;
    border-radius: 3px;
    background: currentColor;
    opacity: 0.5;
  }
  .end {
    position: relative;
    font-weight: 800;
    line-height: 1.2;
  }
  i {
    position: absolute;
    left: calc(var(--rail) * -1);
    width: calc(var(--rail) * 0.7);
    text-align: center;
    font-style: normal;
  }
  /* On a small phone, everything holds above the button. */
  @media (orientation: portrait) and (max-height: 600px) {
    .folds {
      gap: 0.1rem;
    }
  }
  /* The first row of the grid around it: the two ends, on one line that joins them. */
  @media (orientation: landscape) and (max-height: 500px) {
    .folds {
      display: contents;
    }
    .folds::before {
      display: none;
    }
    .folds > .end {
      grid-row: 1;
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }
    .folds > .last {
      flex-direction: row-reverse;
    }
    .folds > .end::after {
      content: '';
      flex: 1;
      height: 3px;
      border-radius: 3px;
      background: currentColor;
      opacity: 0.5;
    }
    .folds i {
      position: static;
      width: auto;
      rotate: -90deg;
    }
  }
</style>
