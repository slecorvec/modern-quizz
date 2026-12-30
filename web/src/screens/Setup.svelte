<script lang="ts">
  import { onMount } from 'svelte'
  import {
    estimateSeconds,
    levelsOf,
    planKinds,
    sizeOf,
    sizesFor,
  } from '../../../shared/plan.ts'
  import { defaultRules } from '../../../shared/rules.ts'
  import {
    difficulties,
    endless,
    kinds,
    langs,
    mostQuestions,
    themeless,
    typeOf,
    type Difficulty,
    type Kind,
    type Lang,
    type Settings,
  } from '../../../shared/types.ts'
  import { folderThemes } from '../../../shared/tracks.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Tips from '../lib/Tips.svelte'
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
    mixed: true,
    adaptive: true,
    questions: {},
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

  const rules = $derived(publicInfo()?.rules ?? defaultRules)
  const lengths = ['short', 'normal', 'long'] as const
  const size = (kind: Kind) => sizeOf(rules, settings, kind)
  function resize(kind: Kind, by: number) {
    const wanted = Math.max(1, Math.min(mostQuestions, size(kind) + by))
    settings.questions = { ...settings.questions, [kind]: wanted }
  }
  const isLength = (length: (typeof lengths)[number]) =>
    Object.entries(sizesFor(rules, length)).every(([kind, count]) => size(kind as Kind) === count)

  /** Questions available for each kind and theme, with the current settings. */
  const stock = $derived.by(() => {
    const levels = levelsOf(rules, settings)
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
  /** What the box says of a theme and of a pack. */
  const aboutTheme = (theme: string) => {
    const has = kinds.filter((kind) => kind !== 'ladder' && stock.get(kind)!.has(theme))
    const list = new Intl.ListFormat(i18n.lang).format(has.map((kind) => i18n.names.kinds[kind].name))
    return has.length === 0 ? t('tipNoTheme') : t('tipTheme', { n: inTheme(theme), kinds: list })
  }
  const aboutPack = ({ author, attribution, counts }: Setup['packs'][number]) => {
    const n = counts.reduce((sum, { lang, count }) => sum + (lang === settings.lang ? count : 0), 0)
    const from = attribution ?? (author && t('tipAuthor', { author }))
    return [t('tipPack', { n }), from].filter(Boolean).join(' ')
  }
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
  /** A sudoku and the flags are drawn by the server: they need neither a question nor a theme. */
  const themesOf = (kind: Kind) => {
    const known = settings.themes.filter((theme) => (stock.get(kind)!.get(theme) ?? 0) > 0).length
    if (endless(kind)) return 1
    if (kind === 'ladder') return ladder
    // What is in the folder is only known once it is chosen, on the main screen.
    if (kind !== 'music' || !settings.ownMusic) return known
    return Math.max(known, settings.themes.some((theme) => folderThemes.includes(theme)) ? 1 : 0)
  }
  const minutes = $derived.by(() => {
    if (!publicInfo()) return 0
    const plan = planKinds(
      settings.rounds,
      settings.kinds.map((kind) => ({ kind, themes: themesOf(kind) })),
      () => 0.5,
    )
    return Math.round(estimateSeconds(rules, plan, settings) / 60)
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
          <div class="line" data-tip={t('tipRounds')}>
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
                <label class="chip" data-tip={t('tipLang')}>
                  <input type="radio" value={lang} bind:group={settings.lang} />
                  {i18n.names.langs[lang]}
                </label>
              {/each}
            </fieldset>
          {/if}

          <fieldset>
            <legend>{t('difficulty')}</legend>
            {#each Object.keys(difficulties) as Difficulty[] as difficulty (difficulty)}
              <label
                class="chip"
                data-tip={t('tipDifficulty', {
                  levels: `${difficulties[difficulty][0]}-${difficulties[difficulty].at(-1)}`,
                })}
              >
                <input type="radio" value={difficulty} bind:group={settings.difficulty} />
                {i18n.names.difficulties[difficulty]}
              </label>
            {/each}
          </fieldset>

          <div class="options">
            <label class="chip" data-tip={t('tipAdaptive')}>
              <input type="checkbox" bind:checked={settings.adaptive} />
              {t('adaptive')}
            </label>
            <label class="chip" data-tip={t('tipOneTheme')}>
              <input
                type="checkbox"
                checked={!settings.mixed}
                onchange={() => (settings.mixed = !settings.mixed)}
              />
              {t('oneThemeEach')}
            </label>
            <label class="chip" data-tip={t('tipTeams', { n: rules.teams.size })}>
              <input type="checkbox" bind:checked={settings.teams} />
              {t('teamGame')}
            </label>
            <label class="chip" data-tip={t('tipActions')}>
              <input type="checkbox" bind:checked={settings.actions} />
              {t('withActions')}
            </label>
            <label class="chip" data-tip={t('tipDouble')}>
              <input type="checkbox" bind:checked={settings.lastDouble} />
              {t('lastDouble')}
            </label>
            {#if settings.kinds.includes('music')}
              <label class="chip" data-tip={t('tipOwnMusic')}>
                <input type="checkbox" bind:checked={settings.ownMusic} />
                {t('ownMusic')}
              </label>
            {/if}
          </div>
        </div>
        <div class="stack content">
          <fieldset>
            <legend>
              {t('kinds')}
              {#each lengths as length (length)}
                <button
                  class="quiet"
                  aria-pressed={isLength(length)}
                  data-tip={t('tipLength')}
                  onclick={() => (settings.questions = sizesFor(rules, length))}
                  >{t(`length_${length}`)}</button
                >
              {/each}
            </legend>
            {#each kinds as kind (kind)}
              {const count = $derived(themesOf(kind))}
              {const on = $derived(settings.kinds.includes(kind))}
              <div class={['chip', 'kind', { empty: count === 0 }]}>
                <label data-tip={i18n.names.kinds[kind].rule}>
                  <input
                    type="checkbox"
                    checked={on}
                    onchange={() => (settings.kinds = toggle(settings.kinds, kind))}
                  />
                  <span id="kind-{kind}">{i18n.names.kinds[kind].name}</span>
                  <small>
                    {#if themeless(kind) && count > 0}{t(kind === 'ladder' ? 'onceOnly' : 'noTheme')}
                    {:else}{count === 1 ? t('oneTheme') : t('fewThemes', { n: count })}{/if}
                  </small>
                </label>
                {#if on && kind !== 'ladder'}
                  <span class="stepper" data-tip={t('tipSize')}>
                    <button
                      aria-label={t('oneLess')}
                      aria-describedby="kind-{kind}"
                      disabled={size(kind) <= 1}
                      onclick={() => resize(kind, -1)}>−</button
                    >
                    <output class="number">{size(kind)}</output>
                    <button
                      aria-label={t('oneMore')}
                      aria-describedby="kind-{kind}"
                      disabled={size(kind) >= mostQuestions}
                      onclick={() => resize(kind, 1)}>+</button
                    >
                  </span>
                {/if}
              </div>
            {/each}
          </fieldset>

          <fieldset>
            <legend>
              {t('themes')}
              <button
                class="quiet"
                data-tip={t('tipAll')}
                onclick={() => (settings.themes = allThemes.map(({ id }) => id))}>{t('all')}</button
              >
              <button
                class="quiet"
                data-tip={t('tipNone')}
                onclick={() => (settings.themes = [])}>{t('noneOf')}</button
              >
            </legend>
            {#each allThemes as { id } (id)}
              <label class={['chip', { empty: inTheme(id) === 0 }]} data-tip={aboutTheme(id)}>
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
              <label class="chip" data-tip={aboutPack(pack)}>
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
          <button
            class="main"
            data-tip={t('tipCreate')}
            disabled={busy || minutes === 0}
            onclick={create}
          >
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
      <!-- Word for word what TMDB asks for. -->
      {#if publicInfo()?.posters}
        <p lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      {/if}
    </footer>
  {:else}
    <p class="soft">{problem || t('connecting')}</p>
  {/if}
</main>
<Tips />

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
  .kind {
    flex-wrap: wrap;
    row-gap: 0;
    padding-block: 0;
    cursor: auto;
  }
  .kind label {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: inherit;
    cursor: pointer;
  }
  .kind .stepper {
    margin-right: -0.7rem;
  }
  .kind .stepper button {
    border-color: transparent;
    background: none;
  }
  .kind output {
    min-width: 2ch;
    font-size: 1.1rem;
  }
  legend [aria-pressed='true'] {
    color: var(--ink);
    text-decoration-color: var(--lamp);
    text-decoration-thickness: 3px;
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
      grid-template: auto 1fr / minmax(0, 1fr) minmax(0, 2.2fr);
      column-gap: 2.5rem;
    }
    .content {
      grid-area: 1 / 2 / -1;
    }
    .end {
      align-self: end;
    }
    /* One source after the other, and not one per line. */
    footer {
      display: block;
    }
    footer p {
      display: inline;
      margin-right: 0.75em;
    }
    /* A mouse needs less room than a finger. */
    @media (pointer: fine) {
      .chip {
        min-height: 34px;
        padding-inline: 0.65rem;
      }
      .content fieldset {
        gap: 0.4rem;
      }
      .kind {
        padding-block: 0;
      }
      .kind .stepper {
        margin-right: -0.5rem;
      }
      .kind .stepper button {
        width: 28px;
        min-height: 30px;
      }
      legend button {
        min-height: 32px;
      }
    }
  }
</style>
