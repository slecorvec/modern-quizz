<script lang="ts">
  import type { TokenView } from '../../../shared/messages.ts'
  import { number, t } from './i18n.svelte.ts'

  /** Bonus token: placed during the intro of a round, or taken back. */
  let { token, gain, team, onplace }: {
    token: TokenView
    gain: number
    team: boolean
    onplace: (on: boolean) => void
  } = $props()

  const times = $derived(number(gain))
</script>

{#if token.by !== null}
  <div class="card" role="status">
    <p><b>{t('tokenPlaced', { gain: times })}</b></p>
    {#if team}<p class="soft">{t('boughtBy', { nick: token.by })}</p>{/if}
    {#if token.own}<button class="quiet" onclick={() => onplace(false)}>{t('tokenBack')}</button>{/if}
  </div>
{:else if token.left > 0}
  <button onclick={() => onplace(true)}>
    <b>{t('tokenPlace')}</b>
    <small>{t(team ? 'tokenHelpTeam' : 'tokenHelp', { gain: times })} {t('tokensLeft', { n: token.left })}</small>
  </button>
{:else}
  <p class="soft">{t('noToken')}</p>
{/if}

<style>
  .card {
    display: grid;
    gap: 0.4rem;
    justify-items: center;
  }
  button:not(.quiet) {
    display: grid;
    gap: 0.2rem;
  }
</style>
