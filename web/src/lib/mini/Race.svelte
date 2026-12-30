<script lang="ts">
  import type { Race } from '../../../../shared/messages.ts'
  import Badge from '../Badge.svelte'
  import { t } from '../i18n.svelte.ts'

  /** How far each side is, then what each one has won. */
  let { race }: { race: Race } = $props()
</script>

<ol class="race">
  {#each race.sides as { name, badge, done, points }, i (`${i} ${name}`)}
    <li>
      <span class="name">{#if badge !== null}<Badge {badge} />{/if} {name}</span>
      <span class="bar" style:--share={done / race.total}></span>
      <b class="number">{done}/{race.total}</b>
      {#if points !== null}<b class="number points">{t('pointsShort', { n: points })}</b>{/if}
    </li>
  {/each}
</ol>

<style>
  .race {
    display: grid;
    gap: 0.35em;
    grid-template-columns: minmax(0, 9em) 1fr auto auto;
    column-gap: 0.6em;
    width: 100%;
    align-content: start;
  }
  li {
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    align-items: center;
  }
  .name {
    font-weight: 700;
  }
  .bar {
    height: 0.7em;
    border-radius: 99px;
    background: linear-gradient(var(--lamp), var(--lamp)) no-repeat 0 / calc(var(--share) * 100%)
      var(--lamp-off);
  }
  .points {
    min-width: 5ch;
    text-align: right;
  }
</style>
