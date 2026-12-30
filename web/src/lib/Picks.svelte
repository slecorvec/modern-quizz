<script lang="ts">
  import { t } from './i18n.svelte.ts'

  /** Avoid the intruder: one taps the propositions one is sure of. */
  interface Props {
    choices: string[]
    picks: number[]
    /** For each one that fits. */
    points: number
    disabled: boolean
    onchange: (picks: number[]) => void
    onsend: () => void
  }
  let { choices, picks, points, disabled, onchange, onsend }: Props = $props()
  const toggle = (i: number) =>
    onchange(picks.includes(i) ? picks.filter((one) => one !== i) : [...picks, i])
</script>

<p class="help">{t('howToPick')}</p>
<div class="picks">
  {#each choices as choice, i (i)}
    {const on = $derived(picks.includes(i))}
    <button class={{ on }} aria-pressed={on} {disabled} onclick={() => toggle(i)}>
      <i aria-hidden="true">{on ? '✓' : ''}</i><span>{choice}</span>
    </button>
  {/each}
</div>
<button class="main send" disabled={disabled || picks.length === 0} onclick={onsend}>
  {t('send')}
  {#if picks.length > 0}
    <small class="number">{t('pointsShort', { n: picks.length * points })}</small>
  {/if}
</button>

<style>
  .help {
    font-size: 0.95rem;
    line-height: 1.2;
  }
  .picks {
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-auto-rows: 1fr;
    gap: 0.45rem;
    margin-top: auto;
  }
  .picks button {
    justify-content: flex-start;
    min-height: 56px;
    min-width: 0;
    padding: 0.3rem 0.5rem;
    text-align: left;
    line-height: 1.12;
  }
  .picks span {
    min-width: 0;
    overflow-wrap: anywhere;
    hyphens: auto;
  }
  .picks i {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.4rem;
    height: 1.4rem;
    border: 2px solid var(--line);
    border-radius: 6px;
    font-style: normal;
    font-weight: 800;
    line-height: 1;
  }
  .picks .on {
    background: var(--a);
    border-color: var(--a);
    color: #fff;
  }
  .on i {
    background: #fff;
    border-color: #fff;
    color: #14224a;
  }
  .send {
    width: 100%;
  }
  @media (orientation: landscape) and (max-height: 500px) {
    .help {
      display: none;
    }
    .picks {
      grid-template-columns: repeat(3, 1fr);
      margin-top: 0;
    }
    .picks button {
      min-height: 48px;
    }
  }
</style>
