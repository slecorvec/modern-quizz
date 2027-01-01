<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { fitsLetter, longestWord, misfits } from '../../../shared/letters.ts'
  import { t } from './i18n.svelte.ts'

  /** "Categories": one field for each, on the phone. */
  interface Props {
    letter: string
    categories: string[]
    /** What is written; empty until something is. */
    words: string[]
    /** Makes the keyboard of the phone come. */
    typing: Attachment<HTMLInputElement>
    open: boolean
    onwrite: (words: string[]) => void
    onsend: () => void
  }
  let { letter, categories, words, typing, open, onwrite, onsend }: Props = $props()

  const wrong = $derived(words.map((word) => misfits(letter, word)))
  const ready = $derived(words.filter((word) => fitsLetter(letter, word)).length)
  let form = $state<HTMLFormElement>()

  function write(at: number, word: string) {
    onwrite((words.length > 0 ? words : categories.map(() => '')).with(at, word))
  }
  /** The key of the keyboard goes to the next word: sending is final, and has its own button. */
  function follow(event: KeyboardEvent, at: number) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const fields = form!.querySelectorAll('input')
    if (at + 1 < fields.length) fields[at + 1]!.focus()
    else fields[at]!.blur()
  }
  function send(event: SubmitEvent) {
    event.preventDefault()
    onsend()
  }
</script>

<form class="letters" bind:this={form} onsubmit={send}>
  {#each categories as category, i (category)}
    <label>
      <span>{category}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        type="text"
        value={words[i] ?? ''}
        oninput={({ currentTarget }) => write(i, currentTarget.value)}
        onkeydown={(event) => follow(event, i)}
        maxlength={longestWord}
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint={i + 1 < categories.length ? 'next' : 'done'}
        autofocus={i === 0 && open && words.length === 0}
        readonly={!open}
        {@attach typing}
        aria-invalid={wrong[i] ? 'true' : undefined}
        aria-describedby={wrong[i] ? `misfit-${i}` : undefined}
      />
      {#if wrong[i]}
        <small class="problem" id="misfit-{i}" role="alert">{t('misfit', { letter })}</small>
      {/if}
    </label>
  {/each}
  <button class="main" disabled={!open || ready === 0 || wrong.includes(true)}>
    {t('send')} <small class="number">{ready}/{categories.length}</small>
  </button>
</form>

<style>
  .letters {
    display: grid;
    gap: 0.4rem;
    margin-top: auto;
  }
  label {
    display: grid;
    line-height: 1.2;
  }
  span {
    font-weight: 650;
    font-size: 0.95rem;
  }
  input[type='text'] {
    min-height: 48px;
    padding: 0.2rem 0.8rem;
    font-size: 1.15rem;
  }
  .problem {
    margin-top: 0.3rem;
  }
  input[aria-invalid] {
    border-color: var(--wrong);
  }
  @media (orientation: landscape) and (max-height: 500px) {
    .letters {
      grid-template-columns: 1fr 1fr;
      gap: 0.1rem 0.75rem;
    }
    span {
      font-size: 0.85rem;
      line-height: 1.05;
    }
    button {
      align-self: end;
    }
  }
</style>
