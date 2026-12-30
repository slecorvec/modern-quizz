<script lang="ts">
  import { i18n } from '../i18n.svelte.ts'
  import Cells from './Cells.svelte'
  import Glyph from './Glyph.svelte'
  import type { Props } from './props.ts'

  let { item, given, right, onpick }: Props<'odd'> = $props()
</script>

<Cells
  columns={item.columns}
  count={item.cells.length}
  {given}
  {right}
  {onpick}
  label={(i) => i18n.names.shapes[item.cells[i]!.shape]}
>
  {#snippet content(i)}<Glyph {...item.cells[i]!} />{/snippet}
</Cells>
