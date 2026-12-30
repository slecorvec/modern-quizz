<script lang="ts">
  import { rest, subKey } from '../../../shared/subthemes.ts'
  import { t } from './i18n.svelte.ts'
  import { subthemeName } from './session.svelte.ts'

  interface Props {
    theme: string
    subs: string[]
    on: string[]
    /** Questions with the current settings, by `theme/sub-theme`. */
    counts: ReadonlyMap<string, number>
    open: boolean
    ontoggle: (sub: string) => void
    onunfold: () => void
  }
  const { theme, subs, on, counts, open, ontoggle, onunfold }: Props = $props()
  const count = (sub: string) => counts.get(subKey(theme, sub)) ?? 0
</script>

<button
  class="quiet"
  aria-label={t('subthemes', { on: on.length, n: subs.length })}
  aria-describedby="theme-{theme}"
  aria-expanded={open}
  aria-controls={open ? `subs-${theme}` : undefined}
  data-tip={t('tipSubthemes')}
  onclick={onunfold}
>
  {#if on.length > 0 && on.length < subs.length}
    <span class="number">{on.length}/{subs.length}</span>
  {/if}
  <svg class={{ open }} viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
</button>
{#if open}
  <div id="subs-{theme}" role="group" aria-labelledby="theme-{theme}">
    {#each subs as sub (sub)}
      <label
        class={{ empty: count(sub) === 0 }}
        data-tip={t(sub === rest ? 'tipRest' : 'tipSubtheme', { n: count(sub) })}
      >
        <input type="checkbox" checked={on.includes(sub)} onchange={() => ontoggle(sub)} />
        {sub === rest ? t('rest') : subthemeName(theme, sub)}
        <small class="number">{count(sub)}</small>
      </label>
    {/each}
  </div>
{/if}

<style>
  button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 48px;
    padding: 0 0.5rem;
    margin-right: -0.7rem;
    font-size: 0.85rem;
  }
  svg {
    width: 0.7rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  svg.open {
    rotate: 180deg;
  }
  div {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    padding-bottom: 0.7rem;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 48px;
    padding: 0.25rem 0.8rem;
    border: 2px solid var(--line);
    border-radius: 99px;
    background: var(--surface);
    cursor: pointer;
  }
  label:has(:checked) {
    border-color: var(--lamp);
  }
  .empty {
    color: var(--soft);
    border-style: dashed;
  }
  input {
    accent-color: var(--lamp);
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
  }
  small {
    color: var(--soft);
  }
  @media (min-width: 1100px) and (pointer: fine) {
    label {
      min-height: 32px;
    }
    button {
      min-width: 32px;
      min-height: 30px;
      margin-left: -0.4rem;
    }
  }
</style>
