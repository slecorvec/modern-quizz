<script lang="ts">
  import type { VoteView } from '../../../shared/messages.ts'
  import { i18n, t } from './i18n.svelte.ts'

  /** "Categories": this phone says which of the unknown words are valid. */
  let { vote, onvote }: { vote: VoteView; onvote: (word: number, ok: boolean) => void } = $props()

  const done = $derived(vote.words.every(({ said }) => said !== null))
  const own = $derived(
    new Intl.ListFormat(i18n.lang).format(vote.own.map((text) => t('quoted', { text }))),
  )
</script>

{#if vote.words.length > 0}
  <h1>{t('voteTitle')}</h1>
  <p class="soft" role="status">{t(done ? 'voteDone' : 'voteHelp')}</p>
  <ul>
    {#each vote.words as { id, category, text, said } (id)}
      <li>
        <p><small class="soft">{category}</small><b>{text}</b></p>
        <button
          class={{ yes: said === true }}
          aria-pressed={said === true}
          aria-label={t('valid', { word: text })}
          onclick={() => onvote(id, true)}>✓</button
        >
        <button
          class={{ no: said === false }}
          aria-pressed={said === false}
          aria-label={t('notValid', { word: text })}
          onclick={() => onvote(id, false)}>✗</button
        >
      </li>
    {/each}
  </ul>
{:else}
  <h1>{t('voteOthers')}</h1>
  <p class="soft">{t('voteNone')}</p>
{/if}
{#if own}<p class="card">{t('voteOwn', { list: own })}</p>{/if}

<style>
  h1 {
    font-size: clamp(1.25rem, 5.6vw, 1.75rem);
  }
  ul {
    display: grid;
    gap: 0.4rem;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 56px 56px;
    align-items: center;
    gap: 0.4rem;
    padding-left: 0.6rem;
    background: var(--surface);
    border-radius: var(--radius);
  }
  li p {
    display: grid;
    line-height: 1.15;
    padding-block: 0.2rem;
  }
  li b {
    font-size: 1.1rem;
  }
  button {
    min-height: 52px;
    padding: 0;
    font-size: 1.4rem;
  }
  .yes {
    background: var(--c);
    border-color: var(--c);
    color: #fff;
  }
  .no {
    background: var(--b);
    border-color: var(--b);
    color: #fff;
  }
</style>
