<script lang="ts">
  import type { PlanStep } from '../../../shared/messages.ts'
  import { i18n, t } from './i18n.svelte.ts'

  /** Where the game is, at a ranking: what is over, what comes next, and how much is left. */
  let { steps, at }: { steps: PlanStep[]; at: number } = $props()
  const next = $derived(steps.findIndex(({ round }) => round > at))
  const name = ({ kind, game }: PlanStep) => (game ? i18n.names.games[game].name : i18n.names.kinds[kind!].name)
</script>

<ol class="trail" aria-label={t('planTitle')}>
  {#each steps as step, i (`${step.round}${step.game ?? ''}`)}
    <li
      class={{ over: step.round <= at, next: i === next, mini: step.game }}
      aria-current={i === next ? 'step' : undefined}
      title={name(step)}
    >
      <span role="img" aria-label={name(step)}>{step.round <= at ? '✓' : step.game ? '◆' : step.round + 1}</span>
    </li>
  {/each}
</ol>

<style>
  .trail {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.35em;
    font-size: 0.75em;
    font-weight: 700;
  }
  li {
    display: grid;
    place-items: center;
    min-width: 1.9em;
    height: 1.9em;
    border: 2px solid var(--line);
    border-radius: 99px;
  }
  .mini:not(.next) {
    border-color: transparent;
    min-width: 1.2em;
  }
  .over {
    color: var(--soft);
    background: var(--sunken);
  }
  .next {
    border-color: var(--lamp);
    background: var(--lamp);
    color: var(--on-lamp);
  }
</style>
