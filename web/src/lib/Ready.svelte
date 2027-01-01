<script lang="ts">
  import type { HostView, ReadyView } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** Who is ready to go on, among those who are there: a colour and a mark. In a crowd, only who is missing. */
  let { ready, people }: { ready: ReadyView; people: HostView['people'] } = $props()
  const most = 10
  const named = 5
  const here = $derived(people.filter((one) => one.here))
  const missing = $derived(here.filter((one) => !one.ready))
  const shown = $derived(here.length <= most ? here : missing.slice(0, named))
  const more = $derived(here.length <= most ? 0 : missing.length - shown.length)
</script>

{#if ready.total > 0}
  <div class="ready">
    <b class="number">{t('readyCount', { n: ready.count, total: ready.total })}</b>
    <ul>
      {#each shown as { id, nick, ready: yes } (id)}
        <li class={{ yes }}>
          <span role="img" aria-label={yes ? t('readyYes') : t('readyNo')}>{yes ? '✓' : '…'}</span>
          {nick}
        </li>
      {/each}
      {#if more > 0}<li class="more">{t('readyMore', { n: more })}</li>{/if}
    </ul>
  </div>
{/if}

<style>
  .ready {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3em 0.5em;
    font-size: 0.8em;
  }
  /* The names follow the count on its line. */
  ul {
    display: contents;
  }
  li {
    padding: 0.05em 0.6em;
    border: 2px solid var(--line);
    border-radius: 99px;
    color: var(--soft);
  }
  .yes {
    border-color: var(--right);
    color: var(--right);
    font-weight: 750;
  }
  .more {
    border-color: transparent;
  }
</style>
