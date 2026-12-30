<script lang="ts">
  import type { OwnWord } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** "Categories", at the reveal: the words of this player, by category; none without an answer. */
  let { categories, words }: { categories: string[]; words: OwnWord[] } = $props()
</script>

<ul>
  {#each words as { text, state, points }, i (i)}
    <li>
      <small class="soft">{categories[i]}</small>
      {#if state === 'accepted'}
        <b>{text}</b><b class="number good">+{points}</b>
      {:else if state === 'empty'}
        <span class="soft">{t('noWord')}</span><span class="number soft">0</span>
      {:else}
        <span><s>{text}</s> <i>{t(state === 'misfit' ? 'wordMisfit' : 'wordRefused')}</i></span>
        <b class="number bad">0</b>
      {/if}
    </li>
  {:else}
    <li>{t('noWord')}</li>
  {/each}
</ul>

<style>
  ul {
    display: grid;
    gap: 0.5rem;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0 0.75rem;
    line-height: 1.2;
  }
  small {
    grid-column: 1 / -1;
  }
  .good {
    color: var(--right);
  }
  .bad,
  i {
    color: var(--wrong);
  }
</style>
