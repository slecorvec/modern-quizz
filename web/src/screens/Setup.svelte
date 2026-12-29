<script lang="ts">
  import { onMount } from 'svelte'
  import { estimateSeconds, planKinds } from '../../../shared/plan.ts'
  import {
    difficulties,
    kinds,
    langs,
    themeless,
    typeOf,
    type Difficulty,
    type Kind,
    type Lang,
    type Settings,
  } from '../../../shared/types.ts'
  import { folderThemes } from '../../../shared/tracks.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import { adminKey, day, i18n, recall, remember, t } from '../lib/i18n.svelte.ts'
  import { publicInfo, themeName } from '../lib/session.svelte.ts'

  interface Setup {
    packs: {
      name: string
      title: string
      author: string
      licence: string
      attribution?: string
      extracted?: string
      counts: { lang: string; type: string; theme: string; difficulty: number; count: number }[]
    }[]
  }

  let problem = $state('')
  let setup = $state.raw<Setup | null>(null)
  let busy = $state(false)

  const defaults: Settings = {
    lang: 'fr',
    difficulty: 'normal',
    rounds: 8,
    // The rising ladder is long: it is for the admin to add it.
    kinds: kinds.filter((kind) => kind !== 'ladder'),
    themes: [],
    packs: [],
    lastDouble: true,
    teams: true,
    actions: true,
    ownMusic: false,
  }
  let settings = $state<Settings>(defaults)

  async function call(url: string, body?: object): Promise<Response | null> {
    try {
      return await fetch(url, {
        method: body ? 'POST' : 'GET',
        ...(body && {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
      })
    } catch {
      problem = t('failed')
      return null
    }
  }

  async function load() {
    const reply = await call('/api/setup')
    if (!reply?.ok) return (problem = t('failed'))
    setup = (await reply.json()) as Setup
    settings.packs = setup.packs.map(({ name }) => name)
    settings.themes = [...new Set(setup.packs.flatMap((p) => p.counts.map((c) => c.theme)))]
    const offered = new Set(setup.packs.flatMap((pack) => pack.counts.map(({ lang }) => lang)))
    settings.lang = offered.has(i18n.lang) ? i18n.lang : ([...offered][0] as Lang)
    return
  }
  onMount(() => void load())

  /** Questions available for each kind and theme, with the current settings. */
  const stock = $derived.by(() => {
    const levels: readonly number[] = difficulties[settings.difficulty]
    const byKind = new Map<Kind, Map<string, number>>()
    for (const kind of kinds) byKind.set(kind, new Map())
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, type, theme, difficulty, count } of pack.counts) {
        if (lang !== settings.lang || (difficulty > 0 && !levels.includes(difficulty))) continue
        const kind = kinds.find((k) => typeOf[k] === type)!
        const themes = byKind.get(kind)!
        themes.set(theme, (themes.get(theme) ?? 0) + count)
      }
    }
    return byKind
  })
  const allThemes = $derived(publicInfo()?.themes ?? [])
  const inTheme = (theme: string) =>
    kinds.reduce((sum, kind) => sum + (stock.get(kind)!.get(theme) ?? 0), 0)
  /** The rising ladder takes its questions at every level, and only comes when it is whole. */
  const ladder = $derived.by(() => {
    let sum = 0
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, type, theme, count } of pack.counts) {
        if (lang !== settings.lang || type !== typeOf.ladder) continue
        if (settings.themes.includes(theme)) sum += count
      }
    }
    return sum >= (publicInfo()?.rules.kinds.ladder.questions ?? 0) ? 1 : 0
  })
  /** A sudoku is drawn by the server: it needs neither a question nor a theme. */
  const themesOf = (kind: Kind) => {
    const known = settings.themes.filter((theme) => (stock.get(kind)!.get(theme) ?? 0) > 0).length
    if (kind === 'sudoku') return 1
    if (kind === 'ladder') return ladder
    // What is in the folder is only known once it is chosen, on the main screen.
    if (kind !== 'music' || !settings.ownMusic) return known
    return Math.max(known, settings.themes.some((theme) => folderThemes.includes(theme)) ? 1 : 0)
  }
  const minutes = $derived.by(() => {
    const rules = publicInfo()?.rules
    if (!rules) return 0
    const plan = planKinds(
      settings.rounds,
      settings.kinds.map((kind) => ({ kind, themes: themesOf(kind) })),
      () => 0.5,
    )
    return Math.round(estimateSeconds(rules, plan) / 60)
  })
  const languages = $derived(
    langs.filter((l) => setup?.packs.some((pack) => pack.counts.some((c) => c.lang === l))),
  )

  function toggle<T>(list: T[], item: T): T[] {
    return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item]
  }

  async function create() {
    problem = ''
    // The key of the game is kept there: without it, nobody would be the admin.
    remember('quiz.memory', 'yes')
    if (recall('quiz.memory') !== 'yes') return (problem = t('noMemory'))
    remember('quiz.memory', null)
    busy = true
    const reply = await call('/api/games', $state.snapshot(settings))
    busy = false
    if (reply?.status === 429 || reply?.status === 503) return (problem = t('tooMany'))
    if (!reply?.ok) return (problem = t('failed'))
    const { code, key } = (await reply.json()) as { code: string; key: string }
    remember(adminKey(code), key)
    location.href = `/host/${code}`
    return
  }
</script>

<main>
  <header>
    <h1><a href="/">QuizTV</a></h1>
    <LangSwitch />
  </header>

  {#if setup}
    <section class="card stack">
      <h2>{t('newGame')}</h2>
      <div class="columns">
        <div class="stack">
          <div class="line">
            <label for="rounds">{t('rounds')}</label>
            <span class="stepper">
              <button
                aria-label="−1"
                disabled={settings.rounds <= 1}
                onclick={() => settings.rounds--}>−</button
              >
              <output id="rounds" class="number">{settings.rounds}</output>
              <button aria-label="+1" disabled={settings.rounds >= 20} onclick={() => settings.rounds++}
                >+</button
              >
            </span>
            {#if minutes > 0}<strong class="number">{t('duration', { n: minutes })}</strong>{/if}
          </div>

          {#if languages.length > 1}
            <fieldset>
              <legend>{t('questionLang')}</legend>
              {#each languages as lang (lang)}
                <label class="chip">
                  <input type="radio" value={lang} bind:group={settings.lang} />
                  {i18n.names.langs[lang]}
                </label>
              {/each}
            </fieldset>
          {/if}

          <fieldset>
            <legend>{t('difficulty')}</legend>
            {#each Object.keys(difficulties) as Difficulty[] as difficulty (difficulty)}
              <label class="chip">
                <input type="radio" value={difficulty} bind:group={settings.difficulty} />
                {i18n.names.difficulties[difficulty]}
              </label>
            {/each}
          </fieldset>

          <div class="options">
            <label class="chip">
              <input type="checkbox" bind:checked={settings.teams} />
              {t('teamGame')}
            </label>
            {#if settings.teams}
              <label class="chip">
                <input type="checkbox" bind:checked={settings.actions} />
                {t('withActions')}
              </label>
            {/if}
            <label class="chip">
              <input type="checkbox" bind:checked={settings.lastDouble} />
              {t('lastDouble')}
            </label>
            {#if settings.kinds.includes('music')}
              <label class="chip">
                <input type="checkbox" bind:checked={settings.ownMusic} />
                {t('ownMusic')}
              </label>
            {/if}
          </div>
        </div>
        <div class="stack content">
          <fieldset>
            <legend>{t('kinds')}</legend>
            {#each kinds as kind (kind)}
              {const count = $derived(themesOf(kind))}
              <label class={['chip', { empty: count === 0 }]}>
                <input
                  type="checkbox"
                  checked={settings.kinds.includes(kind)}
                  onchange={() => (settings.kinds = toggle(settings.kinds, kind))}
                />
                {i18n.names.kinds[kind].name}
                <small>
                  {#if themeless(kind) && count > 0}{t(kind === 'ladder' ? 'onceOnly' : 'noTheme')}
                  {:else}{count === 1 ? t('oneTheme') : t('fewThemes', { n: count })}{/if}
                </small>
              </label>
            {/each}
          </fieldset>

          <fieldset>
            <legend>
              {t('themes')}
              <button
                class="quiet"
                onclick={() => (settings.themes = allThemes.map(({ id }) => id))}>{t('all')}</button
              >
              <button class="quiet" onclick={() => (settings.themes = [])}>{t('noneOf')}</button>
            </legend>
            {#each allThemes as { id } (id)}
              <label class={['chip', { empty: inTheme(id) === 0 }]}>
                <input
                  type="checkbox"
                  checked={settings.themes.includes(id)}
                  onchange={() => (settings.themes = toggle(settings.themes, id))}
                />
                {themeName(id)} <small class="number">{inTheme(id)}</small>
              </label>
            {/each}
          </fieldset>

          <fieldset>
            <legend>{t('packs')}</legend>
            {#each setup.packs as pack (pack.name)}
              <label class="chip" title={pack.attribution}>
                <input
                  type="checkbox"
                  checked={settings.packs.includes(pack.name)}
                  onchange={() => (settings.packs = toggle(settings.packs, pack.name))}
                />
                {pack.title} <small>{pack.licence}</small>
              </label>
            {/each}
          </fieldset>
        </div>
        <div class="line end">
          {#if minutes === 0}<strong>{t('notEnough')}</strong>{/if}
          {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
          <button class="main" disabled={busy || minutes === 0} onclick={create}>
            {t('create')}
          </button>
        </div>
      </div>
    </section>
    <footer class="soft">
      {#each setup.packs as { name, attribution, extracted } (name)}
        {#if attribution}
          <p>{attribution}{#if extracted}{' '}{t('extracted', { date: day(extracted) })}{/if}</p>
        {/if}
      {/each}
    </footer>
  {:else}
    <p class="soft">{problem || t('connecting')}</p>
  {/if}
</main>

<style>
  main {
    width: min(100% - 1.5rem, 96rem);
    margin: 0 auto;
    padding: 0.5rem 0 1rem;
    display: grid;
    gap: var(--gap);
    align-content: start;
  }
  header,
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  h1 a {
    color: inherit;
    text-decoration: none;
  }
  fieldset {
    border: 0;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: 0.4rem;
    font-weight: 750;
  }
  legend button {
    min-height: 40px;
    padding: 0 0.5rem;
    text-decoration: underline;
  }
  .line > label {
    font-weight: 750;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 48px;
    padding: 0.25rem 0.9rem;
    border: 2px solid var(--line);
    border-radius: 99px;
    cursor: pointer;
    justify-self: start;
  }
  .chip:has(:checked) {
    border-color: var(--lamp);
    background: color-mix(in srgb, var(--lamp) 18%, transparent);
  }
  .chip.empty {
    color: var(--soft);
    border-style: dashed;
  }
  .chip input {
    accent-color: var(--lamp);
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
  }
  small {
    color: var(--soft);
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .stepper {
    display: flex;
    align-items: center;
  }
  output {
    min-width: 3ch;
    text-align: center;
    font-size: 1.5rem;
    font-weight: 800;
  }
  .stepper button {
    font-size: 1.25rem;
    width: 48px;
    padding: 0;
  }
  .end {
    border-top: 2px solid var(--line);
    padding-top: var(--gap);
    font-size: 1.15rem;
  }
  .end button {
    margin-left: auto;
  }
  footer {
    display: grid;
    gap: 0.25rem;
    font-size: 0.8rem;
    /* A long address must not widen the page. */
    overflow-wrap: anywhere;
  }
  .columns {
    display: grid;
    gap: var(--gap);
  }
  .columns > .stack {
    align-content: start;
  }
  /* The whole setup without scrolling, on a laptop. */
  @media (min-width: 1100px) {
    .columns {
      grid-template: auto 1fr / minmax(0, 1fr) minmax(0, 2.4fr);
      column-gap: 2.5rem;
    }
    .content {
      grid-area: 1 / 2 / -1;
    }
    .end {
      align-self: end;
    }
    footer {
      gap: 0.1rem;
    }
    /* A mouse needs less room than a finger. */
    @media (pointer: fine) {
      .chip {
        min-height: 40px;
      }
    }
  }
</style>
