<script lang="ts">
  import { breakSteps } from '../../../shared/rules.ts'
  import { t } from './i18n.svelte.ts'

  /** How long a break lasts: a rules file can ask for a time that is not among the steps. */
  let { id, label, tip, value, onset }: {
    id: string
    label: string
    tip?: string
    value: number
    onset: (seconds: number) => void
  } = $props()
  const shorter = $derived(breakSteps.findLast((step) => step < value))
  const longer = $derived(breakSteps.find((step) => step > value))
  const minutes = $derived(Math.floor(value / 60))
  const seconds = $derived(Math.round(value % 60))
  const said = $derived(
    [minutes > 0 && `${minutes} min`, (seconds > 0 || minutes === 0) && `${seconds} s`].filter(Boolean).join(' '),
  )
</script>

<div class="break" data-tip={tip}>
  <label for={id}>{label}</label>
  <span class="stepper">
    <button
      aria-label={t('shorter')}
      aria-describedby={id}
      disabled={shorter === undefined}
      onclick={() => onset(shorter!)}>−</button
    >
    <output {id} class="number">{said}</output>
    <button
      aria-label={t('longer')}
      aria-describedby={id}
      disabled={longer === undefined}
      onclick={() => onset(longer!)}>+</button
    >
  </span>
</div>

<style>
  .break,
  .stepper {
    display: flex;
    align-items: center;
  }
  .break {
    justify-content: space-between;
    gap: 0.75rem;
  }
  label {
    font-weight: 750;
  }
  output {
    min-width: 6.5ch;
    text-align: center;
    font-size: 1.1rem;
    font-weight: 800;
  }
  button {
    width: 48px;
    padding: 0;
    font-size: 1.25rem;
  }
  @media (min-width: 1100px) and (pointer: fine) {
    button {
      min-height: 32px;
    }
  }
</style>
