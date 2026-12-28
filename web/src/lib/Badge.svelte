<script lang="ts">
  /** A team is told by its symbol and its colour: never by colour alone. */
  let { badge }: { badge: number } = $props()
  const symbols = [
    'M12 1.5l3.2 6.8 7.3 1-5.4 5.1 1.4 7.4L12 18.2l-6.5 3.6 1.4-7.4L1.5 9.3l7.3-1z',
    'M12 21.5S2 15 2 8.5A5.5 5.5 0 0 1 12 5.3 5.5 5.5 0 0 1 22 8.5C22 15 12 21.5 12 21.5z',
    'M14 1L4 14h6.5L9 23l11-13.5h-7z',
    'M20.5 15.5A9.5 9.5 0 1 1 10 2.2a7.6 7.6 0 0 0 10.5 13.3z',
    'M12 1.5s7.5 8.3 7.5 13.2a7.5 7.5 0 0 1-15 0C4.5 9.8 12 1.5 12 1.5z',
    'M2 6l5.5 5L12 3l4.5 8L22 6l-2 14H4z',
    'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z',
    'M12 2L1.5 11.5H5V22h14V11.5h3.5z',
  ]
  const colours = [
    '#1d5fd1',
    '#bd3b17',
    '#0b7a54',
    '#92286f',
    '#8a5a00',
    '#0e7490',
    '#5b3fc4',
    '#4a5568',
  ]
  // Past eight teams the pairs change: 64 different ones.
  const symbol = $derived(symbols[badge % 8])
  const colour = $derived(colours[(badge + Math.floor(badge / 8)) % 8])
</script>

<svg viewBox="-6 -6 36 36" aria-hidden="true" style:background={colour}>
  <path d={symbol} />
</svg>

<style>
  svg {
    width: 1.5em;
    height: 1.5em;
    flex: none;
    border-radius: 30%;
    vertical-align: -0.35em;
  }
  path {
    fill: #fff;
  }
</style>
