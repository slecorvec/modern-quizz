<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { t } from './i18n.svelte.ts'

  /** Chain of memory: the answers are typed one at a time, in the order of the questions. */
  interface Props {
    /** As many as there are questions; empty where nothing is typed. */
    texts: string[]
    /** Makes the keyboard of the phone come. */
    typing: Attachment<HTMLInputElement>
    disabled: boolean
    onchange: (texts: string[]) => void
    onsend: () => void
  }
  let { texts, typing, disabled, onchange, onsend }: Props = $props()

  let input = $state<HTMLInputElement>()
  // After a reload, one goes on where one was.
  // svelte-ignore state_referenced_locally
  let at = $state(Math.max(0, texts.findIndex((text) => !text)))
  const last = $derived(at === texts.length - 1)

  function go(to: number) {
    at = to
    // The keyboard of the phone stays open.
    input?.focus()
  }
  function next(event: SubmitEvent) {
    event.preventDefault()
    if (!last) go(at + 1)
    else if (texts.some((text) => text.trim())) onsend()
  }
</script>

<form onsubmit={next}>
  <p class="number"><b>{t('answerOf', { n: at + 1, total: texts.length })}</b></p>
  <!-- svelte-ignore a11y_autofocus -->
  <input
    type="text"
    bind:this={input}
    aria-label={t('answerOf', { n: at + 1, total: texts.length })}
    placeholder={t('yourAnswer')}
    value={texts[at]}
    oninput={({ currentTarget }) => onchange(texts.with(at, currentTarget.value))}
    maxlength="80"
    autocomplete="off"
    autocorrect="off"
    autocapitalize="off"
    spellcheck="false"
    enterkeyhint={last ? 'send' : 'next'}
    autofocus={!disabled}
    readonly={disabled}
    {@attach typing}
  />
  <ol aria-label={t('yourAnswers')}>
    {#each texts as text, i (i)}
      <li class={{ now: i === at, done: text.trim() }}>
        <b>{i + 1}</b>{#if text.trim()}<span>{text}</span>{/if}
      </li>
    {/each}
  </ol>
  <div class="ways">
    <button type="button" disabled={disabled || at === 0} onclick={() => go(at - 1)}>
      {t('previousOne')}
    </button>
    <button class="main" disabled={disabled || (last && !texts.some((text) => text.trim()))}>
      {t(last ? 'send' : 'nextAnswer')}
    </button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 0.6rem;
  }
  ol {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    font-size: 0.9rem;
  }
  li {
    display: flex;
    gap: 0.35rem;
    max-width: 100%;
    padding: 0.05rem 0.5rem;
    border: 2px solid transparent;
    border-radius: 99px;
    background: var(--sunken);
  }
  .now {
    border-color: var(--lamp);
  }
  .done {
    background: var(--surface);
  }
  span {
    max-width: 7rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ways {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.6rem;
  }
</style>
