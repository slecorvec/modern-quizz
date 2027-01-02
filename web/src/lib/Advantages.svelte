<script lang="ts">
  import type { PlayerView } from '../../../shared/messages.ts'
  import type { Kind } from '../../../shared/types.ts'
  import { i18n, t } from './i18n.svelte.ts'
  import { themeName } from './session.svelte.ts'

  /** At a ranking, what the last side can do, or has done: first on its phones, above everything else. */
  interface Props {
    view: PlayerView
    /** What has just appeared under the finger cannot be tapped yet. */
    settled: boolean
    onround: (kind: Kind) => void
    ontheme: (theme: string) => void
    onduel: () => void
    /** Why the last duel asked for was refused. */
    problem: string | null
  }
  let { view, settled, onround, ontheme, onduel, problem }: Props = $props()
  const round = $derived(view.roundChoice)
  const theme = $derived(view.themeChoice)
  const choosing = $derived(round && !round.chosen ? 'chooseRound' : theme && !theme.chosen ? 'chooseTheme' : null)
  /** Alone in the game, one chooses without being the last. */
  const alone = $derived(!view.last)
  const later = $derived(view.nextKind === 'ladder' ? 'freeActionLater' : 'freeAction')
</script>

<div class="card">
  <h2>{t(alone ? (choosing ?? 'chooseTheme') : view.me.team ? 'lastTeam' : 'lastMe')}</h2>
  {#if round?.chosen}<p>{t('nextRound')} : <b>{i18n.names.kinds[round.chosen].name}</b></p>{/if}
  {#if choosing && !alone}<p>{t(choosing)}</p>{/if}
  {#if choosing === 'chooseRound'}
    <div class="risks">
      {#each round!.options as kind, i (kind)}
        <button class="main" disabled={!settled} onclick={() => onround(kind)}>
          {i18n.names.kinds[kind].name}
          {#if i === 0}<small>{t('planned')}</small>{/if}
        </button>
      {/each}
    </div>
  {:else if choosing}
    <div class="risks">
      {#each theme!.options as one (one)}
        <button class="main" disabled={!settled} onclick={() => ontheme(one)}>{themeName(one)}</button>
      {/each}
    </div>
  {:else if theme}
    <p>{t('nextTheme')}</p>
    <h3>{themeName(theme.chosen!)}</h3>
  {/if}
  {#if view.duel}
    <p role="status">
      <b>{t('duelAsked', { name: view.duel.challenger.name, other: view.duel.opponent.name })}</b>
    </p>
  {:else if view.rivals}
    <button onclick={onduel}>{t('duelAsk')}</button>
  {/if}
  {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  {#if view.freeAction}<p>{t(view.me.team ? `${later}Team` : later)}</p>{/if}
</div>

<style>
  .card,
  .risks {
    display: grid;
    gap: 0.5rem;
    width: 100%;
  }
  .card {
    padding: 0.75rem;
    border: 3px solid var(--lamp);
  }
  h2 {
    font-size: 1.25rem;
    line-height: 1.15;
  }
  h3 {
    font-size: 1.5rem;
  }
  p {
    line-height: 1.3;
  }
  button {
    width: 100%;
    min-height: 52px;
    gap: 0.5rem;
  }
  small {
    font-weight: 400;
  }
</style>
