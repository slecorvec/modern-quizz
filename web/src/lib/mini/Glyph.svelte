<script lang="ts">
  import type { Glyph, Shape } from '../../../../shared/minigames.ts'

  /** A symbol of the mini-games. */
  let { shape, turn = 0, ink = null }: Pick<Glyph, 'shape'> & Partial<Glyph> = $props()

  const paths: Record<Shape, string> = {
    circle: 'M12 2a10 10 0 1 1 0 20a10 10 0 1 1 0-20z',
    square: 'M3 3h18v18H3z',
    triangle: 'M12 2L23 21.5H1z',
    star: 'M12 1.5l3.2 6.8 7.3 1-5.4 5.1 1.4 7.4L12 18.2l-6.5 3.6 1.4-7.4L1.5 9.3l7.3-1z',
    plus: 'M8.5 2h7v6.5H22v7h-6.5V22h-7v-6.5H2v-7h6.5z',
    hexagon: 'M12 1.5L21.5 7v10L12 22.5 2.5 17V7z',
    drop: 'M12 1.5s7.5 8.3 7.5 13.2a7.5 7.5 0 0 1-15 0C4.5 9.8 12 1.5 12 1.5z',
    arrow: 'M12 1.5L22 12.5h-6.5v10h-7v-10H2z',
    heart:
      'M12 21.5S2 15 2 8.5A5.5 5.5 0 0 1 12 5.3 5.5 5.5 0 0 1 22 8.5C22 15 12 21.5 12 21.5z',
    moon: 'M20.5 15.5A9.5 9.5 0 1 1 10 2.2a7.6 7.6 0 0 0 10.5 13.3z',
    flag: 'M4 1.5h3V3h14l-4.5 5L21 13H7v9.5H4z',
  }
</script>

<svg viewBox="0 0 24 24" aria-hidden="true" class={ink === null ? '' : `ink${ink}`}>
  <path d={paths[shape]} transform="rotate({turn * 90} 12 12)" />
</svg>

<style>
  svg {
    width: 1.5em;
    height: 1.5em;
    flex: none;
    display: block;
  }
  path {
    fill: currentColor;
  }
  .ink0 {
    color: light-dark(#1d5fd1, #7fb0ff);
  }
  .ink1 {
    color: light-dark(#bd3b17, #ff9a70);
  }
  .ink2 {
    color: light-dark(#0b7a54, #4fd1a0);
  }
  .ink3 {
    color: light-dark(#92286f, #f08fd0);
  }
</style>
