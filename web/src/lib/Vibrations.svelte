<script lang="ts">
  import { t } from './i18n.svelte.ts'
  import { vibration } from './vibration.svelte.ts'

  /** `joining`: no place is taken yet, so there is none to get back in the other browser. */
  let { joining = false }: { joining?: boolean } = $props()
</script>

{#if vibration.able}
  <div>
    <label>
      <input
        type="checkbox"
        role="switch"
        checked={vibration.on}
        onchange={({ currentTarget }) => vibration.set(currentTarget.checked)}
      />
      <span></span>
      {t('vibrations')}
    </label>
    {#if vibration.on}<small class="soft">{t('vibrationsHelp')}</small>{/if}
  </div>
{:else if vibration.elsewhere}
  <div class="elsewhere">
    <small class="soft">{t(joining ? 'chromeWhy' : 'vibrationsElsewhere')}</small>
    <a class="button" href={vibration.chrome}>{t('chromeOpen')}</a>
  </div>
{/if}

<style>
  div {
    display: grid;
    justify-items: center;
    max-width: 24rem;
    line-height: 1.3;
    text-align: center;
  }
  .elsewhere {
    gap: 0.5rem;
  }
  label {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 48px;
    font-weight: 650;
  }
  /* Over the whole line, for the finger; the switch is drawn next to it. */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  span {
    flex: none;
    width: 3.25rem;
    height: 1.9rem;
    border: 2px solid var(--line);
    border-radius: 99px;
    /* The dot is on the left when it is off. */
    background: radial-gradient(circle at 0.8rem 50%, var(--soft) 0.55rem, transparent 0.6rem) var(--sunken);
  }
  input:checked + span {
    border-color: var(--lamp);
    background: radial-gradient(circle at calc(100% - 0.8rem) 50%, var(--on-lamp) 0.55rem, transparent 0.6rem)
      var(--lamp);
  }
  input:focus-visible + span {
    outline: 3px solid var(--lamp);
    outline-offset: 2px;
  }
</style>
