<script lang="ts">
  import { langs } from '../../../shared/types.ts'
  import { i18n, t } from './i18n.svelte.ts'
</script>

<div role="group" aria-label={t('language')}>
  {#each langs as lang (lang)}
    <button class="quiet" aria-pressed={i18n.lang === lang} onclick={() => i18n.set(lang)}>
      {lang.toUpperCase()}
    </button>
  {/each}
</div>

<style>
  div {
    display: flex;
  }
  button {
    min-width: 48px;
    padding: 0.25rem;
  }
  button[aria-pressed='true'] {
    color: var(--ink);
    text-decoration: underline;
    text-decoration-thickness: 3px;
    text-underline-offset: 6px;
    text-decoration-color: var(--lamp);
  }
</style>
