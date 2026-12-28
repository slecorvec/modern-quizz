<script lang="ts">
  import { onMount } from 'svelte'
  import { estimateSeconds, planKinds } from '../../../shared/plan.ts'
  import {
    difficulties,
    kinds,
    langs,
    typeOf,
    type Difficulty,
    type Kind,
    type Lang,
    type Settings,
  } from '../../../shared/types.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import { i18n, recall, remember, t } from '../lib/i18n.svelte.ts'
  import { publicInfo, themeName } from '../lib/session.svelte.ts'

  interface Setup {
    packs: {
      name: string
      title: string
      author: string
      licence: string
      attribution?: string
      counts: { lang: string; type: string; theme: string; difficulty: number; count: number }[]
    }[]
    games: { code: string; phase: string; players: number }[]
  }

  let token = $state(recall('quiz.admin'))
  let secret = $state('')
  let problem = $state('')
  let setup = $state.raw<Setup | null>(null)
  let busy = $state(false)

  const defaults: Settings = {
    lang: 'fr',
    difficulty: 'normal',
    rounds: 8,
    kinds: [...kinds],
    themes: [],
    packs: [],
    lastDouble: true,
    teams: true,
  }
  let settings = $state<Settings>(defaults)

  async function call(url: string, body?: object): Promise<Response | null> {
    try {
      return await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(token && { authorization: `Bearer ${token}` }),
          ...(body && { 'content-type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
      })
    } catch {
      problem = t('failed')
      return null
    }
  }

  async function load() {
    const reply = await call('/api/setup')
    if (!reply) return
    if (reply.status === 401) return signOut()
    if (!reply.ok) return (problem = t('failed'))
    setup = (await reply.json()) as Setup
    settings.packs = setup.packs.map(({ name }) => name)
    settings.themes = [...new Set(setup.packs.flatMap((p) => p.counts.map((c) => c.theme)))]
    const offered = new Set(setup.packs.flatMap((pack) => pack.counts.map(({ lang }) => lang)))
    settings.lang = offered.has(i18n.lang) ? i18n.lang : ([...offered][0] as Lang)
    return
  }
  onMount(() => {
    if (token) void load()
  })

  function signOut() {
    token = null
    setup = null
    remember('quiz.admin', null)
  }

  async function signIn(event: SubmitEvent) {
    event.preventDefault()
    problem = ''
    const reply = await call('/api/login', { secret })
    if (!reply) return
    if (reply.status === 429) return (problem = t('slowDown'))
    if (!reply.ok) return (problem = t('badSecret'))
    token = ((await reply.json()) as { token: string }).token
    remember('quiz.admin', token)
    secret = ''
    return load()
  }

  /** Questions available for each kind and theme, with the current settings. */
  const stock = $derived.by(() => {
    const levels: readonly number[] = difficulties[settings.difficulty]
    const byKind = new Map<Kind, Map<string, number>>()
    for (const kind of kinds) byKind.set(kind, new Map())
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, type, theme, difficulty, count } of pack.counts) {
        if (lang !== settings.lang || !levels.includes(difficulty)) continue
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
  const themesOf = (kind: Kind) =>
    settings.themes.filter((theme) => (stock.get(kind)!.get(theme) ?? 0) > 0).length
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
    busy = true
    problem = ''
    const reply = await call('/api/games', $state.snapshot(settings))
    busy = false
    if (!reply?.ok) return (problem = t('failed'))
    location.href = `/host/${((await reply.json()) as { code: string }).code}`
    return
  }

  async function review() {
    const reply = await call('/api/review')
    if (!reply?.ok) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await reply.blob())
    link.download = 'review.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
</script>

<main>
  <header>
    <h1><a href="/">Quizz</a></h1>
    <LangSwitch />
  </header>

  {#if !token}
    <form class="card stack login" onsubmit={signIn}>
      <h2>{t('adminTitle')}</h2>
      <input
        type="password"
        aria-label={t('secret')}
        placeholder={t('secret')}
        bind:value={secret}
        autocomplete="current-password"
      />
      <button class="main" disabled={!secret}>{t('signIn')}</button>
      {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    </form>
  {:else if setup}
    {#if setup.games.length > 0}
      <section class="card stack">
        <h2>{t('openGames')}</h2>
        <ul class="games">
          {#each setup.games as game (game.code)}
            <li>
              <b>{game.code}</b>
              <span class="soft">
                {game.players === 1 ? t('player1') : t('players', { n: game.players })}
              </span>
              <a class="button" href="/host/{game.code}">{t('openGame')}</a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <section class="card stack">
      <h2>{t('newGame')}</h2>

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
      </div>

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
            <small>{count === 1 ? t('oneTheme') : t('fewThemes', { n: count })}</small>
          </label>
        {/each}
      </fieldset>

      <fieldset>
        <legend>{t('difficulty')}</legend>
        {#each Object.keys(difficulties) as Difficulty[] as difficulty (difficulty)}
          <label class="chip">
            <input type="radio" value={difficulty} bind:group={settings.difficulty} />
            {i18n.names.difficulties[difficulty]}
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
      {#each setup.packs.filter(({ attribution }) => attribution) as pack (pack.name)}
        <p class="soft credit">{pack.attribution}</p>
      {/each}

      <div class="options">
        <label class="chip">
          <input type="checkbox" bind:checked={settings.teams} />
          {t('teamGame')}
        </label>
        <label class="chip">
          <input type="checkbox" bind:checked={settings.lastDouble} />
          {t('lastDouble')}
        </label>
      </div>

      <div class="line end">
        <strong class="number">
          {minutes > 0 ? t('duration', { n: minutes }) : t('notEnough')}
        </strong>
        <button class="main" disabled={busy || minutes === 0} onclick={create}>
          {t('create')}
        </button>
      </div>
      {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    </section>

    <footer>
      <button class="quiet" onclick={review}>{t('review')}</button>
      <button class="quiet" onclick={signOut}>{t('signOut')}</button>
    </footer>
  {:else}
    <p class="soft">{problem || t('connecting')}</p>
  {/if}
</main>

<style>
  main {
    width: min(100% - 1.5rem, 52rem);
    margin: 0 auto;
    padding: 1rem 0 3rem;
    display: grid;
    gap: var(--gap);
    align-content: start;
  }
  header,
  footer,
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
  .login {
    width: min(100%, 26rem);
    margin: 10vh auto 0;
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
  .credit {
    font-size: 0.85rem;
  }
  .games {
    display: grid;
    gap: 0.5rem;
  }
  .games li {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  .games b {
    letter-spacing: 0.15em;
    font-size: 1.25rem;
  }
  .games a {
    margin-left: auto;
  }
</style>
