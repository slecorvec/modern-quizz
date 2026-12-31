<script lang="ts">
  import type { CommonView } from '../../../shared/messages.ts'
  import { i18n, t } from './i18n.svelte.ts'

  /** What comes after a break, with its rule: the time to get ready for another game. */
  let { view }: { view: CommonView } = $props()
  const mini = $derived(view.nextInterlude && i18n.names.games[view.nextInterlude.game])
  const round = $derived(view.nextKind && i18n.names.kinds[view.nextKind])
</script>

{#if mini}
  <p>{t('miniBefore', { name: mini.name })}<br /><small>{mini.rule}</small></p>
  {#if round}<p class="soft">{t('nextRound')} : {round.name}</p>{/if}
{:else if round}
  <p>{t('nextRound')} : <b>{round.name}</b><br /><small>{round.rule}</small></p>
{/if}

<style>
  p {
    line-height: 1.3;
  }
</style>
