<script lang="ts">
  import { clip } from './clip.svelte.ts'

  /**
   * The frame of the video player, which must stay in the page: moved, it would load again.
   * `cropped`: the black bands above and under the picture, where YouTube writes the title, are outside.
   * `inert`: neither the mouse, the keyboard nor a screen reader reach the player, which knows the title.
   */
  let { cropped, away, inert }: { cropped: boolean; away: boolean; inert: boolean } = $props()
  let box = $state<HTMLElement>()
  $effect(() => {
    clip.box = box!
    return () => {
      clip.drop()
      clip.box = null
    }
  })
</script>

<div class={['clip', { cropped, away }]}>
  <div class="box" {inert} bind:this={box}></div>
</div>

<style>
  .clip {
    position: relative;
    flex: none;
    align-self: center;
    /* As large as the height left by the rest of the screen allows; 200 px high in a low window. */
    width: min(100%, max(356px, calc((100dvh - var(--around)) * 16 / 9)));
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: var(--radius);
    background: #000;
  }
  .box {
    position: absolute;
    inset: 0;
  }
  .box :global(iframe),
  .box :global(video) {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
  /* The picture keeps its size: the player only grows upwards and downwards. */
  .cropped .box {
    inset: min(-20%, -64px) 0;
  }
  /* It keeps its size, so that nothing loads again, and takes no room. */
  .away {
    position: fixed;
    top: 0;
    left: 0;
    visibility: hidden;
  }
</style>
