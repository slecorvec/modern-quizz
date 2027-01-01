<script lang="ts">
  import type { Standing } from '../../../shared/messages.ts'
  import Badge from './Badge.svelte'
  import { t } from './i18n.svelte.ts'
  let { list, me = null }: { list: Standing[]; me?: string | null } = $props()
</script>

<ol>
  {#each list as { id, name, team, score, rank, here } (id)}
    <li class={{ me: id === me, away: !here }}>
      <b class="number">{rank}</b>
      <span title={team?.members.join(', ')}>
        {#if team}<Badge badge={team.badge} />{/if}
        {name}{#if !here}{' '}<small><i>({t('away')})</i></small>{/if}
      </span>
      <b class="number">{score}</b>
    </li>
  {/each}
</ol>

<style>
  ol {
    display: grid;
    gap: 0.3em;
    width: 100%;
    text-align: left;
  }
  li {
    display: grid;
    grid-template-columns: 1.8em 1fr auto;
    gap: 0.4em;
    align-items: baseline;
    padding: 0.3em 0.6em;
    border-radius: 8px;
    background: var(--sunken);
  }
  li > b:first-child {
    color: var(--soft);
  }
  span {
    min-width: 0;
    overflow-wrap: anywhere;
    line-height: 1.2;
  }
  .me {
    outline: 3px solid var(--lamp);
  }
  .away {
    color: var(--absent);
  }
  /* A long name then takes two lines: five of them must fit on the main screen. */
  .away span {
    line-height: 1;
  }
</style>
