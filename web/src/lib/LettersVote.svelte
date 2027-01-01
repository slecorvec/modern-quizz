<script lang="ts">
  import type { VoteView } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** "Categories": this phone says which of the unknown words are valid, at its own pace. */
  interface Props {
    vote: VoteView
    team: boolean
    onvote: (word: number, ok: boolean) => void
    ondone: () => void
  }
  let { vote, team, onvote, ondone }: Props = $props()
</script>

{#if vote.words.length > 0}
  <h1>{t('voteTitle')}</h1>
  <p class="soft" role="status">{t(vote.done ? 'voteDone' : 'voteHelp')}</p>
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
  {#if !vote.done}<button class="end" onclick={ondone}>{t('voteEnd')}</button>{/if}
{:else}
  <h1>{t('voteOthers')}</h1>
  <p class="soft">{t('voteNone')}</p>
{/if}
{#if vote.own.length > 0}
  <section>
    <h2>{t(team ? 'voteOwnTeam' : 'voteOwn')}</h2>
    <ul>
      {#each vote.own as { category, text }, i (i)}
        <li class="own"><p><small class="soft">{category}</small><b>{text}</b></p></li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  h1 {
    font-size: clamp(1.25rem, 5.6vw, 1.75rem);
  }
  h2 {
    font-size: 1.05rem;
  }
  section {
    display: grid;
    gap: 0.4rem;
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
    padding: 0.2rem 0.2rem 0.2rem 0.6rem;
    background: var(--surface);
    border-radius: var(--radius);
  }
  li p {
    display: grid;
    line-height: 1.15;
  }
  li b {
    font-size: 1.1rem;
  }
  li button {
    min-height: 52px;
    padding: 0;
    font-size: 1.4rem;
  }
  /* Nothing to tap: others judge it. */
  .own {
    grid-template-columns: minmax(0, 1fr);
    padding-block: 0.4rem;
    background: none;
    border: 2px dashed var(--line);
  }
  .end {
    align-self: center;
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
