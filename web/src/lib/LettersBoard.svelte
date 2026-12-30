<script lang="ts">
  import type { DoubtView, FoundView } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** "Categories", on the main screen: the letter, then the words being judged, then the results. */
  interface Props {
    letter: string
    categories: string[]
    doubts: DoubtView[] | null
    found: FoundView[] | null
  }
  let { letter, categories, doubts, found }: Props = $props()
</script>

{#snippet rest(n: number)}
  {#if n > 0}<li class="soft">{t('moreWords', { n })}</li>{/if}
{/snippet}

{#if found}
  <dl class="found">
    {#each found as { category, words, more, refused, moreRefused } (category)}
      <dt>{category}</dt>
      <dd>
        <ul>
          {#each words as { text, points, nicks, more: others } (text)}
            <li>
              <b>{text}</b>
              <small>{nicks.join(', ')}{others > 0 ? ` +${others}` : ''}</small>
              <b class="number points">+{points}</b>
            </li>
          {/each}
          {@render rest(more)}
          {#each refused as text (text)}
            <li class="refused" aria-label={t('refusedWord', { word: text })}>✗ <s>{text}</s></li>
          {/each}
          {@render rest(moreRefused)}
          {#if words.length + refused.length === 0}<li class="soft none">{t('noWord')}</li>{/if}
        </ul>
      </dd>
    {/each}
  </dl>
{:else if doubts}
  <p class="soft">{t('voteBoard')}</p>
  <dl>
    {#each doubts as { category, words, more } (category)}
      <dt>{category}</dt>
      <dd>
        <ul>
          {#each words as text (text)}<li><b>{text}</b></li>{/each}
          {@render rest(more)}
        </ul>
      </dd>
    {/each}
  </dl>
{:else}
  <div class="asked">
    <p class="letter" aria-hidden="true">{letter}</p>
    <ul class="names">
      {#each categories as category (category)}<li>{category}</li>{/each}
    </ul>
  </div>
{/if}

<style>
  .asked {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.5em 2em;
  }
  .letter {
    font-size: 9em;
    font-weight: 800;
    line-height: 1;
    padding: 0 0.3em;
    border-radius: var(--radius);
    background: var(--lamp);
    color: var(--on-lamp);
  }
  .names {
    display: grid;
    gap: 0.35em;
    font-size: 1.3em;
    font-weight: 700;
  }
  .names li {
    background: var(--sunken);
    border-radius: var(--radius);
    padding: 0.15em 0.8em;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(6em, 22%) minmax(0, 1fr);
    align-items: center;
    gap: 0.5em 0.8em;
    margin: 0;
  }
  dt {
    font-weight: 700;
    line-height: 1.15;
  }
  dd {
    margin: 0;
  }
  dd ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3em;
    line-height: 1.2;
  }
  dd li {
    background: var(--sunken);
    border-radius: 0.8em;
    padding: 0.2em 0.7em;
  }
  .found ul {
    font-size: 0.85em;
  }
  .points {
    color: var(--right);
  }
  .refused {
    color: var(--wrong);
  }
  .none {
    background: none;
  }
  @media (max-width: 640px) {
    dl {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.3em;
    }
    dd + dt {
      margin-top: 0.4em;
    }
  }
</style>
