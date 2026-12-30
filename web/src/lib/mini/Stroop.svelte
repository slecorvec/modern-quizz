<script lang="ts">
  import { stroopColours, stroopInks } from '../../../../shared/minigames.ts'
  import { i18n } from '../i18n.svelte.ts'
  import Choices from './Choices.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'stroop'> = $props()
  const nameOf = (i: number) => i18n.names.colours[stroopColours[i]!]
</script>

<div class={['stroop', { look: !onpick }]}>
  <!-- The same card in light and in dark mode: its four colours were chosen for it. -->
  <p style:color={stroopInks[item.ink]}>{nameOf(item.word)}</p>
  <Choices count={stroopColours.length} {given} {right} {onpick}>
    {#snippet content(i)}{nameOf(i)}{/snippet}
  </Choices>
</div>

<style>
  .stroop {
    display: grid;
    gap: 1rem;
  }
  p {
    display: grid;
    place-items: center;
    padding: 0.1em 0.5em;
    border-radius: var(--radius);
    background: #10182b;
    font-weight: 800;
    text-transform: uppercase;
  }
  .stroop:not(.look) p {
    min-height: 7rem;
    font-size: 2.6rem;
  }
  .look {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4em;
  }
  .look p {
    border-radius: 0.4em;
  }
</style>
