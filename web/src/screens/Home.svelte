<script lang="ts">
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Source from '../lib/Source.svelte'
  import { ownGames, t } from '../lib/i18n.svelte.ts'

  let code = $state('')
  const clean = $derived(code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
  function join(event: SubmitEvent) {
    event.preventDefault()
    if (clean.length === 4) location.href = `/${clean}`
  }
</script>

<main>
  <header>
    <img src="/icon.svg" alt="" width="72" height="72" />
    <h1>QuizTV</h1>
    <p class="soft">{t('tagline')}</p>
  </header>
  <a class="button main" href="/new">{t('createGame')}</a>
  <form class="card stack" onsubmit={join}>
    <h2>{t('joinGame')}</h2>
    <input
      type="text"
      aria-label={t('gameCode')}
      placeholder={t('gameCode')}
      bind:value={code}
      maxlength="4"
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
    />
    <button class="main" disabled={clean.length < 4}>{t('join')}</button>
  </form>
  {#each ownGames() as own (own)}
    <a class="button" href="/host/{own}">{t('backTo', { code: own })}</a>
  {/each}
  <footer><LangSwitch /><Source /></footer>
</main>

<style>
  main {
    width: min(100% - 2rem, 26rem);
    margin: auto;
    padding: 2rem 0;
    display: grid;
    gap: 1.5rem;
  }
  header {
    display: grid;
    gap: 0.75rem;
  }
  h1 {
    font-size: 3.5rem;
  }
  footer {
    display: grid;
    gap: 0.5rem;
    justify-items: center;
  }
  input {
    text-transform: uppercase;
    letter-spacing: 0.3em;
    text-align: center;
  }
  input::placeholder {
    letter-spacing: normal;
    text-transform: none;
  }
</style>
