<script lang="ts">
  import type { LadderView } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'
  /** The steps of the rising ladder, on every screen. */
  let { ladder }: { ladder: LadderView } = $props()
  const value = $derived(ladder.points[ladder.step] ?? 0)
</script>

<div class="ladder">
  <ol aria-hidden="true">
    {#each ladder.points as _, i (i)}
      <li
        class={{
          done: i < ladder.step,
          now: i === ladder.step,
          safe: ladder.safe.includes(i + 1),
        }}
      ></li>
    {/each}
  </ol>
  <p class="number">
    <b>{t('forPoints', { n: value })}</b>
    {#if ladder.safe.includes(ladder.step + 1)}<span>{t('safeLevel')}</span>{/if}
    <span class="soft">
      {ladder.climbing > 1
        ? t('climbing', { n: ladder.climbing })
        : t(ladder.climbing === 1 ? 'climbing1' : 'climbing0')}
    </span>
  </p>
</div>

<style>
  .ladder {
    display: grid;
    gap: 0.3em;
    width: 100%;
  }
  ol {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 0.9em;
  }
  li {
    flex: 1;
    height: 50%;
    border-radius: 3px;
    background: var(--lamp-off);
  }
  /* Higher: told apart without the colour. */
  .safe {
    height: 100%;
  }
  .done {
    background: var(--right);
  }
  .now {
    background: var(--lamp);
    outline: 2px solid var(--ink);
  }
  p {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.8em;
    line-height: 1.2;
  }
  p > :last-child {
    margin-left: auto;
  }
</style>
