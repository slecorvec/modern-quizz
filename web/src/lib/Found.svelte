<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { Solution } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** Avoid the intruder, chain of memory: what was right, line by line. */
  interface Props {
    solution: Solution
    /** Avoid the intruder: the six propositions. */
    choices?: string[] | undefined
    /** For each line: what the player did there, on a phone only. */
    own?: { right: boolean; text?: string | undefined }[] | null
    /** At the end of each line, on the main screen only. */
    count?: Snippet<[number]>
  }
  let { solution, choices = [], own = null, count }: Props = $props()
  const fits = $derived(choices.filter((label) => label !== solution.intruder))
</script>

{#if solution.steps}
  <ol class="found">
    {#each solution.steps as { text, answer }, i (i)}
      <li>
        {#if own}<b class={own[i]!.right ? 'good' : 'bad'}>{own[i]!.right ? '✓' : '✗'}</b>{/if}
        <span>{i + 1}. {text} <b>{answer}</b>
          {#if own && !own[i]!.right && own[i]!.text}<small>({own[i]!.text})</small>{/if}
        </span>
        {#if count}<small class="number end">{@render count(i)}</small>{/if}
      </li>
    {/each}
  </ol>
{:else}
  <p class="intruder">{t('intruder')} : <b>{solution.intruder}</b></p>
  <p>{t('theyFit')} : {fits.join(', ')}</p>
{/if}

<style>
  .found {
    display: grid;
    gap: 0.25em;
    line-height: 1.25;
  }
  li {
    display: flex;
    align-items: baseline;
    gap: 0.5em;
  }
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .good {
    color: var(--right);
  }
  .bad {
    color: var(--wrong);
  }
  .end {
    margin-left: auto;
    white-space: nowrap;
  }
  .intruder {
    font-size: 1.25em;
    line-height: 1.2;
  }
</style>
