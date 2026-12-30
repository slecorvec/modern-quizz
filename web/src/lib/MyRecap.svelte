<script lang="ts">
  import type { Me, PlayerRecap } from '../../../shared/messages.ts'
  import Actions from './Actions.svelte'
  import Badge from './Badge.svelte'
  import { i18n, number, t } from './i18n.svelte.ts'
  import { themeName } from './session.svelte.ts'
  /** The game of one player and of their team, on their phone. */
  let { recap, me }: { recap: PlayerRecap; me: Me } = $props()

  const seconds = (value: number | null) =>
    value === null ? '–' : `${number(Math.round(value * 10) / 10)} s`
  const signed = (points: number) =>
    points > 0 ? `+${points}` : points < 0 ? `−${-points}` : '0'
  const duels = $derived.by(() => {
    const { won, lost, nobody } = recap.duels ?? { won: 0, lost: 0, nobody: 0 }
    return [
      won > 0 && t(won > 1 ? 'duelsWonMore' : 'duelsWon', { n: won }),
      lost > 0 && t(lost > 1 ? 'duelsLostMore' : 'duelsLost', { n: lost }),
      nobody > 0 && t('duelsNobody', { n: nobody }),
    ].filter(Boolean)
  })
  const made = $derived(recap.actions.filter(({ team }) => team.id === me.side))
  const suffered = $derived(recap.actions.filter(({ team }) => team.id !== me.side))
</script>

{#snippet deeds()}
  {#if made.length > 0}
    <h3>{t(me.team ? 'actionsMade' : 'actionsMine')}</h3>
    <Actions list={made} />
  {/if}
  {#if suffered.length > 0}
    <h3>{t(me.team ? 'actionsSuffered' : 'attacksOnMe')}</h3>
    <Actions list={suffered} />
  {/if}
{/snippet}

<div class="card">
  <h2>{t('yourAnswers')}</h2>
  <ul class="tiles">
    <li><b>{recap.right}</b> {t('nRight')}</li>
    {#if recap.partial > 0}<li><b>{recap.partial}</b> {t('nPartial')}</li>{/if}
    <li><b>{recap.missed}</b> {t('nWrong')}</li>
    <li><b>{recap.silent}</b> {t('nSilent')}</li>
  </ul>
  <dl>
    {#if recap.average !== null}
      <div><dt>{t('average')}</dt><dd>{seconds(recap.average)}</dd></div>
    {/if}
    {#if recap.streak > 1}
      <div><dt>{t('bestStreak')}</dt><dd>{recap.streak}</dd></div>
    {/if}
    {#if recap.duels}<div><dt>{t('myDuels')}</dt><dd>{duels.join(', ')}</dd></div>{/if}
    {#if recap.bestKind}
      <div><dt>{t('bestKind')}</dt><dd>{i18n.names.kinds[recap.bestKind].name}</dd></div>
    {/if}
    {#if recap.bestQuestion}
      {const { text, points } = $derived(recap.bestQuestion)}
      <div class="long"><dt>{t('bestQuestion')}</dt><dd>{text} <b>{signed(points)}</b></dd></div>
    {/if}
  </dl>
</div>

{#if recap.team}
  <div class="card">
    <h2>{#if me.team}<Badge badge={me.team.badge} /> {me.team.name}{/if}</h2>
    <table>
      <thead>
        <tr>
          <th scope="col">{t('member')}</th>
          <th scope="col">{t('colRight')}</th>
          <th scope="col">{t('colTime')}</th>
          <th scope="col">{t('colCounted')}</th>
        </tr>
      </thead>
      <tbody>
        {#each recap.team.mates as { nick, right, average, counted, best } (nick)}
          <tr class={{ best }}>
            <th scope="row">{nick}{#if best}{' '}<small>★ {t('topMate')}</small>{/if}</th>
            <td>{right}</td>
            <td>{seconds(average)}</td>
            <td>{counted}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="soft help">{t('countedHelp')}</p>
    {@render deeds()}
  </div>
{:else if recap.actions.length > 0}
  <div class="card">
    <h2>{t('actions')}</h2>
    {@render deeds()}
  </div>
{/if}

{#if recap.rounds.length > 0}
  <div class="card">
    <h2>{t('byRound')}</h2>
    <ol>
      {#each recap.rounds as { index, kind, theme, points, token, pot } (index)}
        <li>
          <span class="number soft">{index + 1}</span>
          <span>
            {i18n.names.kinds[kind].name}
            {#if theme}<small>{themeName(theme)}</small>{/if}
            {#if pot}<small>{t('pot')}</small>{/if}
            {#if token}<small>{t('tokenUsed')}</small>{/if}
          </span>
          <b class="number">{signed(points)}</b>
        </li>
      {/each}
      {#if recap.star}
        <li>
          <span class="soft">★</span>
          <span>{t('star')}<small>{recap.star.answer}</small></span>
          <b class="number">{signed(recap.star.points)}</b>
        </li>
      {/if}
    </ol>
  </div>
{/if}

<style>
  .card {
    display: grid;
    /* A long word never widens the card. */
    grid-template-columns: minmax(0, 1fr);
    gap: 0.7rem;
    width: 100%;
    text-align: left;
    overflow-wrap: anywhere;
  }
  h2 {
    font-size: 1.2rem;
  }
  h3 {
    font-size: 1rem;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(4rem, 1fr));
    gap: 0.4rem;
  }
  .tiles li {
    display: grid;
    padding: 0.4rem 0.2rem;
    border-radius: 8px;
    background: var(--sunken);
    text-align: center;
    font-size: 0.85rem;
    line-height: 1.2;
  }
  .tiles b {
    font-size: 1.6rem;
  }
  dl {
    display: grid;
    gap: 0.5rem;
    margin: 0;
  }
  dl div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 1rem;
  }
  dl .long {
    display: block;
  }
  dt,
  small {
    color: var(--soft);
  }
  dd {
    margin: 0;
    font-weight: 700;
  }
  .long dd {
    font-weight: 500;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  thead th {
    color: var(--soft);
    font-size: 0.8rem;
    font-weight: 650;
    overflow-wrap: normal;
  }
  th,
  td {
    padding: 0.4rem 0.3rem;
    text-align: right;
    white-space: nowrap;
  }
  th:first-child {
    text-align: left;
    white-space: normal;
  }
  tbody tr {
    border-top: 1px solid var(--line);
  }
  tbody th {
    font-weight: 600;
  }
  .best {
    background: var(--sunken);
  }
  .best th,
  .best td {
    font-weight: 800;
  }
  .best small {
    white-space: nowrap;
    color: var(--ink);
  }
  .help {
    font-size: 0.85rem;
  }
  ol {
    display: grid;
    gap: 0.4rem;
  }
  ol li {
    display: grid;
    grid-template-columns: 1.4em minmax(0, 1fr) auto;
    gap: 0.5rem;
    align-items: baseline;
    line-height: 1.2;
  }
  ol small {
    display: block;
  }
</style>
