<script lang="ts">
  import type { ReadyView } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** Once all have tapped it, the game goes on. It stays at the bottom of the screen, under a long reveal. */
  let { ready, on, onset }: { ready: ReadyView; on: boolean; onset: (page: number, on: boolean) => void } = $props()
  /** A finger about to answer must not end the page that has just come. */
  let settled = $state(false)
  $effect(() => {
    void ready.page
    settled = false
    const timer = setTimeout(() => (settled = true), 500)
    return () => clearTimeout(timer)
  })
</script>

<div class="bar">
  <button class={{ main: !on, on }} aria-pressed={on} disabled={!settled} onclick={() => onset(ready.page, !on)}>
    {#if on}<span aria-hidden="true">✓</span>{/if}
    {t('ready')}
    <span class="number count">{ready.count}/{ready.total}</span>
  </button>
</div>

<style>
  /* What one scrolls to, or reaches with the keyboard, is not left under the bar. */
  :global(html:has(main > .bar)) {
    scroll-padding-bottom: 5rem;
  }
  .bar {
    position: sticky;
    bottom: 0;
    z-index: 2;
    padding-block: 0.4rem;
    background: var(--bg);
  }
  button {
    width: 100%;
    gap: 0.6rem;
  }
  .on {
    border-color: var(--right);
    color: var(--right);
    font-weight: 800;
  }
  .count {
    font-weight: 400;
  }
</style>
