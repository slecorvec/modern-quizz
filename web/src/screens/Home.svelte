<script lang="ts">
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Source from '../lib/Source.svelte'
  import { ownGames, t } from '../lib/i18n.svelte.ts'

  let code = $state('')
  const clean = $derived(code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5))
  // Four letters for a game, five for the votes of a tier list: the address tells them apart.
  function join(event: SubmitEvent) {
    event.preventDefault()
    if (clean.length >= 4) location.href = `/${clean}`
  }
</script>

<main>
  <header>
    <img src="/icon.svg" alt="" width="72" height="72" />
    <h1>Knowledge Party</h1>
    <p class="soft">{t('tagline')}</p>
  </header>
  <nav>
    <a class="button" href="/new">
      <b>{t('quizMode')}</b>
      <span>{t('createGame')}</span>
      <small>{t('quizModeHelp')}</small>
    </a>
    <a class="button" href="/tier-list">
      <b>{t('tierListHome')}</b>
      <small>{t('tierListHomeHelp')}</small>
    </a>
  </nav>
  <form class="card stack" onsubmit={join}>
    <h2>{t('joinGame')}</h2>
    <input
      type="text"
      aria-label={t('gameCode')}
      placeholder={t('gameCode')}
      bind:value={code}
      maxlength="5"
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
    width: min(100% - 2rem, 40rem);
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
  nav {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 1rem;
  }
  nav a {
    display: grid;
    align-content: center;
    gap: 0.35rem;
    min-height: 9rem;
    padding: 1.25rem;
    border-color: var(--lamp);
    background: var(--lamp);
    color: var(--on-lamp);
    text-align: center;
  }
  nav b {
    font-size: 2rem;
    line-height: 1.1;
  }
  nav small {
    font-weight: 500;
    font-size: 0.95rem;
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
