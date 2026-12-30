<script lang="ts">
  import { t } from './i18n.svelte.ts'
</script>

<!-- On a phone, between two questions: what matters is on the main screen. -->
<p class="look">
  <svg viewBox="0 0 24 20" aria-hidden="true">
    <rect x="1.5" y="1.5" width="21" height="13" rx="2.5" /><path d="M7 18.5h10" />
  </svg>
  {t('lookUp')}
</p>

<style>
  .look {
    justify-self: center;
    align-self: center;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.2rem 0.9rem;
    border-radius: 99px;
    background: var(--ink);
    color: var(--bg);
    font-weight: 700;
    line-height: 1.25;
  }
  svg {
    flex: none;
    width: 1.3rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: round;
  }
</style>
