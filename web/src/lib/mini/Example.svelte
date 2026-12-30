<script lang="ts">
  import { Dice, exampleOf, type MiniGame } from '../../../../shared/minigames.ts'
  import { makeSudoku } from '../../../../shared/sudoku.ts'
  import Grid from '../Grid.svelte'
  import { t } from '../i18n.svelte.ts'
  import Item from './Item.svelte'

  /** What a mini-game looks like, on the main screen: never an item of the real one. */
  let { game }: { game: MiniGame } = $props()
  const sudoku = makeSudoku('easy', new Dice(7).shuffle)
</script>

<figure>
  <figcaption class="soft">{t('example')}</figcaption>
  {#if game === 'sudoku'}
    <Grid givens={sudoku.givens} cells={sudoku.solution} />
  {:else}
    {const { item, right } = $derived(exampleOf(game))}
    <Item {item} given={[]} {right} />
  {/if}
</figure>

<style>
  figure {
    margin: 0;
    display: grid;
    gap: 0.5em;
    justify-items: center;
    padding: 0.7em 1.2em;
    border-radius: var(--radius);
    background: var(--surface);
  }
</style>
