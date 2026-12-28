<script lang="ts">
  import type { ActionView } from '../../../shared/messages.ts'
  import Badge from './Badge.svelte'
  import { t } from './i18n.svelte.ts'
  /** Who did what to whom, once the question is revealed. */
  let { list }: { list: ActionView[] } = $props()
</script>

{#if list.length > 0}
  <ul aria-label={t('actions')}>
    {#each list as { do: kind, team, target, free, paid, points } (team.id)}
      <li>
        <Badge badge={team.badge} />
        <span>
          {t(`${kind}${points > 0 ? 'Done' : 'Lost'}`, {
            team: team.name,
            target: target?.name ?? '',
            n: points,
          })}
          <small>{free ? t('free') : t('stake', { n: paid })}</small>
        </span>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    display: grid;
    gap: 0.4em;
    width: 100%;
    text-align: left;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5em;
    line-height: 1.2;
  }
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  small {
    opacity: 0.8;
    white-space: nowrap;
  }
</style>
