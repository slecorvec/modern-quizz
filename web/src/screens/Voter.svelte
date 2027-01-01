<script lang="ts">
  import { choicesOf, type Ballotee } from '../../../shared/ballot.ts'
  import { tierNames } from '../../../shared/tier-list.ts'
  import { VoterLine } from '../lib/ballot.svelte.ts'
  import { i18n, t } from '../lib/i18n.svelte.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'

  /** The phone of somebody who votes on a tier list. */
  const { code }: { code: string } = $props()
  // The address never changes without a new page.
  // svelte-ignore state_referenced_locally
  const line = new VoterLine(code)

  const view = $derived(line.view)
  const poll = $derived(view?.poll ?? null)
  const mine = $derived(view?.mine ?? null)
  /** In the language of this phone. Its picture stays on the main screen: a phone asks nothing from other sites. */
  const wordsOf = (card: Ballotee) => (i18n.lang === 'en' ? { ...card, ...card.en } : card)
  const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
</script>

{#snippet face(card: Ballotee)}
  {const { name, work } = $derived(wordsOf(card))}
  <b class="name">{name}</b>
  {#if work}<span class="soft">{work}</span>{/if}
{/snippet}

<main>
  <header>
    <b class="number">{code}</b>
    {#if poll && line.seconds !== null}
      <span class="soft number" role="timer">{line.seconds > 0 ? clock(line.seconds) : t('votesOver')}</span>
    {/if}
    <LangSwitch />
  </header>

  {#if !line.online || !view}
    {#if line.error === 'no-game' || line.error === 'full'}
      <p class="lead">{line.error === 'full' ? t('ballotFull') : t('ballotNone', { code })}</p>
      <a class="button" href="/">{t('ballotHome')}</a>
    {:else}<p class="soft">{t('ballotOffline')}</p>{/if}
  {/if}
  {#if view && !poll}
    <p class="lead">{t('ballotWait')}</p>
  {:else if view && poll}
    <h1>{poll.question}</h1>
    {#if poll.mode === 'duel'}
      <h2>{t('ballotDuel')}</h2>
      <div class="two">
        {#each poll.cards as card, i (card.name)}
          <button aria-pressed={mine === i} disabled={!line.online} onclick={() => line.choose(i)}
            >{@render face(card)}</button
          >
        {/each}
      </div>
    {:else}
      {const card = $derived(poll.cards[0]!)}
      <div class="card face" role="group" aria-label={wordsOf(card).name}>{@render face(card)}</div>
      <h2>{t(poll.mode === 'tiers' ? 'ballotTier' : 'ballotPlace')}</h2>
      <div class={poll.mode} role="group" aria-label={t('ballotHere')}>
        {#each { length: choicesOf(poll.mode) }, i}
          {const taken = $derived(poll.mode === 'blind' && !poll.free?.includes(i))}
          <button
            class="number"
            style:--tier={poll.mode === 'tiers' ? `var(--tier-${i})` : 'var(--place)'}
            aria-pressed={mine === i}
            aria-label={taken ? `${i + 1}, ${t('ballotTaken')}` : undefined}
            disabled={taken || !line.online}
            onclick={() => line.choose(i)}>{poll.mode === 'tiers' ? tierNames[i] : i + 1}</button
          >
        {/each}
      </div>
    {/if}
    <p class="soft said" role="status">{view.closing ? t('ballotClosing') : mine === null ? '' : t('ballotSaved')}</p>
  {/if}
</main>

<style>
  main {
    --tier-0: #ff7b72;
    --tier-1: #ffb35c;
    --tier-2: #ffe066;
    --tier-3: #9be37a;
    --tier-4: #7cc7ff;
    --place: #ffd166;
    width: min(100% - 1.5rem, 34rem);
    margin: 0 auto;
    padding: 0.5rem 0 1rem;
    display: grid;
    gap: 0.75rem;
    align-content: start;
    min-width: 0;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  header b {
    letter-spacing: 0.15em;
  }
  h1 {
    font-size: 1.5rem;
    overflow-wrap: anywhere;
  }
  h2 {
    font-size: 1.1rem;
  }
  .lead {
    font-size: 1.25rem;
    font-weight: 650;
  }
  .face {
    display: grid;
    gap: 0.35rem;
    align-content: center;
    min-height: clamp(8rem, 24dvh, 14rem);
    padding: 1rem;
    text-align: center;
  }
  .name {
    font-size: clamp(1.7rem, 9vw, 2.4rem);
    font-weight: 800;
    line-height: 1.1;
    overflow-wrap: anywhere;
  }
  .face .soft,
  .two .soft {
    font-size: 1.1rem;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .tiers,
  .blind {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .tiers button,
  .blind button {
    min-height: 3.75rem;
    padding: 0;
    border: 4px solid transparent;
    background: var(--tier);
    color: #14224a;
    font-size: 1.6rem;
    font-weight: 800;
  }
  .blind button:disabled {
    background: none;
    border: 2px dashed var(--line);
    color: var(--soft);
    opacity: 1;
  }
  .two {
    display: grid;
    gap: 0.75rem;
  }
  .two button {
    display: grid;
    gap: 0.35rem;
    align-content: center;
    min-height: clamp(8rem, 25dvh, 14rem);
    padding: 1rem;
    border-width: 4px;
    text-align: center;
  }
  button[aria-pressed='true'] {
    border-color: var(--ink);
    outline: 3px solid var(--lamp);
    outline-offset: 2px;
  }
  .said {
    min-height: 2.7em;
  }
</style>
