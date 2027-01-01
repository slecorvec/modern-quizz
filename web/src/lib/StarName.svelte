<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import type { StarView } from '../../../shared/messages.ts'
  import { t } from './i18n.svelte.ts'

  /** Mystery star: one name per ranking, for the whole side. */
  let { star, team, typing, onname }: {
    star: StarView
    team: boolean
    /** Makes the keyboard of the phone come. */
    typing: Attachment<HTMLInputElement>
    onname: (text: string) => void
  } = $props()

  let text = $state('')
  function send(event: SubmitEvent) {
    event.preventDefault()
    if (text.trim()) onname(text.trim())
    text = ''
  }
</script>

<div class="card">
  <h2>★ {t('star')}</h2>
  <p>{star.text} <b class="number">{t('starWorth', { n: star.points })}</b></p>
  {#if star.mine}
    <p role="status">
      <b>{star.mine.by === null ? t('starSent', { text: star.mine.text }) : t('starSentBy', { nick: star.mine.by, text: star.mine.text })}</b>
    </p>
  {:else}
    <form onsubmit={send}>
      <input
        type="text"
        aria-label={t('starName')}
        placeholder={t('starName')}
        bind:value={text}
        maxlength="80"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="words"
        spellcheck="false"
        enterkeyhint="send"
        {@attach typing}
      />
      <button class="main" disabled={!text.trim()}>{t('send')}</button>
    </form>
    <p class="soft"><small>{t(team ? 'starHelpTeam' : 'starHelp')}</small></p>
  {/if}
</div>

<style>
  .card,
  form {
    display: grid;
    gap: 0.6rem;
  }
  .card {
    width: 100%;
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
