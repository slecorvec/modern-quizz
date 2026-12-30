<script lang="ts">
  import type { Recap } from '../../../shared/messages.ts'
  import { number, t } from './i18n.svelte.ts'
  /** The scores after each round: a line for each side, named at its end. */
  let { curve }: { curve: NonNullable<Recap['curve']> } = $props()

  /** Height of the drawing, in em: every size follows the text. */
  const tall = 9.5
  let width = $state(0)
  let height = $state(0)
  const em = $derived(height / tall)
  const top = $derived(0.8 * em)
  const bottom = $derived(height - 1.5 * em)
  const left = $derived(2.6 * em)
  /** Where the names start. */
  const names = $derived(Math.max(width - 11 * em, width / 2))
  const narrow = $derived(width < 20 * em)
  const right = $derived(names - 1.2 * em)

  /** 100, 200 or 500 rather than 137. */
  const step = $derived.by(() => {
    const most = Math.max(1, ...curve.lines.flatMap(({ scores }) => scores.map((s) => s ?? 0)))
    const size = 10 ** Math.floor(Math.log10(most / 3))
    return size * ([1, 2, 5].find((n) => (most / (n * size)) <= 4) ?? 10)
  })
  const most = $derived(
    Math.max(step, ...curve.lines.flatMap(({ scores }) => scores.map((s) => s ?? 0))),
  )
  const levels = $derived(Array.from({ length: Math.floor(most / step) + 1 }, (_, i) => i * step))
  const x = (i: number) => left + ((right - left) * i) / (curve.rounds.length - 1)
  const y = (score: number) => bottom - ((bottom - top) * score) / most
  /** With many rounds, some keep their number for themselves. */
  const every = $derived(Math.ceil((curve.rounds.length * 1.5 * em) / Math.max(1, right - left)))

  /** The names, moved apart when their lines end close together. */
  const ends = $derived.by(() => {
    const room = 1.45 * em
    const list = curve.lines.map(({ name, scores }) => ({ name, score: scores.at(-1) ?? 0, at: 0 }))
    // They come in the order of the ranking, from the top.
    list.forEach((end, i) => {
      end.at = Math.max(y(end.score), i > 0 ? list[i - 1]!.at + room : 0)
    })
    for (let i = list.length - 1; i >= 0; i--) {
      const below = i + 1 < list.length ? list[i + 1]!.at - room : height - room / 2
      list[i]!.at = Math.min(list[i]!.at, below)
    }
    return list
  })
  const after = (i: number) =>
    t('afterRound', {
      n: curve.rounds[i]!,
      list: curve.lines
        .flatMap(({ name, scores }) => (scores[i] === null ? [] : `${name} ${scores[i]}`))
        .join(', '),
    })
  const told = $derived(curve.rounds.flatMap((round, i) => (round > 0 ? after(i) : [])).join('. '))
</script>

<figure>
  <figcaption>{t('curve')}</figcaption>
  <div
    class="plot"
    style:height="{tall}em"
    bind:clientWidth={width}
    bind:clientHeight={height}
    role="img"
    aria-label={told}
  >
    {#if width > 0}
      <svg {width} {height} aria-hidden="true">
        {#each levels as level (level)}
          <line class="grid" x1={left} x2={right} y1={y(level)} y2={y(level)} />
          <text x={left - 0.5 * em} y={y(level)} dy="0.35em" text-anchor="end">{number(level)}</text>
        {/each}
        {#each curve.rounds as round, i (round)}
          {#if round > 0 && (curve.rounds.length - 1 - i) % every === 0}
            <text x={x(i)} y={height - 0.3 * em} text-anchor="middle">{round}</text>
          {/if}
        {/each}
        <!-- The first of the ranking over the others. -->
        {#each curve.lines.toReversed() as { id, scores }, back (id)}
          {const i = $derived(curve.lines.length - 1 - back)}
          {const end = $derived(ends[i]!)}
          <g class="line" style:--colour="var(--line{i + 1})">
            <polyline
              points={scores.flatMap((s, i) => (s === null ? [] : `${x(i)},${y(s)}`)).join(' ')}
            />
            <polyline
              class="lead"
              points="{right},{y(end.score)} {names - 0.3 * em},{end.at}"
            />
            <circle cx={right} cy={y(end.score)} r={0.26 * em} />
          </g>
        {/each}
        {#each curve.rounds as round, i (round)}
          {#if round > 0}
            <rect x={x(i) - (x(1) - x(0)) / 2} y="0" width={x(1) - x(0)} {height} class="near">
              <title>{after(i)}</title>
            </rect>
          {/if}
        {/each}
      </svg>
      {#each ends as { name, score, at }, i (i)}
        <p class={{ narrow }} style:top="{at}px" style:left="{names}px">
          <span>{name}</span> <b class="number">{score}</b>
        </p>
      {/each}
    {/if}
  </div>
</figure>

<style>
  figure {
    /* Six colours told apart by colour-blind eyes, in this order, on the surface of each theme. */
    --line1: light-dark(#257de0, #338ced);
    --line2: light-dark(#f47230, #e76624);
    --line3: light-dark(#00b894, #00a888);
    --line4: light-dark(#f2a600, #d28e05);
    --line5: light-dark(#ee7fac, #e24d8b);
    --line6: light-dark(#008a17, #0aac23);
    flex: 2 1 24em;
    min-width: min(100%, 16em);
    margin: 0;
  }
  figcaption {
    color: var(--soft);
    font-weight: 650;
    font-size: 0.8em;
  }
  .plot {
    position: relative;
  }
  svg {
    position: absolute;
    display: block;
    overflow: visible;
  }
  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }
  text {
    fill: var(--soft);
    font-size: 0.72em;
    font-variant-numeric: tabular-nums;
  }
  polyline {
    fill: none;
    stroke: var(--colour);
    stroke-width: max(2px, 0.13em);
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .lead {
    stroke-width: max(1px, 0.05em);
  }
  circle {
    fill: var(--colour);
    stroke: var(--surface);
    stroke-width: 2;
  }
  .near {
    fill: transparent;
  }
  p {
    position: absolute;
    right: 0;
    display: flex;
    gap: 0.5em;
    align-items: baseline;
    transform: translateY(-50%);
    font-size: 0.85em;
    line-height: 1.2;
    white-space: nowrap;
  }
  .narrow {
    gap: 0.3em;
    font-size: 0.72em;
  }
  span {
    font-weight: 650;
  }
</style>
