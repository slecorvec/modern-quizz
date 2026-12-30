<script lang="ts">
  import { t } from './i18n.svelte.ts'

  interface Props {
    done: boolean
    onflag: () => void
    /** What is flagged, when it is not the question on screen. */
    title?: string
  }
  let { done, onflag, title }: Props = $props()
</script>

<!-- One tap and it is recorded: nothing else is asked during the game. -->
<button {title} aria-label={title} aria-pressed={done} onclick={() => !done && onflag()}>
  {#if done}✓ {t('flagDone')}{:else}⚑ {t('flag')}{/if}
</button>

<style>
  button[aria-pressed='true'] {
    border-color: var(--lamp);
  }
</style>
