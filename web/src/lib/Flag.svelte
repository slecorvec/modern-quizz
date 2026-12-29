<script lang="ts">
  import type { FlagReason } from '../../../shared/messages.ts'
  import { i18n, t } from './i18n.svelte.ts'

  interface Props {
    done: boolean
    onflag: (reason?: FlagReason) => void
    /** What is flagged, when it is not the question on screen. */
    title?: string
    /** Shown above the reasons. */
    text?: string
  }
  let { done, onflag, title, text }: Props = $props()
  let reasons = $state(false)

  function flag(reason?: FlagReason) {
    onflag(reason)
    reasons = !reason
  }
</script>

<span class="flag">
  <button
    {title}
    aria-label={title}
    aria-pressed={done}
    onclick={() => (done ? (reasons = !reasons) : flag())}
  >
    ⚑ {done ? t('flagDone') : t('flag')}
  </button>
  {#if reasons}
    <span class="reasons card">
      {#if text}<small>{text}</small>{/if}
      <small class="soft">{t('flagWhy')}</small>
      {#each Object.entries(i18n.names.reasons) as [reason, label] (reason)}
        <button class="quiet" onclick={() => flag(reason as FlagReason)}>{label}</button>
      {/each}
    </span>
  {/if}
</span>

<style>
  .flag {
    position: relative;
  }
  .reasons {
    position: absolute;
    bottom: calc(100% + 0.5rem);
    left: 0;
    width: max-content;
    max-width: min(20rem, 80vw);
    display: grid;
    gap: 0.25rem;
    border: 2px solid var(--line);
    z-index: 3;
  }
  button[aria-pressed='true'] {
    border-color: var(--lamp);
  }
</style>
