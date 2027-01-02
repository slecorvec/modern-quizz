<script lang="ts">
  import type { CommonView } from '../../../shared/messages.ts'
  import { i18n, t } from './i18n.svelte.ts'

  /** At a ranking, for everybody else: who is last, and what it can still do. */
  let { last }: { last: NonNullable<CommonView['last']> } = $props()
  const can = $derived(new Intl.ListFormat(i18n.lang).format(last.can.map((one) => t(`can_${one}`))))
</script>

{#if last.can.length > 0}<p>{t('lastCan', { name: last.side.name, can })}</p>{/if}

<style>
  p {
    line-height: 1.3;
  }
</style>
