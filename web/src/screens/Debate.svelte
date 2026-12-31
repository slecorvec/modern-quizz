<script lang="ts">
  import { untrack } from 'svelte'
  import {
    characterKinds,
    deal,
    debateModes,
    pictureOf,
    place,
    rank,
    readOwn,
    restore,
    setAside,
    sourceOf,
    swap,
    tierNames,
    win,
    wordsOf,
    type Character as Card,
    type DebateMode,
    type Table,
  } from '../../../shared/debate.ts'
  import Character from '../lib/Character.svelte'
  import characters from '../lib/characters.json'
  import { i18n, recall, remember, t } from '../lib/i18n.svelte.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'

  /** Kept by the browser: a page closed by mistake does not lose an evening. */
  const memory = 'quiz.debate'
  interface Kept {
    table: Table
    /** One of ours by its number, to follow the language; or the one typed. */
    question: number | string
    off: string[]
    own: string
  }
  const known = characters as Card[]
  const names = known.flatMap(({ name, en }) => (en?.name ? [name, en.name] : [name]))
  const read = (): Partial<Kept> => {
    try {
      return (JSON.parse(recall(memory) ?? 'null') as Partial<Kept> | null) ?? {}
    } catch {
      return {}
    }
  }
  const kept = read()

  let own = $state(typeof kept.own === 'string' ? kept.own : '')
  let off = $state<string[]>(Array.isArray(kept.off) ? kept.off : [])
  const cards = $derived(
    new Map([...known, ...readOwn(own, names)].map((card) => [card.name, card])),
  )
  const drawn = (mode: DebateMode) => {
    const names = [...cards.values()].filter(({ kind }) => !off.includes(kind)).map(({ name }) => name)
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[names[i], names[j]] = [names[j]!, names[i]!]
    }
    return deal(mode, names)
  }

  const before = restore(kept.table, new Set(untrack(() => cards).keys()))
  let table = $state.raw(before ?? drawn('tiers'))
  let question = $state(kept.question ?? 0)
  const asked = $derived(typeof question === 'string' ? question : (i18n.names.debate.questions[question] ?? ''))
  let past = $state.raw<Pick<Kept, 'table' | 'off' | 'own'>[]>([])
  /** A card of the board, waiting for its new place. */
  let picked = $state<string | null>(null)

  const next = $derived(cards.get(table.pile[0] ?? ''))
  const chosenCard = $derived(cards.get(picked ?? ''))
  const chosenWords = $derived(chosenCard && wordsOf(chosenCard, i18n.lang))
  const full = $derived(table.places.every((name) => name !== null))
  /** Who would be set aside. Blind, only the card on show can. */
  const leaving = $derived(table.mode === 'tiers' && picked ? picked : full ? undefined : table.pile[0])
  const champion = $derived(cards.get(table.champion ?? ''))

  $effect(() => remember(memory, JSON.stringify({ table, question, off, own } satisfies Kept)))
  // The next picture is there when its card comes.
  $effect(() => {
    const picture = pictureOf(cards.get(table.pile[1] ?? '') ?? { name: '', work: '', kind: 'own' })
    if (picture) Object.assign(new Image(), { referrerPolicy: 'no-referrer', src: picture })
  })

  function play(after: Table) {
    picked = null
    if (after === table) return
    past = [...past.slice(-49), { table, off, own }]
    table = after
  }
  function undo() {
    picked = null
    // With the characters of that time: some may have been added or taken away since.
    ;({ table, off, own } = past.at(-1)!)
    past = past.slice(0, -1)
  }
  const restart = (mode = table.mode) => play(drawn(mode))

  const pick = (name: string) => (picked = picked === name ? null : name)
  const toTier = (tier: number) => play(rank(table, tier, picked ?? undefined))
  function toPlace(at: number) {
    const there = table.places[at] ?? null
    if (picked) return play(swap(table, table.places.indexOf(picked), at))
    if (!there) return play(place(table, at))
    if (table.swaps > 0) picked = there
    return
  }

  /** Dropped on a taken place, the card on show does not choose the one already there. */
  const dropPlace = (at: number) => (picked || !table.places[at]) && toPlace(at)

  /** Where a dragged card is about to land. */
  let over = $state(-1)
  const drag = (name: string | null) => (event: DragEvent) => {
    // Firefox drags nothing without data.
    event.dataTransfer?.setData('text/plain', name ?? '')
    picked = name
  }
  const target = (at: number, land: (at: number) => unknown) => ({
    ondragover: (event: DragEvent) => {
      event.preventDefault()
      over = at
    },
    ondragleave: () => (over = -1),
    ondrop: (event: DragEvent) => {
      event.preventDefault()
      over = -1
      land(at)
    },
  })

  function other() {
    const others = [...i18n.names.debate.questions.keys()].filter((one) => one !== question)
    question = others[Math.floor(Math.random() * others.length)]!
  }

  let rules = $state<HTMLDialogElement>()
  let choice = $state<HTMLDialogElement>()
  let chosen = $state({ off: [] as string[], own: '' })
  // Whoever comes for the first time reads the rules first.
  $effect(() => {
    if (!before) rules?.showModal()
  })
  function openChoice() {
    chosen = { off: [...off], own }
    choice?.showModal()
  }
  function applyChoice() {
    choice?.close()
    if (chosen.own === own && String(chosen.off.toSorted()) === String(off.toSorted())) return
    past = [...past.slice(-49), { table, off, own }]
    ;({ off, own } = $state.snapshot(chosen))
    picked = null
    table = drawn(table.mode)
  }
</script>

<main>
  <header>
    <h1><a href="/">QuizTV</a></h1>
    <div class="modes" role="group" aria-label={t('debateMode')}>
      {#each debateModes as mode (mode)}
        <button
          class={{ main: mode === table.mode }}
          aria-pressed={mode === table.mode}
          onclick={() => mode !== table.mode && restart(mode)}>{i18n.names.debate.modes[mode]}</button
        >
      {/each}
    </div>
    <div class="modes end">
      <button onclick={() => rules?.showModal()}>{t('debateRules')}</button>
      <button onclick={openChoice}>{t('debateCards')}</button>
      <button onclick={() => restart()}>{t('debateRestart')}</button>
      <LangSwitch />
    </div>
  </header>

  <div class="question">
    <input type="text" aria-label={t('debateQuestion')} maxlength="90" bind:value={() => asked, (typed) => (question = typed)} />
    <button onclick={other}>{t('debateOther')}</button>
  </div>

  {#snippet tools(aside: string, name = table.pile[0])}
    <div class="modes">
      {#if name}<button onclick={() => play(setAside(table, name))}>{aside}</button>{/if}
      <button disabled={past.length === 0} onclick={undo}>{t('debateUndo')}</button>
    </div>
  {/snippet}
  {#snippet source(card: Card)}
    {#if card.image}
      <a class="soft source" href={sourceOf(card)} target="_blank" rel="noreferrer">{t('debateSource')}</a>
    {/if}
  {/snippet}
  {#snippet hint(help?: string)}
    {#if chosenWords}
      <p>
        <b>{chosenWords.name}</b>{chosenWords.work && ` (${chosenWords.work})`}<br />
        {table.mode === 'tiers' ? t('debateMove') : t('debateSwap')}
      </p>
    {:else if help}<p class="soft">{help}</p>{/if}
  {/snippet}
  {#snippet current(help: string)}
    {#if next}
      <div class="card current" role="group" aria-label={t('debateNow')} draggable="true" ondragstart={drag(null)}>
        <Character card={next} />
        {@render source(next)}
      </div>
    {:else}
      <p>{t('debateEmpty')}</p>
    {/if}
    {@render hint(next && help)}
  {/snippet}
  {#snippet tile(card: Card | undefined, land: (name: string) => void)}
    {#if card}
      <button
        class="tile"
        aria-pressed={picked === card.name}
        draggable="true"
        ondragstart={drag(card.name)}
        ondragend={() => (picked = null)}
        onclick={() => land(card.name)}><Character {card} small /></button
      >
    {/if}
  {/snippet}

  {#if table.mode === 'duel'}
    {#if champion && next}
      <div class="duel">
        <div class="stack side">
          <button class="fighter" onclick={() => play(win(table, true))}><Character card={champion} /></button>
          {@render source(champion)}
        </div>
        <strong>{t('debateOr')}</strong>
        <div class="stack side">
          <button class="fighter" onclick={() => play(win(table, false))}><Character card={next} /></button>
          {@render source(next)}
        </div>
      </div>
      <p class="soft">
        {t('debateDuel')}
        {#if table.wins > 0}{t('debateWins', { n: table.wins })}{/if}
      </p>
    {:else}
      <p class="last">{champion ? t('debateChampion', { n: table.wins }) : t('debateEmpty')}</p>
      {#if champion}<div class="card current"><Character card={champion} />{@render source(champion)}</div>{/if}
    {/if}
    {@render tools(t('debateAsideNew'))}
  {:else}
    <div class="table">
      <section class="stack side">
        {#if table.mode === 'tiers'}
          {@render current(t('debatePut'))}
        {:else}
          {#if full}<p>{t('debateFull')}</p>{@render hint()}{:else}{@render current(t('debateBlind'))}{/if}
          <p class="number">{t('debateSwaps', { n: table.swaps })}</p>
        {/if}
        {@render tools(
          t(leaving === picked ? 'debateAsidePicked' : 'debateAside'),
          leaving ?? '',
        )}
      </section>
      {#if table.mode === 'tiers'}
        <ol class="board">
          {#each tierNames as tier, i (tier)}
            <li class={['row', { over: over === i }]} style:--tier="var(--tier-{i})" {...target(i, toTier)}>
              <button class="rank" aria-label={t('debateTier', { tier })} onclick={() => toTier(i)}>{tier}</button>
              <div class="tiles">
                {#each table.tiers[i] as name (name)}{@render tile(cards.get(name), pick)}{/each}
              </div>
            </li>
          {/each}
        </ol>
      {:else}
        <ol class="board ten">
          {#each table.places as name, i (i)}
            <li class={['row', { over: over === i }]} style:--tier="var(--place)" {...target(i, dropPlace)}>
              <button class="rank number" aria-label={t('debatePlace', { n: i + 1 })} onclick={() => toPlace(i)}
                >{i + 1}</button
              >
              <div class="tiles">
                {#if name}{@render tile(cards.get(name), () => toPlace(i))}{/if}
              </div>
            </li>
          {/each}
        </ol>
      {/if}
    </div>
  {/if}
</main>

<dialog bind:this={rules} aria-labelledby="debate-rules">
  <div class="stack">
    <h2 id="debate-rules">{t('debateRules')}</h2>
    <ul class="rules">
      {#each i18n.names.debate.rules as rule (rule)}<li>{rule}</li>{/each}
    </ul>
    <button class="main" onclick={() => rules?.close()}>{t('debateGo')}</button>
  </div>
</dialog>

<dialog bind:this={choice} aria-labelledby="debate-cards">
  <div class="stack">
    <h2 id="debate-cards">{t('debateCards')}</h2>
    <fieldset>
      {#each characterKinds as kind (kind)}
        <label
          ><input
            type="checkbox"
            checked={!chosen.off.includes(kind)}
            onchange={({ currentTarget }) =>
              (chosen.off = currentTarget.checked
                ? chosen.off.filter((one) => one !== kind)
                : [...chosen.off, kind])}
          />
          {i18n.names.debate.kinds[kind]}</label
        >
      {/each}
    </fieldset>
    <label class="stack"
      >{t('debateOwn')}
      <textarea rows="6" maxlength="8000" bind:value={chosen.own}></textarea></label
    >
    <p class="soft">{t('debateOwnHelp')}</p>
    <div class="modes">
      <button class="main" onclick={applyChoice}>{t('debateApply')}</button>
      <button onclick={() => choice?.close()}>{t('debateCancel')}</button>
    </div>
  </div>
</dialog>

<style>
  main {
    --tier-0: #ff7b72;
    --tier-1: #ffb35c;
    --tier-2: #ffe066;
    --tier-3: #9be37a;
    --tier-4: #7cc7ff;
    --place: #ffd166;
    width: min(100% - 1.5rem, 120rem);
    margin: 0 auto;
    padding: 0.5rem 0;
    display: grid;
    gap: 0.75rem;
    align-content: start;
    min-width: 0;
  }
  header,
  .modes,
  .question {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  header {
    column-gap: 1.5rem;
  }
  h1 {
    font-size: 1.5rem;
  }
  h1 a {
    color: inherit;
    text-decoration: none;
  }
  .end {
    margin-left: auto;
  }
  .question input {
    flex: 1 1 16rem;
    width: auto;
    min-width: 0;
    font-size: clamp(1.25rem, 2.4vw, 2.5rem);
    font-weight: 800;
    text-overflow: ellipsis;
  }
  .table {
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }
  .side {
    align-content: start;
    gap: 0.6rem;
    min-width: 0;
  }
  .current {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    height: 17rem;
    cursor: grab;
  }
  .board {
    display: grid;
    gap: 0.4rem;
    min-width: 0;
  }
  .row {
    position: relative;
    display: grid;
    grid-template-columns: clamp(3rem, 5vw, 5.5rem) minmax(0, 1fr);
    min-height: 5.5rem;
    border-radius: var(--radius);
    background: var(--surface);
  }
  .over {
    outline: 3px solid var(--lamp);
  }
  .rank {
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--radius) 0 0 var(--radius);
    background: var(--tier);
    color: #14224a;
    font-size: clamp(1.5rem, 2.5vw, 3rem);
    font-weight: 800;
  }
  /* The whole row takes the card, not only its letter. */
  .rank::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  /* The effect of a pressed button would shrink this area to the letter before the tap ends. */
  .rank:active:not(:disabled) {
    transform: none;
  }
  .tiles {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    padding: 0.35rem;
    min-width: 0;
  }
  .tile {
    --face: clamp(3.5rem, 10vh, 9rem);
    z-index: 1;
    align-items: start;
    width: max(5.2rem, 1.1 * var(--face));
    padding: 0.2rem;
    border-color: transparent;
    background: var(--surface);
  }
  .tile[aria-pressed='true'] {
    border-color: var(--lamp);
    background: color-mix(in srgb, var(--lamp) 25%, var(--surface));
  }
  .duel {
    display: grid;
    gap: 0.75rem;
    align-items: center;
    justify-items: center;
    font-size: 1.5rem;
  }
  .duel .side {
    width: 100%;
  }
  .fighter {
    width: 100%;
    height: 15rem;
    padding: 0.75rem;
  }
  .source {
    justify-self: start;
    font-size: 0.8rem;
    font-weight: 400;
  }
  .last {
    font-size: 1.5rem;
    font-weight: 800;
  }
  dialog {
    width: min(42rem, 100% - 1.5rem);
    padding: 1.25rem;
    border: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
  }
  dialog::backdrop {
    background: #000a;
  }
  .rules {
    display: grid;
    gap: 0.6rem;
    padding-left: 1.2rem;
    list-style: disc;
    font-size: 1.15rem;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin: 0;
    padding: 0;
    border: 0;
  }
  fieldset label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 48px;
  }
  fieldset input {
    width: 1.2rem;
    height: 1.2rem;
    accent-color: var(--lamp);
  }
  textarea {
    width: 100%;
    padding: 0.6rem;
    border: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--sunken);
    color: inherit;
    font: inherit;
  }
  @media (min-width: 700px) {
    .table {
      grid-template-columns: clamp(14rem, 22vw, 30rem) minmax(0, 1fr);
    }
    .current {
      height: clamp(17rem, 48vh, 60rem);
      --name: clamp(1.4rem, 2vw, 3.2rem);
    }
    .duel {
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    }
    .fighter {
      height: clamp(15rem, 62vh, 90rem);
      --name: clamp(1.6rem, 3vw, 4.5rem);
    }
  }
  /* A television: the five rows fill what is left under the question. */
  @media (min-width: 1100px) and (min-height: 700px) {
    .board {
      grid-auto-rows: minmax(calc((100dvh - 12rem) / 5), auto);
    }
    .ten {
      grid-template-rows: repeat(5, minmax(calc((100dvh - 12rem) / 5), auto));
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-auto-flow: column;
    }
  }
</style>
