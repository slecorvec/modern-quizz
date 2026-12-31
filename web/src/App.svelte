<script lang="ts">
  import { i18n, t } from './lib/i18n.svelte.ts'
  import { loadInfo } from './lib/session.svelte.ts'
  import Home from './screens/Home.svelte'
  import Host from './screens/Host.svelte'
  import Player from './screens/Player.svelte'
  import Setup from './screens/Setup.svelte'

  const path = location.pathname.replace(/\/+$/, '')
  const host = /^\/host\/([a-z]{4})$/i.exec(path)?.[1]?.toUpperCase()
  const player = /^\/([a-z]{4})$/i.exec(path)?.[1]?.toUpperCase()

  void loadInfo()
  $effect(() => {
    document.documentElement.lang = i18n.lang
  })
</script>

{#if path === '/new'}
  <Setup />
{:else if path === '/debate'}
  <!-- Its list of characters is of no use to a phone. -->
  {#await import('./screens/Debate.svelte') then { default: Debate }}<Debate />{:catch}<main><p>{t('failed')}</p></main>{/await}
{:else if host}
  <Host code={host} />
{:else if player}
  <Player code={player} />
{:else}
  <Home />
{/if}
