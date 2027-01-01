<script lang="ts">
  import {
    championOf,
    fightOf,
    pictureOf,
    wordsOf,
    type Character as Card,
    type Table,
  } from '../../../shared/tier-list.ts'
  import { i18n, t } from './i18n.svelte.ts'

  let { table, cards }: { table: Table; cards: ReadonlyMap<string, Card> } = $props()

  interface Slot {
    name: string | null
    share: number | null
    /** Null while the fight has no winner. */
    won: boolean | null
    now: boolean
  }
  const fight = $derived(fightOf(table))
  const last = $derived(table.rounds.length - 1)
  const rounds = $derived(
    table.rounds.slice(0, -1).map((round, r) =>
      round.map((name, i): Slot => {
        const winner = table.rounds[r + 1]![Math.floor(i / 2)]
        return {
          ...{ name, share: table.shares[r]?.[i] ?? null, won: winner ? winner === name : null },
          now: fight?.round === r && fight.pair === Math.floor(i / 2),
        }
      }),
    ),
  )
  const pairs = (slots: Slot[]) => Array.from({ length: slots.length / 2 }, (_, i) => slots.slice(i * 2, i * 2 + 2))
  const half = (slots: Slot[], right: boolean) =>
    right ? slots.slice(slots.length / 2) : slots.slice(0, slots.length / 2)
  const champion = $derived(cards.get(championOf(table) ?? ''))
  const nameOf = (name: string | null) => {
    const card = cards.get(name ?? '')
    return card ? wordsOf(card, i18n.lang).name : ''
  }
  const roundName = (r: number) => (r === last - 1 ? t('tierListFinal') : t('tierListRound', { n: r + 1 }))
  let width = $state(innerWidth)
  /** Two halves need room for their columns: below, the fights are a list. */
  const wide = $derived(width >= (table.rounds[0]!.length > 16 ? 1360 : table.rounds[0]!.length > 8 ? 1100 : 860))
</script>

<svelte:window bind:innerWidth={width} />

{#snippet slot({ name, share, won, now }: Slot)}
  {const card = $derived(cards.get(name ?? ''))}
  {const picture = $derived(card && pictureOf(card))}
  <div class={['slot', { lost: won === false, won, now, empty: !name }]}>
    {#if name}
      {#if picture}
        {#key picture}<img
            src={picture}
            alt=""
            draggable="false"
            referrerpolicy="no-referrer"
            onerror={({ currentTarget }) => (currentTarget as HTMLElement).remove()}
          />{/key}
      {/if}
      <span class="name">{nameOf(name)}</span>
      {#if share !== null}<span class="number share">{share}<small>%</small></span>{/if}
    {/if}
  </div>
{/snippet}

<section aria-label={t('tierListBracket')}>
  {#if wide}
    <div class={['bracket', { large: table.rounds[0]!.length <= 16 }]} style:--rows={Math.max(2, table.rounds[0]!.length / 2)}>
      {#each [false, true] as right (right)}
        <div class={['half', { right }]}>
          {#each rounds.slice(0, -1) as round, r (r)}
            <div class={['round', { first: r === 0 }]}>
              {#each pairs(half(round, right)) as pair, i (i)}
                <div class="pair">{#each pair as one, j (j)}<div class="cell">{@render slot(one)}</div>{/each}</div>
              {/each}
            </div>
          {/each}
          <!-- Who comes to the final from this side. -->
          {#if rounds.length > 0}
            <div class={['round finalist', { first: rounds.length === 1 }]}>
              <div class="cell">{@render slot(rounds.at(-1)![right ? 1 : 0]!)}</div>
            </div>
          {/if}
        </div>
      {/each}
      <div class={['champion', { empty: !champion }]}>
        {#if champion}
          {const picture = $derived(pictureOf(champion))}
          {#if picture}<img src={picture} alt="" referrerpolicy="no-referrer" />{/if}
          <b>{nameOf(champion.name)}</b>
        {:else}<span class="soft" aria-hidden="true">?</span>{/if}
      </div>
    </div>
  {:else}
    <div class="list">
      {#each rounds as round, r (r)}
        {#if round.some(({ name }) => name)}
          <h3>{roundName(r)}</h3>
          <ol>
            {#each pairs(round) as [a, b], i (i)}
              {#if a!.name && b!.name}<li>{@render slot(a!)}{@render slot(b!)}</li>{/if}
            {/each}
          </ol>
        {/if}
      {/each}
    </div>
  {/if}
</section>

<style>
  section {
    min-width: 0;
  }
  .bracket {
    --gap: clamp(0.4rem, 0.55vw, 2rem);
    /* At least two lines of text: a long name is never cut. */
    --row: clamp(1.65rem, min(5.5rem + 2vh, 47vh / var(--rows)), 12rem);
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(5rem, 8vw, 20rem) minmax(0, 1fr);
    height: calc(var(--row) * var(--rows));
    font-size: clamp(0.7rem, 0.68vw, 1.6rem);
    letter-spacing: -0.01em;
  }
  .large {
    font-size: clamp(0.7rem, 0.88vw, 2.1rem);
  }
  .half {
    grid-row: 1;
    grid-column: 1;
    display: flex;
    min-width: 0;
  }
  .right {
    grid-column: 3;
    flex-direction: row-reverse;
  }
  .round {
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  /* The smallest slots. */
  .first {
    flex-grow: 1.25;
  }
  .pair {
    position: relative;
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .cell {
    position: relative;
    flex: 1 1 0;
    display: flex;
    align-items: center;
    min-height: 0;
    padding: 1px var(--gap);
  }
  .first > .pair > .cell,
  .first > .cell {
    padding-left: 0;
  }
  .right .first > .pair > .cell,
  .right .first > .cell {
    padding: 1px 0 1px var(--gap);
  }
  /* From the two of a pair to their winner. */
  .pair::after {
    content: '';
    position: absolute;
    right: 0;
    top: 25%;
    bottom: 25%;
    width: var(--gap);
    border: solid var(--soft);
    border-width: 2px 2px 2px 0;
  }
  .right .pair::after {
    right: auto;
    left: 0;
    border-width: 2px 0 2px 2px;
  }
  .round:not(.first) > .cell::before,
  .round:not(.first) > .pair > .cell::before,
  .finalist > .cell::after {
    content: '';
    position: absolute;
    left: 0;
    top: calc(50% - 1px);
    width: var(--gap);
    border-top: 2px solid var(--soft);
  }
  .right .round:not(.first) > .cell::before,
  .right .round:not(.first) > .pair > .cell::before {
    left: auto;
    right: 0;
  }
  .finalist > .cell::after {
    left: auto;
    right: 0;
  }
  .right .finalist > .cell::after {
    left: 0;
    right: auto;
  }
  .slot {
    display: flex;
    align-items: center;
    gap: 0.2em;
    width: 100%;
    height: min(100%, 4.4em);
    min-width: 0;
    padding: 0 0.3em 0 0;
    border-radius: 6px;
    outline: 1px solid var(--line);
    background: var(--surface);
    line-height: 1.02;
    overflow: hidden;
  }
  .slot.empty {
    background: none;
    outline-style: dashed;
  }
  .slot.now {
    outline: 3px solid var(--lamp);
  }
  .slot.lost {
    background: var(--sunken);
    color: var(--soft);
  }
  .slot.won .name {
    font-weight: 800;
  }
  .slot img {
    flex: none;
    height: 100%;
    aspect-ratio: 1;
    max-width: 23%;
    object-fit: cover;
    object-position: 50% 15%;
    background: #fff;
  }
  .slot.lost img {
    filter: grayscale(1);
  }
  .name {
    flex: 1;
    min-width: 0;
    padding-left: 0.3em;
    overflow-wrap: anywhere;
  }
  .share {
    font-weight: 800;
  }
  .won .share {
    color: var(--right);
  }
  .lost .share {
    color: var(--wrong);
  }
  .champion {
    grid-row: 1;
    grid-column: 2;
    align-self: center;
    display: grid;
    gap: 0.3rem;
    justify-items: center;
    max-height: 100%;
    padding: 0.4rem;
    border: 3px solid var(--lamp);
    border-radius: var(--radius);
    background: var(--surface);
    font-size: clamp(0.9rem, 1vw, 2.4rem);
    text-align: center;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .champion.empty {
    border-style: dashed;
    border-color: var(--line);
    font-size: 2rem;
  }
  .champion img {
    width: 100%;
    max-height: calc(var(--row) * var(--rows) * 0.55);
    object-fit: contain;
    background: #fff;
    border-radius: 8px;
  }
  .list {
    display: grid;
    gap: 0.5rem;
  }
  .list h3 {
    font-size: 1rem;
  }
  ol {
    display: grid;
    gap: 0.5rem;
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.4rem;
  }
  li .slot {
    height: auto;
    min-height: 2.9rem;
    font-size: 0.85rem;
  }
  li .slot img {
    align-self: stretch;
    width: 2.9rem;
    height: auto;
    min-height: 2.9rem;
    aspect-ratio: auto;
  }
</style>
