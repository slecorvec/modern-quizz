<script lang="ts">
  import { encode } from 'uqr'
  let { url }: { url: string } = $props()
  const code = $derived(encode(url, { ecc: 'M', border: 2 }))
  const path = $derived(
    code.data
      .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
      .join(''),
  )
</script>

<svg viewBox="0 0 {code.size} {code.size}" role="img" aria-label={url} shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="#fff" />
  <path d={path} fill="#000" />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    border-radius: 8px;
  }
</style>
