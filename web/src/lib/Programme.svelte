<script lang="ts">
  import type { PlanStep } from '../../../shared/messages.ts'
  import { teamRule } from '../../../shared/programme.ts'
  import { defaultRules } from '../../../shared/rules.ts'
  import { briefs } from './briefs.ts'
  import { i18n, t } from './i18n.svelte.ts'
  import { publicInfo } from './session.svelte.ts'

  /** The sequence of the game, with the rules in a few words; on a phone, a plain list. */
  interface Props {
    steps: PlanStep[]
    /** The rules of the teams are said too. */
    teams?: boolean
    /** The last round counts double. */
    double: boolean
    phone?: boolean
  }
  let { steps, teams = false, double, phone = false }: Props = $props()

  const brief = $derived(briefs[i18n.lang])
  const last = $derived(steps.at(-1)?.round)
  const cost = $derived(Math.round((publicInfo()?.rules ?? defaultRules).teams.wrongCost * 100))
  const team = (step: PlanStep) => brief.teams[teamRule(step.kind ?? 'mini')].replace('{n}', String(cost))
  /** What has been explained once is only named afterwards: twenty rounds fit on the screen. */
  const again = (step: PlanStep, at: number) => step.kind && steps.findIndex(({ kind }) => kind === step.kind) < at
  const columns = $derived(steps.length <= 6 ? 3 : steps.length <= 12 ? 4 : 5)
  const size = $derived(steps.length <= 6 ? 1 : steps.length <= 12 ? 0.85 : steps.length <= 20 ? 0.72 : 0.62)
</script>

<ol class={['programme', { phone, dense: steps.length > 12 }]} style:--columns={columns} style:--size={size}>
  {#each steps as step, i (`${step.round}${step.game ?? ''}`)}
    <li class={{ mini: step.game }}>
      <b class="rank number" aria-hidden="true">{step.game ? '◆' : step.round + 1}</b>
      <div>
        <b>
          {step.game ? i18n.names.games[step.game].name : i18n.names.kinds[step.kind].name}
          {#if step.game}<small class="tag">{t('miniGame')}</small>{/if}
          {#if double && step.kind && step.round === last && last > 0}<small class="tag double">×2</small>{/if}
        </b>
        {#if !again(step, i)}
          <p>{step.game ? brief.games[step.game] : brief.kinds[step.kind]}</p>
          {#if teams}<p class="team">{team(step)}</p>{/if}
        {/if}
      </div>
    </li>
  {/each}
</ol>

<style>
  .programme {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15em), 1fr));
    gap: 0.6em;
    font-size: max(0.95rem, calc(var(--size) * 1em));
    line-height: 1.2;
  }
  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.6em;
    align-content: start;
    background: var(--sunken);
    border-radius: var(--radius);
    padding: 0.5em 0.7em;
  }
  li > div {
    display: grid;
    gap: 0.2em;
    align-content: start;
  }
  li b {
    text-wrap: balance;
  }
  p {
    font-size: 0.88em;
  }
  .rank {
    display: grid;
    place-items: center;
    width: 1.9em;
    height: 1.9em;
    border-radius: 50%;
    background: var(--lamp);
    color: var(--on-lamp);
  }
  .mini {
    background: none;
    outline: 2px dashed var(--line);
    outline-offset: -2px;
  }
  .mini .rank {
    background: none;
    color: inherit;
  }
  .team {
    color: var(--soft);
  }
  .tag {
    color: var(--soft);
    font-weight: 400;
    font-size: 0.8em;
  }
  .double {
    padding: 0 0.5em;
    border-radius: 99px;
    background: var(--lamp);
    color: var(--on-lamp);
    font-weight: 800;
  }
  .phone {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
    width: 100%;
    font-size: 1rem;
    text-align: left;
  }
  @media (min-width: 1100px) {
    .programme:not(.phone) {
      grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    }
    /* Down each column, then the next one: no hole beside a long rule. */
    .dense:not(.phone) {
      display: block;
      columns: var(--columns);
      column-gap: 0.6em;
    }
    .dense:not(.phone) li {
      break-inside: avoid;
      margin-bottom: 0.4em;
      /* The longest draws of twenty rounds fit too. */
      padding-block: 0.35em;
    }
  }
</style>
