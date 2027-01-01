<script lang="ts">
  import { pictureOf, wordsOf, type Character } from '../../../shared/tier-list.ts'
  import { i18n } from './i18n.svelte.ts'

  /** Small: a tile of the board, with its name only. */
  let { card, small = false }: { card: Character; small?: boolean } = $props()

  const own = $derived(wordsOf(card, i18n.lang))
  const picture = $derived(pictureOf(card))
  /** The address that did not load: another card may have a picture. */
  let failed = $state<string>()
  const initials = $derived(
    own.name
      .split(/[\s-]+/)
      .map((word) => /[\p{L}\d]/u.exec(word)?.[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  )
</script>

<span class={['character', card.kind, { small }]}>
  {#if picture && failed !== picture}
    <!-- A new element each time: the same one would show the previous picture until the next one is there. -->
    {#key picture}
      <img src={picture} alt="" draggable="false" referrerpolicy="no-referrer" onerror={({ currentTarget }) => (failed = currentTarget.getAttribute('src') ?? '')} />
    {/key}
  {:else}
    <span class="initials" aria-hidden="true">{initials}</span>
  {/if}
  <span class="names">
    <b>{own.name}</b>
    {#if !small}<span class="soft">{own.work}</span>{/if}
  </span>
</span>

<style>
  .character {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    gap: 0.5rem;
    width: 100%;
    height: 100%;
    min-height: 0;
    --own: var(--c);
  }
  .film {
    --own: var(--b);
  }
  .series {
    --own: var(--a);
  }
  .manga,
  .comic {
    --own: var(--d);
  }
  img,
  .initials {
    width: 100%;
    height: 100%;
    min-height: 0;
    border-radius: 10px;
  }
  img {
    object-fit: contain;
    /* Many pictures are drawings on a transparent background. */
    background: #fff;
  }
  .initials {
    display: grid;
    place-items: center;
    background: var(--own);
    color: #fff;
    font-size: 4rem;
    font-weight: 800;
  }
  .names {
    display: grid;
    min-width: 0;
    text-align: left;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  b {
    font-size: var(--name, 1.6rem);
    font-weight: 800;
  }
  .small {
    grid-template-rows: var(--face) auto;
    align-content: start;
    gap: 0.2rem;
  }
  .small img {
    /* The face is at the top of most portraits. */
    object-fit: cover;
    object-position: 50% 15%;
  }
  .small .initials {
    font-size: 1.6rem;
  }
  .small .names {
    text-align: center;
  }
  .small b {
    font-size: clamp(0.85rem, 1vw, 2.5rem);
    font-weight: 650;
  }
</style>
