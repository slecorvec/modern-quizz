<script lang="ts">
  import { stepAt } from '../../../shared/chain.ts'
  import { t } from './i18n.svelte.ts'

  /** Chain of memory: its questions one after the other, on the main screen as on the phones. */
  interface Props {
    steps: string[]
    /** Seconds that each one is shown. */
    each: number
    /** Seconds before the answers open. */
    left: number
  }
  let { steps, each, left }: Props = $props()
  const at = $derived(stepAt(steps.length, each, left))
</script>

<div class="steps">
  <p class="number">{t('stepOf', { n: at + 1, total: steps.length })}</p>
  {#key at}<p class="step pop" aria-live="polite">{steps[at]}</p>{/key}
  <p class="dots" aria-hidden="true">
    {#each steps, i (i)}<i class={{ on: i <= at }}></i>{/each}
  </p>
  <p class="soft">{t('keepInMind')}</p>
</div>

<style>
  .steps {
    display: grid;
    gap: 0.6em;
    justify-items: center;
    text-align: center;
    margin-block: auto;
  }
  .step {
    display: grid;
    align-content: center;
    min-height: 3.6em;
    font-size: 1.7em;
    font-weight: 800;
    line-height: 1.2;
    text-wrap: balance;
  }
  .dots {
    display: flex;
    gap: 0.4em;
  }
  i {
    width: 0.8em;
    height: 0.8em;
    border-radius: 50%;
    background: var(--lamp-off);
  }
  .on {
    background: var(--lamp);
  }
</style>
