<script lang="ts">
  import { prefersReducedMotion } from 'svelte/motion'
  import type { PictureView } from '../../../shared/messages.ts'
  import { blurOf, brandBlurOf, hiddenShare, lightOf, logoBlurOf } from '../../../shared/pictures.ts'
  import { t } from './i18n.svelte.ts'

  interface Props {
    image: HTMLImageElement
    effect: PictureView['effect']
    /** Since the answers opened; null at the reveal, which shows it as it is. */
    seconds: number | null
    limit: number
    /** The instants when the value of the answer falls. */
    at: number[]
  }
  let { image, effect, seconds, limit, at }: Props = $props()

  const steps = $derived(prefersReducedMotion.current ? at : undefined)
  const blurs = { blur: blurOf, brand: brandBlurOf, logo: logoBlurOf, silhouette: null, none: null }
  const blur = $derived(seconds === null ? 0 : (blurs[effect]?.(hiddenShare(seconds, limit, steps)) ?? 0))
  const boxed = $derived(effect === 'logo' || effect === 'brand')
  const light = $derived.by(() => {
    if (seconds === null || effect !== 'silhouette') return 1
    return steps ? Number(seconds >= steps.at(-1)!) : lightOf(seconds, limit)
  })

  /** No television shows more. */
  const most = 1600
  // Drawn, so that the page holds neither the address nor the name of the file.
  const draw = (canvas: HTMLCanvasElement) => {
    const { naturalWidth, naturalHeight } = image
    const scale = Math.min(1, most / Math.max(naturalWidth, naturalHeight))
    canvas.width = Math.round(naturalWidth * scale)
    canvas.height = Math.round(naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  }
</script>

<div
  role="img"
  aria-label={t('thePicture')}
  class={['frame', { clear: seconds === null, shape: effect === 'silhouette', boxed, dark: effect === 'logo' }]}
  style:--ratio={boxed ? 16 / 9 : image.naturalWidth / image.naturalHeight}
  style:--blur={blur}
  style:--light={light}
>
  <canvas {@attach draw}></canvas>
</div>

<style>
  .frame {
    --most: 56vh;
    justify-self: center;
    align-self: center;
    flex: none;
    width: min(100%, var(--most) * var(--ratio));
    aspect-ratio: var(--ratio);
    /* The blur is a share of this width, whatever the screen. */
    container-type: inline-size;
    overflow: hidden;
    border-radius: var(--radius);
    background: #fff;
  }
  .clear {
    --most: 30vh;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    filter: blur(calc(var(--blur) * 1cqw)) brightness(var(--light));
  }
  .shape canvas {
    padding: 4%;
  }
  /* The logos of games are drawn for a dark page, without a background. */
  .dark {
    background: #33415c;
  }
  .boxed canvas {
    padding: 7%;
    object-fit: contain;
  }
</style>
