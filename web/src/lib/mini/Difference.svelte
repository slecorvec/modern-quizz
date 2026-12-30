<script lang="ts">
  import { i18n } from '../i18n.svelte.ts'
  import Cells from './Cells.svelte'
  import Glyph from './Glyph.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'difference'> = $props()
</script>

<div class="pair">
  <Cells columns={item.columns} count={item.before.length}>
    {#snippet content(i)}<Glyph {...item.before[i]!} />{/snippet}
  </Cells>
  <Cells
    columns={item.columns}
    count={item.after.length}
    {given}
    {right}
    {onpick}
    label={(i) => i18n.names.shapes[item.after[i]!.shape]}
  >
    {#snippet content(i)}<Glyph {...item.after[i]!} />{/snippet}
  </Cells>
</div>

<style>
  .pair {
    /* The two grids are on the smallest screen together. */
    --most: 52px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.8rem 0.6em;
  }
</style>
