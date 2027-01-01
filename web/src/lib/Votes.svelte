<script lang="ts">
  import { tierNames, type TierListMode } from '../../../shared/tier-list.ts'
  import type { MainLine } from './ballot.svelte.ts'
  import Qr from './Qr.svelte'
  import { publicInfo } from './session.svelte.ts'
  import { t } from './i18n.svelte.ts'

  interface Props {
    line: MainLine
    mode: TierListMode
    /** Of the two fighters, or nothing. */
    names: string[]
    /** What the last vote has decided. */
    last: { name: string; choice: string; votes: string } | null
    seconds: number
  }
  let { line, mode, names, last, seconds = $bindable() }: Props = $props()

  const view = $derived(line.view)
  const address = $derived(`${publicInfo()?.publicUrl ?? location.origin}/${line.code}`)
  const site = $derived(address.replace(/^https?:\/\//, '').slice(0, -line.code.length - 1))
  const choiceName = (choice: number) =>
    mode === 'tiers' ? tierNames[choice]! : mode === 'blind' ? t('votesPlaceShort', { n: choice + 1 }) : (names[choice] ?? '')
  const split = $derived(
    view?.tie && view.votes
      ? view.votes.flatMap((n, choice) => (n > 0 ? [`${choiceName(choice)} ${n}`] : [])).join(' · ')
      : '',
  )
  const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
  const times = [0, 30, 60, 120, 180, 300]
</script>

<section class="card votes" aria-label={t('votes')}>
  <div class="qr"><Qr url={address} /></div>
  <div class="said">
    <p>
      <span class="soft">{t('votesScan')}</span><br />
      <a class="code" href={address} target="_blank" rel="noopener">{site}<wbr /><span>/{line.code}</span></a>
    </p>
    {#if !line.online || !view}
      <p class="soft">{t(line.error === 'full' ? 'votesFull' : 'votesOffline')}</p>
    {:else if view.poll !== null}
      {#if view.people === 0}
        <p class="soft">{t('votesNobody')}</p>
      {:else}
        <p class="number">
          <b>{t('votesCount', { n: view.voted, total: view.people })}</b>
          {#if line.seconds !== null}
            <span class="soft">·</span>
            <span class="soft" role="timer">{line.seconds > 0 ? clock(line.seconds) : t('votesOver')}</span>
          {/if}
        </p>
        {#if view.tie}<p><b>{t('votesTie')}</b> {split}</p>{:else if view.closing}<p>{t('votesClosing')}</p>{/if}
      {/if}
    {/if}
    {#if last}<p class="soft last">{t('votesLast', last)} <span class="number">({last.votes})</span></p>{/if}
  </div>
  <div class="tools">
    <label>
      <span class="soft">{t('votesTime')}</span>
      <select bind:value={seconds}>
        {#each times as n (n)}
          <option value={n}
            >{n === 0 ? t('votesNoTime') : n < 60 ? t('votesSeconds', { n }) : t('votesMinutes', { n: n / 60 })}</option
          >
        {/each}
      </select>
    </label>
    {#if view && view.voted > 0 && !view.tie && view.choice === null}
      <button onclick={() => line.decide()}>{t('votesDecide')}</button>
    {/if}
  </div>
</section>

<style>
  .votes {
    display: grid;
    grid-template-columns: clamp(6.5rem, 9vw, 14rem) minmax(0, 1fr);
    gap: 0.4rem 0.9rem;
    align-items: start;
    padding: 0.75rem;
    min-width: 0;
  }
  .said {
    display: grid;
    gap: 0.35rem;
    min-width: 0;
    font-size: clamp(0.95rem, 1vw, 2rem);
    overflow-wrap: anywhere;
  }
  /* The code is typed: never cut. */
  .code span {
    white-space: nowrap;
  }
  .code {
    color: inherit;
    font-size: 1.1em;
    font-weight: 800;
  }
  .last {
    font-size: 0.95em;
  }
  .tools {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
  }
  label {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
</style>
