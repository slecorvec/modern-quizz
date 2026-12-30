<script lang="ts">
  import { t } from './i18n.svelte.ts'

  interface Props {
    image: ImageBitmap | null
    tiles: number
    columns: number
    /** The tiles that are gone; null when all of the picture is shown. */
    open: number[] | null
  }
  let { image, tiles, columns: across, open }: Props = $props()

  const ratio = $derived(image ? image.width / image.height : 4 / 3)
  // As many tiles as said, whatever the shape of the picture: a portrait has more rows.
  const columns = $derived(ratio < 1 ? Math.min(across, tiles / across) : Math.max(across, tiles / across))
  const rows = $derived(tiles / columns)
  /** No television shows more. */
  const most = 1600

  // Only what is uncovered is drawn: the page has no more to show.
  const draw = (canvas: HTMLCanvasElement) => {
    if (!image) return
    const scale = Math.min(1, most / Math.max(image.width, image.height))
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    const pen = canvas.getContext('2d')!
    pen.beginPath()
    for (const tile of open ?? Array(tiles).keys()) {
      const [left, top] = [tile % columns, Math.floor(tile / columns)]
      pen.rect((left / columns) * canvas.width, (top / rows) * canvas.height, canvas.width / columns, canvas.height / rows)
    }
    pen.clip()
    pen.drawImage(image, 0, 0, canvas.width, canvas.height)
  }
</script>

<div
  role="img"
  aria-label={t('thePicture')}
  class={['star', { whole: !open }]}
  style:--ratio={ratio}
  style:--columns={columns}
>
  <canvas {@attach draw}></canvas>
  <div class="tiles" aria-hidden="true">
    {#each { length: tiles }, tile (tile)}<i class={{ gone: !open || open.includes(tile) }}>★</i>{/each}
  </div>
</div>

<style>
  .star {
    --most: 46vh;
    position: relative;
    justify-self: center;
    flex: none;
    width: min(100%, var(--most) * var(--ratio));
    aspect-ratio: var(--ratio);
    overflow: hidden;
    border-radius: var(--radius);
    background: var(--line);
  }
  /* Its name, its credit and who has found it are below. */
  .whole {
    --most: 40vh;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .tiles {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: repeat(var(--columns), 1fr);
    grid-auto-rows: 1fr;
  }
  i {
    display: grid;
    place-items: center;
    font-size: 1.6em;
    font-style: normal;
    color: var(--lamp);
    background: #17204d;
    border: 1px solid #ffffff40;
    transition:
      opacity 0.8s,
      transform 0.8s;
  }
  .gone {
    opacity: 0;
    transform: scale(0.6);
  }
  @media (prefers-reduced-motion: reduce) {
    i {
      transition: none;
    }
  }
</style>
