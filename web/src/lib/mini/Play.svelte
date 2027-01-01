<script lang="ts">
  import { cut, slotsOf, totalOf, type MiniItem } from '../../../../shared/minigames.ts'
  import Item from './Item.svelte'

  /** A mini-game on a phone: one item after the other, at the pace of the player. */
  interface Props {
    items: MiniItem[]
    /** All the answers so far, one after the other. */
    play: number[]
    open: boolean
    onplay: (play: number[]) => void
  }
  let { items, play, open, onplay }: Props = $props()

  const parts = $derived(cut(items, play))
  const at = $derived(parts.findIndex((given, i) => given.length < slotsOf(items[i]!)))
  const total = $derived(totalOf(items))

  /** What has just appeared under the finger cannot be tapped yet: a double tap answers once. */
  let fresh = $state(true)
  $effect(() => {
    void at
    fresh = true
    const timer = setTimeout(() => (fresh = false), 200)
    return () => clearTimeout(timer)
  })
  function pick(value: number) {
    // The last one is on its way.
    if (!open || play.length >= total) return
    onplay([...play, value])
  }
</script>

<div class="play">
  <ol aria-hidden="true">
    {#each items as _, i (i)}<li class={{ done: at < 0 || i < at, now: i === at }}></li>{/each}
  </ol>
  {#if items[at]}
    {#key at}
      <div inert={fresh}><Item item={items[at]} given={parts[at]!} first={at === 0} onpick={pick} /></div>
    {/key}
  {/if}
</div>

<style>
  .play {
    display: grid;
    gap: 0.8rem;
    align-content: start;
  }
  ol {
    display: flex;
    gap: 4px;
  }
  li {
    flex: 1;
    height: 6px;
    border-radius: 99px;
    background: var(--lamp-off);
  }
  .done {
    background: var(--soft);
  }
  .now {
    background: var(--lamp);
  }
</style>
