<script lang="ts">
  import type { ActionView } from '../../../shared/messages.ts'
  import Badge from './Badge.svelte'
  import { t } from './i18n.svelte.ts'
  /** Who did what to whom, once the question is revealed. */
  let { list, most = Infinity }: { list: ActionView[]; most?: number } = $props()
  /** Those that moved the most points. */
  const shown = $derived(
    list.length > most ? list.toSorted((a, b) => b.points - a.points).slice(0, most) : list,
  )
  const more = $derived(list.length - shown.length)
</script>

{#if list.length > 0}
  <ul aria-label={t('actions')}>
    {#each shown as { do: kind, team, target, duel, paid, points }}
      <li>
        {#if team.badge !== null}<Badge badge={team.badge} />{/if}
        <span>
          {t(`${duel ? 'duelDouble' : kind}${points > 0 ? 'Done' : 'Lost'}`, {
            team: team.name,
            target: target?.name ?? '',
            n: points,
          })}
          {#if paid}<small>{t('stake', { n: paid })}</small>{/if}
        </span>
      </li>
    {/each}
    {#if more > 0}<li>{t(more === 1 ? 'actionsMore1' : 'actionsMore', { n: more })}</li>{/if}
  </ul>
{/if}

<style>
  ul {
    display: grid;
    /* Side by side on the main screen. */
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20em), 1fr));
    gap: 0.4em 1em;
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
