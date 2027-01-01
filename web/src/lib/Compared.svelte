<script lang="ts">
  import { placed } from '../../../shared/scoring.ts'
  import Axis from './Axis.svelte'
  import { t } from './i18n.svelte.ts'

  /** Timeline, at the reveal on a phone: the player's order next to the right one, line by line. */
  interface Props {
    /** In the right order. */
    items: { label: string; value: string }[]
    /** As the phone had received them. */
    dealt: string[]
    /** Of the player: positions in `dealt`. */
    order: number[]
    direction: string
  }
  let { items, dealt, order, direction }: Props = $props()

  const right = $derived(placed(items, order, dealt))
</script>

<p><b>{t('wellPlaced', { n: right.filter(Boolean).length, total: right.length })}</b></p>
<Axis {direction}>
  <table>
    <thead>
      <tr><th scope="col">{t('yourOrder')}</th><th scope="col">{t('goodOrder')}</th></tr>
    </thead>
    <tbody>
      {#each items as { label, value }, i (i)}
        <tr>
          <td class={right[i] ? 'good' : 'bad'}>
            <div><b role="img" aria-label={t(right[i] ? 'inPlace' : 'misplaced')}>{right[i] ? '✓' : '✗'}</b> <span>{dealt[order[i]!]}</span></div>
          </td>
          <td>{label} <b class="number">{value}</b></td>
        </tr>
      {/each}
    </tbody>
  </table>
</Axis>

<style>
  table {
    width: calc(100% + 0.6rem);
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0.3rem;
    margin: 0 -0.3rem;
    line-height: 1.15;
    hyphens: auto;
  }
  th {
    font-weight: 700;
    text-align: left;
    color: var(--soft);
  }
  td {
    padding: 0.35rem 0.45rem;
    border-radius: 8px;
    border: 2px solid transparent;
    background: var(--sunken);
  }
  td .number {
    white-space: nowrap;
  }
  /* A flex box of its own: a cell cannot be one. */
  div {
    display: flex;
    gap: 0.4rem;
  }
  span {
    min-width: 0;
  }
  /* The marks are hard to read on the darker background. */
  .good,
  .bad {
    background: var(--surface);
  }
  .good {
    border-color: var(--right);
  }
  .good b {
    color: var(--right);
  }
  .bad {
    border-color: var(--wrong);
  }
  .bad b {
    color: var(--wrong);
  }
  @media (max-width: 379px) {
    table {
      font-size: 0.9rem;
    }
  }
</style>
