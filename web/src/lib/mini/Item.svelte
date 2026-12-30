<script lang="ts">
  import type { Component } from 'svelte'
  import type { Drawn, MiniItem } from '../../../../shared/minigames.ts'
  import Count from './Count.svelte'
  import Difference from './Difference.svelte'
  import Odd from './Odd.svelte'
  import Positions from './Positions.svelte'
  import type { Props } from './props.ts'
  import Rotation from './Rotation.svelte'
  import Sequence from './Sequence.svelte'
  import Simon from './Simon.svelte'
  import Stroop from './Stroop.svelte'
  import Sums from './Sums.svelte'

  /** One component per mini-game, all used in the same way. */
  const components: { [G in Drawn]: Component<Props<G>> } = {
    sequence: Sequence,
    odd: Odd,
    stroop: Stroop,
    sums: Sums,
    count: Count,
    positions: Positions,
    simon: Simon,
    rotation: Rotation,
    difference: Difference,
  }
  let { item, ...rest }: Omit<Props, 'item'> & { item: MiniItem } = $props()
  const Game = $derived(components[item.game] as Component<Props>)
</script>

<Game {item} {...rest} />
