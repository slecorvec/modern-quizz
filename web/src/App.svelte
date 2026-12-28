<script lang="ts">
  import { i18n } from './lib/i18n.svelte.ts'
  import { loadInfo } from './lib/session.svelte.ts'
  import Admin from './screens/Admin.svelte'
  import Home from './screens/Home.svelte'
  import Host from './screens/Host.svelte'
  import Player from './screens/Player.svelte'

  const path = location.pathname.replace(/\/+$/, '')
  const host = /^\/host\/([a-z]{4})$/i.exec(path)?.[1]?.toUpperCase()
  const player = /^\/([a-z]{4})$/i.exec(path)?.[1]?.toUpperCase()

  void loadInfo()
  $effect(() => {
    document.documentElement.lang = i18n.lang
  })
</script>

{#if path === '/admin'}
  <Admin />
{:else if host}
  <Host code={host} />
{:else if player}
  <Player code={player} />
{:else}
  <Home />
{/if}
