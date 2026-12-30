<script lang="ts">
  import type { DuelView, SideView } from '../../../shared/messages.ts'
  import Badge from './Badge.svelte'
  import { t } from './i18n.svelte.ts'
  /** The two sides of a duel, face to face: marked once they have answered, then the winner. */
  let { duel, large = false }: { duel: DuelView; large?: boolean } = $props()
</script>

{#snippet one(side: SideView, role: 'challenger' | 'opponent')}
  <b class={['side', { won: duel.winner === role, lost: duel.winner && duel.winner !== role }]}>
    <span>
      {#if side.badge !== null}<Badge badge={side.badge} />{/if}
      {side.name}
    </span>
    {#if duel.answered?.[role]}<small class="pop">✓ {t('duelAnswered')}</small>{/if}
    {#if duel.winner === role}<small class="pop">★ {t('duelWon')}</small>{/if}
  </b>
{/snippet}

<div class={['duel', { large }]}>
  {@render one(duel.challenger, 'challenger')}
  <i aria-hidden="true">VS</i>
  {@render one(duel.opponent, 'opponent')}
</div>

<style>
  .duel {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.6em;
    width: 100%;
    text-align: center;
    line-height: 1.15;
  }
  .side {
    display: grid;
    align-content: center;
    justify-items: center;
    height: 100%;
    padding: 0.4em 0.5em;
    border: 3px solid var(--line);
    border-radius: var(--radius);
    background: var(--sunken);
    overflow-wrap: anywhere;
  }
  .won {
    border-color: var(--lamp);
  }
  .lost {
    opacity: 0.75;
  }
  i {
    font-style: normal;
    font-weight: 800;
    padding: 0.2em 0.5em;
    border-radius: 99px;
    background: var(--lamp);
    color: var(--on-lamp);
  }
  small {
    font-size: 0.7em;
  }
  .large {
    font-size: 1.9em;
  }
  .large small {
    font-size: 0.5em;
  }
</style>
