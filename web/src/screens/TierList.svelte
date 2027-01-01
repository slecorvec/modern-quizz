<script lang="ts">
  import { untrack } from 'svelte'
  import {
    canLeave,
    championOf,
    characterKinds,
    deal,
    duelCounts,
    fightOf,
    genreKeys,
    genres,
    genreKey,
    isOn,
    pictureOf,
    place,
    rank,
    readOwn,
    resize,
    restore,
    setAside,
    settle,
    shift,
    sourceOf,
    subjectOf,
    swap,
    tierCounts,
    tierListModes,
    tierNames,
    win,
    wordsOf,
    type Character as Card,
    type CharacterKind,
    type Table,
    type TierListMode,
  } from '../../../shared/tier-list.ts'
  import { MainLine } from '../lib/ballot.svelte.ts'
  import Bracket from '../lib/Bracket.svelte'
  import Character from '../lib/Character.svelte'
  import characters from '../lib/characters.json'
  import { i18n, recall, remember, t } from '../lib/i18n.svelte.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Votes from '../lib/Votes.svelte'

  /** Kept by the browser: a page closed by mistake does not lose an evening. */
  const memory = 'quiz.tierList'
  /** What it kept when this page was the debate. */
  const former = 'quiz.debate'
  interface Kept {
    table: Table
    /** One of ours by its number, to follow the language; or the one typed. */
    question: number | string
    /** Genres, as `film/comedy`; the debate switched off whole kinds. */
    off: string[]
    own: string
    counts: { tiers: number; duel: number }
    seconds: number
    /** Goes up with each new vote, undone or not: the votes of another one never count. */
    turn: number
  }
  const known = characters as Card[]
  const names = known.flatMap(({ name, en }) => (en?.name ? [name, en.name] : [name]))
  const read = (): Partial<Kept> => {
    try {
      return (JSON.parse(recall(memory) ?? recall(former) ?? 'null') as Partial<Kept> | null) ?? {}
    } catch {
      return {}
    }
  }
  const kept = read()
  remember(former, null)
  const oneOf = (values: number[], value: unknown, fallback: number) =>
    values.includes(value as number) ? (value as number) : fallback

  let own = $state(typeof kept.own === 'string' ? kept.own : '')
  let off = $state<string[]>(
    (Array.isArray(kept.off) ? kept.off : []).flatMap((one) =>
      one in genres ? genreKeys(one as CharacterKind) : [one],
    ),
  )
  let counts = $state({
    tiers: oneOf(tierCounts, kept.counts?.tiers, 20),
    duel: oneOf(duelCounts, kept.counts?.duel, 16),
  })
  let seconds = $state(oneOf([0, 30, 60, 120, 180, 300], kept.seconds, 60))
  let turn = $state(Number.isInteger(kept.turn) ? kept.turn! : 0)
  const cards = $derived(new Map([...known, ...readOwn(own, names)].map((card) => [card.name, card])))
  const selected = $derived([...cards.values()].filter((card) => isOn(card, off)).length)
  const drawn = (mode: TierListMode) => {
    const names = [...cards.values()].filter((card) => isOn(card, off)).map(({ name }) => name)
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[names[i], names[j]] = [names[j]!, names[i]!]
    }
    return deal(mode, names, mode === 'blind' ? 0 : counts[mode])
  }

  let table = $state.raw(restore(kept.table, new Set(untrack(() => cards).keys())) ?? drawn('tiers'))
  let question = $state(kept.question ?? 0)
  const asked = $derived(typeof question === 'string' ? question : (i18n.names.tierList.questions[question] ?? ''))
  let past = $state.raw<(Pick<Kept, 'table' | 'off' | 'own'> & { counts: Kept['counts'] })[]>([])
  /** A card of the board, waiting for its new place. */
  let picked = $state<string | null>(null)

  const next = $derived(cards.get(table.pile[0] ?? ''))
  const chosenCard = $derived(cards.get(picked ?? ''))
  const chosenWords = $derived(chosenCard && wordsOf(chosenCard, i18n.lang))
  const full = $derived(table.places.every((name) => name !== null))
  /** Who would be set aside. Blind, only the card on show can. */
  const leaving = $derived(table.mode === 'tiers' && picked ? picked : full ? undefined : table.pile[0])
  const fight = $derived(fightOf(table))
  const champion = $derived(cards.get(championOf(table) ?? ''))

  $effect(() =>
    remember(memory, JSON.stringify({ table, question, off, own, counts, seconds, turn } satisfies Kept)),
  )
  // The next picture is there when its card comes.
  $effect(() => {
    const picture = pictureOf(cards.get(table.pile[1] ?? '') ?? { name: '', work: '', kind: 'own' })
    if (picture) Object.assign(new Image(), { referrerPolicy: 'no-referrer', src: picture })
  })

  function show(after: Table) {
    if (JSON.stringify(subjectOf(after)) !== JSON.stringify(subjectOf(table))) turn++
    table = after
    picked = null
  }
  const now = () => ({ table, off, own, counts: { ...counts } })
  function play(after: Table) {
    picked = null
    if (after === table) return
    past = [...past.slice(-49), now()]
    show(after)
  }
  function undo() {
    const before = past.at(-1)!
    past = past.slice(0, -1)
    // With the characters of that time: some may have been added or taken away since.
    ;({ off, own, counts } = before)
    show(before.table)
  }
  const restart = (mode = table.mode) => play(drawn(mode))

  const pick = (name: string) => (picked = picked === name ? null : name)
  const toTier = (tier: number) => play(rank(table, tier, picked ?? undefined))
  /** The votes may have placed the card on show while it was dragged: it is then a card of the board. */
  function dropTier(tier: number) {
    const name = dragged
    if (name && (name === table.pile[0] || table.tiers.flat().includes(name))) play(rank(table, tier, name, overCard))
  }
  function move(by: -1 | 1) {
    const name = picked!
    play(shift(table, name, by))
    picked = name
  }
  function toPlace(at: number) {
    const there = table.places[at] ?? null
    if (picked) return play(swap(table, table.places.indexOf(picked), at))
    if (!there) return play(place(table, at))
    if (table.swaps > 0) picked = there
    return
  }
  function count(mode: 'tiers' | 'duel', n: number) {
    const after = { ...counts, [mode]: n }
    past = [...past.slice(-49), now()]
    counts = after
    show(mode === 'tiers' ? resize(table, n) : drawn('duel'))
  }

  /**
   * The card on show, dropped on a taken place, does not choose the one already there; placed by the votes
   * meanwhile, it costs no swap.
   */
  const dropPlace = (at: number) =>
    (picked ? dragged === picked : dragged === table.pile[0] && !table.places[at]) && toPlace(at)

  /** Where a dragged card is about to land: a row, and the card that it comes before. */
  let over = $state(-1)
  /** Null: at the end. */
  let overCard = $state<string | null>(null)
  let dragged: string | null = null
  const drag = (name: string, onBoard: boolean) => (event: DragEvent) => {
    // Firefox drags nothing without data.
    event.dataTransfer?.setData('text/plain', name)
    dragged = name
    picked = onBoard ? name : null
  }
  function dragEnd() {
    picked = dragged = overCard = null
    over = -1
  }
  const target = (at: number, land: (at: number) => unknown) => ({
    ondragover: (event: DragEvent) => {
      event.preventDefault()
      over = at
      overCard = table.mode === 'tiers' ? cardBefore(event) : null
    },
    ondragleave: () => (over = -1),
    ondrop: (event: DragEvent) => {
      event.preventDefault()
      land(at)
      dragEnd()
    },
  })
  /** On the first half of a card, before it; further, before the next one. On the letter of the row, at its end. */
  function cardBefore({ currentTarget, clientX, clientY }: DragEvent): string | null {
    const all = [...(currentTarget as Element).querySelectorAll<HTMLElement>('.tile')]
    const boxes = all.map((tile) => tile.getBoundingClientRect())
    if (clientX < (boxes[0]?.left ?? 0)) return null
    // The edge above the first line belongs to it.
    const y = Math.max(clientY, boxes[0]?.top ?? 0)
    const at = boxes.findIndex(({ left, width, top, bottom }) => y < top || (y <= bottom && clientX < left + width / 2))
    return all[at]?.dataset['name'] ?? null
  }

  function other() {
    const others = [...i18n.names.tierList.questions.keys()].filter((one) => one !== question)
    question = others[Math.floor(Math.random() * others.length)]!
  }

  // --- Votes of the phones ---------------------------------------------------------------

  const line = new MainLine()
  /** Two tabs would place the votes of one on the board of the other: the last one opened has it. */
  let elsewhere = $state(false)
  const tabs = new BroadcastChannel(memory)
  tabs.onmessage = () => {
    elsewhere = true
    line.stop()
  }
  tabs.postMessage('here')
  $effect(() => () => tabs.close())
  const subject = $derived(subjectOf(table))
  const poll = $derived(
    subject && {
      ...{ id: turn, mode: table.mode, question: asked.slice(0, 90), seconds },
      cards: subject.names.map((name) => {
        const { work, en } = cards.get(name)!
        return { name, work, ...(en && { en: { ...en } }) }
      }),
      ...(subject.free && { free: subject.free }),
    },
  )
  const proposed = $derived(JSON.stringify(poll))
  // Not at each letter of a question being typed.
  $effect(() => {
    const own = JSON.parse(proposed) as typeof poll
    const timer = setTimeout(() => line.propose(own), 150)
    return () => clearTimeout(timer)
  })
  let last = $state<{ name: string; choice: string; votes: string } | null>(null)
  const nameOf = (name: string) => {
    const card = cards.get(name)
    return card ? wordsOf(card, i18n.lang).name : name
  }
  const choices = (names: string[]) =>
    table.mode === 'tiers'
      ? [...tierNames]
      : table.mode === 'blind'
        ? table.places.map((_, i) => t('votesPlaceShort', { n: i + 1 }))
        : names.map(nameOf)
  /** The winner picked by the host stands, even if the votes end at the same moment. */
  let decided: { turn: number; side: 0 | 1 } | null = null
  $effect(() => {
    const { view } = line
    untrack(() => {
      if (!view || !subject || view.poll !== turn || view.choice === null || !view.votes) return
      const all = choices(subject.names)
      // The bracket shows those of a fight.
      last = table.mode === 'duel' ? null : {
        name: nameOf(subject.names[0]!),
        choice: all[view.choice]!,
        votes: view.votes.flatMap((n, i) => (n > 0 ? [`${all[i]} ${n}`] : [])).join(' · '),
      }
      const chosen = picked
      play(settle(table, decided?.turn === turn ? decided.side : view.choice, view.votes))
      // The host was about to move another card.
      picked = chosen
    })
  })
  /** The host decides. The server tells the votes already given; the fight does not wait for it for long. */
  function wins(side: 0 | 1) {
    const asked = turn
    const alone = () => turn === asked && !elsewhere && play(win(table, side))
    if (!line.online || line.view?.poll !== turn || line.view.voted === 0) return alone()
    decided = { turn, side }
    line.decide(side)
    setTimeout(alone, 1000)
  }

  // --- Dialogs ---------------------------------------------------------------------------

  let rules = $state<HTMLDialogElement>()
  let choice = $state<HTMLDialogElement>()
  let chosen = $state({ off: [] as string[], own: '' })
  let unfolded = $state<string[]>([])
  const wanted = $derived([...known, ...readOwn(chosen.own, names)].filter((card) => isOn(card, chosen.off)).length)
  const howMany = (kind: string, genre?: string) =>
    known.filter((card) => card.kind === kind && (genre === undefined || card.genre === genre)).length
  const onOf = (kind: CharacterKind) =>
    known.filter((card) => card.kind === kind && isOn(card, chosen.off)).length
  const toggle = (keys: string[], on: boolean) =>
    (chosen.off = [...chosen.off.filter((one) => !keys.includes(one)), ...(on ? [] : keys)])
  function openChoice() {
    chosen = { off: [...off], own }
    choice?.showModal()
  }
  function applyChoice() {
    choice?.close()
    if (chosen.own === own && String(chosen.off.toSorted()) === String(off.toSorted())) return
    past = [...past.slice(-49), now()]
    ;({ off, own } = $state.snapshot(chosen))
    show(drawn(table.mode))
  }
</script>

{#if elsewhere}
  <main>
    <h1><a href="/">Knowledge Party</a></h1>
    <p class="last">{t('tierListElsewhere')}</p>
    <div class="modes"><button class="main" onclick={() => location.reload()}>{t('tierListHere')}</button></div>
  </main>
{:else}
<main class={{ whole: table.mode === 'duel' }}>
  <header>
    <h1><a href="/">Knowledge Party</a></h1>
    <div class="modes" role="group" aria-label={t('tierListMode')}>
      {#each tierListModes as mode (mode)}
        <button
          class={{ main: mode === table.mode }}
          aria-pressed={mode === table.mode}
          onclick={() => mode !== table.mode && restart(mode)}>{i18n.names.tierList.modes[mode]}</button
        >
      {/each}
    </div>
    {#if table.mode === 'tiers'}
      <label class="count">
        {t('tierListCount')}
        <select value={counts.tiers} onchange={({ currentTarget }) => count('tiers', Number(currentTarget.value))}>
          {#each tierCounts as n (n)}<option value={n}>{n || t('tierListAll', { n: selected })}</option>{/each}
        </select>
      </label>
    {:else if table.mode === 'duel'}
      <label class="count">
        {t('tierListFighters')}
        <select value={counts.duel} onchange={({ currentTarget }) => count('duel', Number(currentTarget.value))}>
          {#each duelCounts as n (n)}<option value={n}>{n}</option>{/each}
        </select>
      </label>
    {/if}
    <div class="modes end">
      <button onclick={() => rules?.showModal()}>{t('tierListRules')}</button>
      <button onclick={openChoice}>{t('tierListCardsCount', { n: selected })}</button>
      <button onclick={() => restart()}>{t('tierListRestart')}</button>
      <LangSwitch />
    </div>
  </header>

  <div class="question">
    <input type="text" aria-label={t('tierListQuestion')} maxlength="90" bind:value={() => asked, (typed) => (question = typed)} />
    <button onclick={other}>{t('tierListOther')}</button>
  </div>

  {#snippet tools(aside: string, name: string)}
    <div class="modes">
      {#if picked && table.mode === 'tiers'}
        <button class="step" aria-label={t('tierListBefore')} onclick={() => move(-1)}>◀</button>
        <button class="step" aria-label={t('tierListAfter')} onclick={() => move(1)}>▶</button>
      {/if}
      {#if name}<button onclick={() => play(setAside(table, name))}>{aside}</button>{/if}
      <button disabled={past.length === 0} onclick={undo}>{t('tierListUndo')}</button>
    </div>
  {/snippet}
  {#snippet source(card: Card)}
    {#if card.image}
      <a class="soft source" href={sourceOf(card)} target="_blank" rel="noreferrer">{t('tierListSource')}</a>
    {/if}
  {/snippet}
  {#snippet hint(help?: string)}
    {#if chosenWords}
      <p>
        <b>{chosenWords.name}</b>{chosenWords.work && ` (${chosenWords.work})`}<br />
        {table.mode === 'tiers' ? t('tierListMove') : t('tierListSwap')}
      </p>

    {:else if help}<p class="soft">{help}</p>{/if}
  {/snippet}
  {#snippet current(help: string)}
    {#if next}
      <div class="card current" role="group" aria-label={t('tierListNow')} draggable="true" ondragstart={drag(next.name, false)} ondragend={dragEnd}>
        <Character card={next} />
        {@render source(next)}
      </div>
    {:else}
      <p>{t('tierListEmpty')}</p>
    {/if}
    {@render hint(next && help)}
  {/snippet}
  {#snippet tile(card: Card | undefined, land: (name: string) => void)}
    {#if card}
      <button
        class={['tile', { before: overCard === card.name }]}
        data-name={card.name}
        aria-pressed={picked === card.name}
        draggable="true"
        ondragstart={drag(card.name, true)}
        ondragend={dragEnd}
        onclick={() => land(card.name)}><Character {card} small /></button
      >
    {/if}
  {/snippet}

  {#snippet votes()}
    <Votes {line} mode={table.mode} names={(subject?.names ?? []).map(nameOf)} {last} bind:seconds />
  {/snippet}
  {#snippet fighter(name: string, side: 0 | 1)}
    {const card = $derived(cards.get(name)!)}
    <div class="stack side">
      <button class="fighter" onclick={() => wins(side)}><Character {card} /></button>
      <div class="modes">
        {@render source(card)}
        {#if canLeave(table, name)}
          <button
            class="quiet"
            aria-label={t('tierListAsideName', { name: nameOf(name) })}
            onclick={() => play(setAside(table, name))}>{t('tierListAside')}</button
          >
        {/if}
      </div>
    </div>
  {/snippet}

  {#if table.mode === 'duel'}
    {#if table.rounds.length > 0}<Bracket {table} {cards} />{/if}
    <div class="arena">
      {#if fight}
        <div class="duel">
          {@render fighter(fight.names[0], 0)}
          <strong>{t('tierListVersus')}</strong>
          {@render fighter(fight.names[1], 1)}
        </div>
      {:else if champion}
        <div class="stack side">
          <p class="last">{t('tierListChampion')}</p>
          <div class="card current"><Character card={champion} />{@render source(champion)}</div>
        </div>
      {:else}<p class="last">{t('tierListEmpty')}</p>{/if}
      <div class="stack side">
        {@render votes()}
        {#if fight}<p class="soft">{t('tierListDuel')}</p>{/if}
        {@render tools('', '')}
      </div>
    </div>
  {:else}
    <div class="table">
      <section class="stack side">
        {@render votes()}
        {#if table.mode === 'tiers'}
          {#if next}<p class="soft number left">{t('tierListLeft', { n: table.pile.length })}</p>{/if}
          {@render current(t('tierListPut'))}
        {:else}
          {#if full}<p>{t('tierListFull')}</p>{@render hint()}{:else}{@render current(t('tierListBlind'))}{/if}
          <p class="number">{t('tierListSwaps', { n: table.swaps })}</p>
        {/if}
        {@render tools(
          t(leaving === picked ? 'tierListAsidePicked' : 'tierListAside'),
          leaving ?? '',
        )}
      </section>
      {#if table.mode === 'tiers'}
        <ol class="board">
          {#each tierNames as tier, i (tier)}
            <li class={['row', { over: over === i }]} style:--tier="var(--tier-{i})" {...target(i, dropTier)}>
              <button class="rank" aria-label={t('tierListTier', { tier })} onclick={() => toTier(i)}>{tier}</button>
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
              <button class="rank number" aria-label={t('tierListPlace', { n: i + 1 })} onclick={() => toPlace(i)}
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

<dialog bind:this={rules} aria-labelledby="tier-list-rules">
  <div class="stack">
    <h2 id="tier-list-rules">{t('tierListRules')}</h2>
    <ul class="rules">
      {#each i18n.names.tierList.rules as rule (rule)}<li>{rule}</li>{/each}
    </ul>
    <button class="main" onclick={() => rules?.close()}>{t('tierListClose')}</button>
  </div>
</dialog>

<dialog bind:this={choice} aria-labelledby="tier-list-cards">
  <div class="stack">
    <h2 id="tier-list-cards">{t('tierListCardsCount', { n: wanted })}</h2>
    <ul class="kinds">
      {#each characterKinds as kind (kind)}
        {const name = $derived(i18n.names.tierList.kinds[kind])}
        {const on = $derived(onOf(kind))}
        {const open = $derived(unfolded.includes(kind))}
        <li>
          <label>
            <input
              type="checkbox"
              checked={on > 0}
              indeterminate={on > 0 && on < howMany(kind)}
              onchange={({ currentTarget }) => {
                // A tap on a half ticked box completes it, where the browser would empty it.
                currentTarget.checked = on < howMany(kind)
                toggle(genreKeys(kind), currentTarget.checked)
              }}
            />
            {name}
          </label>
          <button
            class="quiet"
            aria-label={t('tierListGenres', { name })}
            aria-expanded={open}
            onclick={() => (unfolded = open ? unfolded.filter((one) => one !== kind) : [...unfolded, kind])}
          >
            <span class="number">{on}/{howMany(kind)}</span>
            <svg class={{ open }} viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
          </button>
          {#if open}
            <div class="genres" role="group" aria-label={t('tierListGenres', { name })}>
              {#each genres[kind] as genre (genre)}
                <label>
                  <input
                    type="checkbox"
                    checked={!chosen.off.includes(genreKey(kind, genre))}
                    onchange={({ currentTarget }) => toggle([genreKey(kind, genre)], currentTarget.checked)}
                  />
                  {i18n.names.tierList.genres[genre]}
                  <small class="number">{howMany(kind, genre)}</small>
                </label>
              {/each}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <label class="stack"
      >{t('tierListOwn')}
      <textarea rows="6" maxlength="8000" bind:value={chosen.own}></textarea></label
    >
    <p class="soft">{t('tierListOwnHelp')}</p>
    <div class="modes">
      <button class="main" onclick={applyChoice}>{t('tierListApply')}</button>
      <button onclick={() => choice?.close()}>{t('tierListClose')}</button>
    </div>
  </div>
</dialog>
{/if}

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
  /* The bracket takes the whole of a large screen. */
  .whole {
    max-width: none;
    width: min(100% - 1.5rem, 240rem);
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
    align-content: start;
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
  /* The dragged card lands before this one. */
  .tile.before {
    box-shadow: -4px 0 0 var(--lamp);
  }
  .tile[aria-pressed='true'] {
    border-color: var(--lamp);
    background: color-mix(in srgb, var(--lamp) 25%, var(--surface));
  }
  .arena {
    display: grid;
    gap: 0.75rem;
    min-width: 0;
  }
  .count {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  select {
    min-height: 48px;
    padding: 0.25rem 0.5rem;
    border: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    font-weight: 650;
  }
  main :global(.votes select) {
    min-height: 48px;
    padding: 0.25rem 0.5rem;
    border: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }
  .step {
    min-width: 48px;
    padding: 0;
  }
  .duel strong {
    font-size: clamp(1.5rem, 2.6vw, 6rem);
  }
  /* The bracket holds the whole story: on a phone, the fight under way comes before it. */
  .arena {
    order: -1;
  }
  header,
  .question {
    order: -2;
  }
  .left {
    margin-bottom: -0.3rem;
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
  .kinds {
    display: grid;
    gap: 0.25rem 1.25rem;
  }
  .kinds li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
  }
  .kinds label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 48px;
  }
  .kinds input {
    width: 1.2rem;
    height: 1.2rem;
    margin: 0;
    accent-color: var(--lamp);
  }
  .genres {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
    padding: 0 0 0.5rem 1.7rem;
  }
  small {
    color: var(--soft);
  }
  svg {
    width: 0.7rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  svg.open {
    rotate: 180deg;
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
      height: clamp(14rem, 100dvh - 37.5rem, 60rem);
      --name: clamp(1.4rem, 2vw, 3.2rem);
    }
    .duel {
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    }
    .fighter,
    .arena .current {
      height: clamp(10rem, 27vh, 60rem);
      --name: clamp(1.3rem, 1.7vw, 4rem);
    }
    .kinds {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
    }
  }
  @media (min-width: 900px) {
    .arena {
      order: 0;
      grid-template-columns: minmax(0, 1fr) clamp(19rem, 26vw, 44rem);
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
