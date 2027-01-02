<script lang="ts">
  import { onMount } from 'svelte'
  import {
    estimateSeconds,
    levelsOf,
    planKinds,
    sizeOf,
    sizesFor,
  } from '../../../shared/plan.ts'
  import { canCome, isOn, media, type Medium } from '../../../shared/media.ts'
  import { breaksOf, defaultRules } from '../../../shared/rules.ts'
  import {
    difficulties,
    everyLevel,
    fixedSize,
    folderKinds,
    isClip,
    kinds,
    langs,
    mostOf,
    offeredKinds,
    questionless,
    typeOf,
    type Difficulty,
    type Folders,
    type Kind,
    type Lang,
    type Settings,
  } from '../../../shared/types.ts'
  import { rest, subKey } from '../../../shared/subthemes.ts'
  import { groupKey, totalOf } from '../../../shared/total.ts'
  import { hasRankings } from '../../../shared/star.ts'
  import { folderThemes } from '../../../shared/tracks.ts'
  import Break from '../lib/Break.svelte'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Source from '../lib/Source.svelte'
  import Subthemes from '../lib/Subthemes.svelte'
  import Tips from '../lib/Tips.svelte'
  import { adminKey, day, i18n, number, recall, remember, t } from '../lib/i18n.svelte.ts'
  import { publicInfo, themeName } from '../lib/session.svelte.ts'

  /** The packs that the server makes of files, in the place of those online. */
  const ownNames = ['my-music', 'my-videos', 'my-pictures']

  interface Setup {
    packs: {
      name: string
      title: string
      author: string
      licence: string
      attribution?: string
      extracted?: string
      /** The languages in which it has a picture for the mystery star. */
      stars: string[]
      /** The types of question that it plays from YouTube. */
      youtube: string[]
      counts: {
        lang: string
        type: string
        theme: string
        /** Absent from a theme that has nothing to separate. */
        sub?: string
        difficulty: number
        /** Of *this one, that one or both* only. */
        group?: number
        /** Absent from a written question. */
        medium?: Medium
        count: number
      }[]
    }[]
    folders: Folders
  }

  let problem = $state('')
  let setup = $state.raw<Setup | null>(null)
  let busy = $state(false)

  const defaults: Settings = {
    lang: 'fr',
    difficulty: 'normal',
    rounds: 8,
    // The rising ladder is long: it is for the admin to add it.
    kinds: offeredKinds.filter((kind) => kind !== 'ladder'),
    themes: [],
    without: [],
    packs: [],
    lastDouble: true,
    teams: true,
    actions: true,
    ownMusic: false,
    media: [...media],
    guests: true,
    mixed: true,
    adaptive: true,
    games: true,
    duels: true,
    tokens: false,
    pot: true,
    star: true,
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
  const breaks = $derived(breaksOf(rules, settings))
  const lengths = ['short', 'normal', 'long'] as const
  const size = (kind: Kind) => sizeOf(rules, settings, kind)
  function resize(kind: Kind, by: number) {
    const wanted = Math.max(1, Math.min(mostOf(kind), size(kind) + by))
    settings.questions = { ...settings.questions, [kind]: wanted }
  }
  const isLength = (length: (typeof lengths)[number]) =>
    Object.entries(sizesFor(rules, length)).every(([kind, count]) => size(kind as Kind) === count)

  /** The sub-themes of each theme in the language of the questions, whatever the packs switched on. */
  const subthemes = $derived.by(() => {
    const found = new Set<string>()
    for (const { lang, theme, sub } of setup?.packs.flatMap((pack) => pack.counts) ?? []) {
      if (lang === settings.lang && sub) found.add(subKey(theme, sub))
    }
    return new Map(
      (publicInfo()?.themes ?? []).map(({ id, subthemes = [] }) => [
        id,
        [...subthemes.map((sub) => sub.id), rest].filter((sub) => found.has(subKey(id, sub))),
      ]),
    )
  })
  const subsOf = (theme: string) => subthemes.get(theme) ?? []
  const isOff = (theme: string, sub?: string) =>
    sub !== undefined && !!settings.without?.includes(subKey(theme, sub))
  const subsOn = (theme: string) =>
    settings.themes.includes(theme) ? subsOf(theme).filter((sub) => !isOff(theme, sub)) : []
  const isPartial = (theme: string) =>
    settings.themes.includes(theme) && subsOf(theme).some((sub) => isOff(theme, sub))
  /** The theme whose sub-themes are shown. */
  let unfolded = $state<string | null>(null)

  function setTheme(theme: string, on: boolean, off: string[] = []) {
    const others = settings.themes.filter((id) => id !== theme)
    settings.themes = on ? [...others, theme] : others
    settings.without = [
      ...(settings.without ?? []).filter((key) => !subsOf(theme).some((sub) => key === subKey(theme, sub))),
      ...off.map((sub) => subKey(theme, sub)),
    ]
  }
  function toggleSub(theme: string, sub: string) {
    const on = toggle(subsOn(theme), sub)
    setTheme(theme, on.length > 0, on.length > 0 ? subsOf(theme).filter((id) => !on.includes(id)) : [])
  }

  /** Questions available for each kind and theme, with the current settings. */
  const stock = $derived.by(() => {
    const levels = levelsOf(rules, settings)
    const byKind = new Map<Kind, Map<string, number>>()
    for (const kind of kinds) byKind.set(kind, new Map())
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, type, theme, sub, difficulty, medium = null, count } of pack.counts) {
        if (isOff(theme, sub) || !isOn(settings, medium)) continue
        const kind = kinds.find((k) => typeOf[k] === type)!
        const near = difficulty === 0 || everyLevel(kind) || levels.includes(difficulty)
        if (lang !== settings.lang || !near) continue
        const themes = byKind.get(kind)!
        themes.set(theme, (themes.get(theme) ?? 0) + count)
      }
    }
    return byKind
  })
  /** The same for each sub-theme, all kinds together, those that are off included. */
  const inSubs = $derived.by(() => {
    const levels = levelsOf(rules, settings)
    const counts = new Map<string, number>()
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, theme, sub, difficulty, medium = null, count } of pack.counts) {
        if (!isOn(settings, medium) || !sub || lang !== settings.lang) continue
        if (difficulty > 0 && !levels.includes(difficulty)) continue
        counts.set(subKey(theme, sub), (counts.get(subKey(theme, sub)) ?? 0) + count)
      }
    }
    return counts
  })
  /** Themes that only a folder can fill, such as the adverts: nothing to show without one. */
  const folderOnly = $derived.by(() => {
    const stocked = new Set(setup?.packs.flatMap((pack) => pack.counts.map(({ theme }) => theme)))
    return (publicInfo()?.themes ?? []).flatMap(({ id }) => folderThemes.includes(id) && !stocked.has(id) ? id : [])
  })
  const allThemes = $derived(
    (publicInfo()?.themes ?? []).filter(({ id }) => settings.ownMusic || !folderOnly.includes(id)),
  )
  function setOwnMusic(on: boolean) {
    settings.ownMusic = on
    for (const theme of folderOnly) setTheme(theme, on)
  }
  const inTheme = (theme: string) =>
    kinds.reduce((sum, kind) => sum + (stock.get(kind)!.get(theme) ?? 0), 0)
  /** What the box says of a theme and of a pack. */
  const aboutTheme = (theme: string) => {
    const has = kinds.filter((kind) => kind !== 'ladder' && stock.get(kind)!.has(theme))
    const list = new Intl.ListFormat(i18n.lang).format(has.map((kind) => i18n.names.kinds[kind].name))
    if (has.length === 0 && folderOnly.includes(theme)) return t('tipFolderTheme')
    return has.length === 0 ? t('tipNoTheme') : t('tipTheme', { n: inTheme(theme), kinds: list })
  }
  const aboutPack = ({ author, attribution, counts }: Setup['packs'][number]) => {
    const n = counts.reduce((sum, { lang, count }) => sum + (lang === settings.lang ? count : 0), 0)
    const from = attribution ?? (author && t('tipAuthor', { author }))
    return [t('tipPack', { n }), from].filter(Boolean).join(' ')
  }
  /** The rising ladder takes its questions at every level, and only comes when it is whole. */
  const forLadder = $derived.by(() => {
    const themes = new Map<string, number>()
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, type, theme, sub, count } of pack.counts) {
        if (lang !== settings.lang || type !== typeOf.ladder) continue
        if (settings.themes.includes(theme) && !isOff(theme, sub)) {
          themes.set(theme, (themes.get(theme) ?? 0) + count)
        }
      }
    }
    return themes
  })
  /** This one, that one or both: a round plays a single group. */
  const forPair = $derived.by(() => {
    const groups = new Map<string, number>()
    for (const pack of setup?.packs ?? []) {
      if (!settings.packs.includes(pack.name)) continue
      for (const { lang, theme, sub, group, count } of pack.counts) {
        if (group === undefined || lang !== settings.lang || isOff(theme, sub)) continue
        if (!settings.themes.includes(theme)) continue
        const key = groupKey(theme, group)
        groups.set(key, (groups.get(key) ?? 0) + count)
      }
    }
    return groups
  })
  const ladder = $derived(
    [...forLadder.values()].reduce((sum, count) => sum + count, 0) >= rules.kinds.ladder.questions
      ? 1
      : 0,
  )
  /** The flags are drawn by the server: they need neither a question nor a theme. */
  const themesOf = (kind: Kind) => {
    const known = settings.themes.filter((theme) => (stock.get(kind)!.get(theme) ?? 0) > 0).length
    if (questionless(kind)) return 1
    if (kind === 'ladder') return ladder
    // What is in the folder is only known once it is chosen, on the main screen.
    if (kind !== 'music' || !settings.ownMusic || !isOn(settings, 'sound')) return known
    return Math.max(known, settings.themes.some((theme) => folderThemes.includes(theme) && !isOff(theme, rest)) ? 1 : 0)
  }
  /** The packs made of the files of the server, and what it could not read at startup. */
  const ownPacks = $derived((setup?.packs ?? []).flatMap(({ name }) => (ownNames.includes(name) ? name : [])))
  const unreachable = $derived(folderKinds.filter((kind) => setup?.folders[kind] === 'unreachable'))
  const mediaTip = $derived(
    ownPacks.length > 0 ? 'tipServerMedia' : unreachable.length > 0 ? 'tipNoAccess' : 'tipNoServerMedia',
  )
  function setServerMedia(on: boolean) {
    const others = settings.packs.filter((name) => !ownPacks.includes(name))
    settings.packs = on ? [...others, ...ownPacks] : others
  }
  const fromYoutube = (kind: Kind) =>
    setup!.packs.some(({ name, youtube }) => settings.packs.includes(name) && youtube.includes(typeOf[kind]))
  /** What a game asks in all, with each of the three shortcuts. */
  const totals = $derived.by(() => {
    const playable = new Map(
      kinds.map((kind) => {
        const themes = kind === 'ladder' ? forLadder : stock.get(kind)!
        return [kind, new Map([...themes].filter(([theme]) => settings.themes.includes(theme)))]
      }),
    )
    playable.set('pair', forPair)
    // Nobody knows yet what the folder of the admin holds: enough, until it is chosen.
    if (settings.ownMusic && themesOf('music') > 0) playable.set('music', new Map([['', Infinity]]))
    return new Map(
      lengths.map((length) => {
        const questions = sizesFor(rules, length)
        return [length, totalOf(rules, { ...settings, questions }, playable)]
      }),
    )
  })
  const totalText = (length: (typeof lengths)[number]) => {
    const { count, exact } = totals.get(length)!
    if (count === 0) return ''
    return t(count === 1 ? 'oneQuestion' : 'questionsCount', { n: exact ? count : `≈ ${count}` })
  }
  const starReady = $derived(
    hasRankings(rules, settings.rounds) &&
      !!setup?.packs.some(({ name, stars }) => settings.packs.includes(name) && stars.includes(settings.lang)),
  )
  const minutes = $derived.by(() => {
    if (!publicInfo()) return 0
    const plan = planKinds(
      settings.rounds,
      settings.kinds.map((kind) => ({ kind, themes: themesOf(kind) })),
      () => 0.5,
    )
    return Math.round(estimateSeconds(rules, plan, { ...settings, star: settings.star && starReady }) / 60)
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
    const reply = await call('/api/games', { ...$state.snapshot(settings), star: settings.star && starReady })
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
    <h1><a href="/">Knowledge Party</a></h1>
    <LangSwitch />
  </header>

  {#if setup}
    <section class="card stack">
      <div class="columns">
        <div class="stack">
          <h2>{t('newGame')}</h2>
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

          <Break
            id="break-question"
            label={t('breakQuestion')}
            tip={t('tipBreakQuestion')}
            value={breaks.reveal}
            onset={(reveal) => (settings.breaks = { ...settings.breaks, reveal })}
          />
          <Break
            id="break-round"
            label={t('breakRound')}
            tip={t('tipBreakRound')}
            value={breaks.ranking}
            onset={(ranking) => (settings.breaks = { ...settings.breaks, ranking })}
          />

          {#if languages.length > 1}
            <fieldset>
              <legend>{t('questionLang')}</legend>
              {#each languages as lang (lang)}
                <label class="chip" data-tip={t('tipLang')}>
                  <input
                    type="radio"
                    value={lang}
                    bind:group={settings.lang}
                    onchange={() => (settings.without = [])}
                  />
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
            <label class="chip" data-tip={t('tipGames')}>
              <input type="checkbox" bind:checked={settings.games} />
              {t('withGames')}
            </label>
            <label class="chip" data-tip={t('tipDuels')}>
              <input type="checkbox" bind:checked={settings.duels} />
              {t('withDuels')}
            </label>
            <label class="chip" data-tip={t('tipTokens', { n: rules.tokens.count, gain: number(rules.tokens.gain) })}>
              <input type="checkbox" bind:checked={settings.tokens} />
              {t('withTokens')}
            </label>
            <label class="chip" data-tip={t('tipPot', { n: rules.pot.points })}>
              <input type="checkbox" bind:checked={settings.pot} />
              {t('withPot')}
            </label>
            {#if setup.packs.some(({ stars }) => stars.length > 0)}
              <label
                class={['chip', { empty: !starReady }]}
                data-tip={t(starReady ? 'tipStar' : 'tipNoStar', { n: rules.star.rounds })}
              >
                <input
                  type="checkbox"
                  disabled={!starReady}
                  checked={settings.star && starReady}
                  onchange={({ currentTarget }) => (settings.star = currentTarget.checked)}
                />
                {t('withStar')}
              </label>
            {/if}
            <label class="chip" data-tip={t('tipDouble')}>
              <input type="checkbox" bind:checked={settings.lastDouble} />
              {t('lastDouble')}
            </label>
            {#if setup.folders.music || setup.folders.videos || setup.folders.pictures}
              <label class={['chip', { empty: ownPacks.length === 0 }]} data-tip={t(mediaTip)}>
                <input
                  type="checkbox"
                  disabled={ownPacks.length === 0}
                  checked={ownPacks.some((name) => settings.packs.includes(name))}
                  onchange={({ currentTarget }) => setServerMedia(currentTarget.checked)}
                />
                {t('serverMedia')}
              </label>
            {/if}
            {#if canCome(settings, 'music')}
              <label class="chip" data-tip={t('tipOwnMusic')}>
                <input
                  type="checkbox"
                  checked={settings.ownMusic}
                  onchange={({ currentTarget }) => setOwnMusic(currentTarget.checked)}
                />
                {t('ownMusic')}
              </label>
            {/if}
          </div>
          {#if unreachable.length > 0}
            <p class="problem" role="status">
              {t('noAccess', {
                list: new Intl.ListFormat(i18n.lang).format(unreachable.map((kind) => t(`folder_${kind}`))),
              })}
            </p>
          {/if}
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
                  ><span
                    >{t(`length_${length}`)} <small class="number">{totalText(length)}</small></span
                  ></button
                >
              {/each}
            </legend>
            {#each offeredKinds as kind (kind)}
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
                    {#if questionless(kind)}{t('noTheme')}
                    {:else if kind === 'ladder' && count > 0}{t('onceOnly')}
                    {:else}{count === 1 ? t('oneTheme') : t('fewThemes', { n: count })}{/if}
                  </small>
                </label>
                {#if on && !fixedSize(kind)}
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
                      disabled={size(kind) >= mostOf(kind)}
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
                onclick={() => {
                  settings.themes = allThemes.map(({ id }) => id)
                  settings.without = []
                }}>{t('all')}</button
              >
              <button
                class="quiet"
                data-tip={t('tipNone')}
                onclick={() => {
                  settings.themes = []
                  settings.without = []
                }}>{t('noneOf')}</button
              >
            </legend>
            {#each allThemes as { id } (id)}
              {const partial = $derived(isPartial(id))}
              {const all = $derived(settings.themes.includes(id) && !partial)}
              <div
                class={[
                  'chip',
                  'theme',
                  { empty: inTheme(id) === 0 && !folderOnly.includes(id), partial, unfolded: unfolded === id },
                ]}
              >
                <label data-tip={aboutTheme(id)}>
                  <input
                    type="checkbox"
                    checked={all}
                    indeterminate={partial}
                    onchange={() => setTheme(id, !all)}
                  />
                  <span id="theme-{id}">{themeName(id)}</span>
                  <small class="number">{folderOnly.includes(id) ? '?' : inTheme(id)}</small>
                </label>
                {#if subsOf(id).length > 0}
                  <Subthemes
                    theme={id}
                    subs={subsOf(id)}
                    on={subsOn(id)}
                    counts={inSubs}
                    open={unfolded === id}
                    ontoggle={(sub) => toggleSub(id, sub)}
                    onunfold={() => (unfolded = unfolded === id ? null : id)}
                  />
                {/if}
              </div>
            {/each}
          </fieldset>
        </div>
        <div class="stack bottom">
          <div class="line end">
            <fieldset class="media">
              <legend>{t('mediaIn')}</legend>
              {#each media as medium (medium)}
                <label class="chip" data-tip={t(`tipMedia_${medium}`)}>
                  <input
                    type="checkbox"
                    checked={isOn(settings, medium)}
                    onchange={() => (settings.media = toggle(settings.media!, medium))}
                  />
                  {t(`media_${medium}`)}
                </label>
              {/each}
              <label
                class="chip"
                data-tip={t('tipMediaGuests', {
                  risk: i18n.names.kinds.risk.name,
                  hints: i18n.names.kinds.hints.name,
                  estimate: i18n.names.kinds.estimate.name,
                })}
              >
                <input type="checkbox" bind:checked={settings.guests} />
                {t('mediaGuests')}
              </label>
            </fieldset>
            {#if kinds.some((kind) => isClip(kind) && canCome(settings, kind) && themesOf(kind) > 0 && fromYoutube(kind))}
              <small>{t('fromYoutube')}</small>
            {/if}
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
      </div>
    </section>
    <footer class="soft">
      <details>
        <summary>{t('packsLine', { n: settings.packs.length, total: setup.packs.length })}</summary>
        <fieldset aria-label={t('packs')}>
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
        {#each setup.packs as { name, attribution, extracted } (name)}
          {#if attribution}
            <p>{attribution}{#if extracted}{' '}{t('extracted', { date: day(extracted) })}{/if}</p>
          {/if}
        {/each}
      </details>
      <!-- Word for word what TMDB asks for. -->
      {#if publicInfo()?.posters}
        <p lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      {/if}
      <Source />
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
  .chip:has(:checked),
  .chip.partial {
    border-color: var(--lamp);
    background: color-mix(in srgb, var(--lamp) 18%, transparent);
  }
  .theme {
    flex-wrap: nowrap;
  }
  .kind,
  .unfolded {
    flex-wrap: wrap;
  }
  .kind,
  .theme {
    row-gap: 0;
    padding-block: 0;
    cursor: auto;
  }
  .kind label,
  .theme label {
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
  .unfolded {
    flex-basis: 100%;
    border-radius: 1.5rem;
  }
  legend button small {
    /* Not underlined with the name. */
    display: inline-block;
    margin-left: 0.15rem;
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
  .media {
    font-size: 1rem;
  }
  footer {
    display: grid;
    gap: 0.25rem;
    font-size: 0.8rem;
    /* A long address must not widen the page. */
    overflow-wrap: anywhere;
  }
  summary {
    width: fit-content;
    padding-block: 0.75rem;
    font-size: 1rem;
    font-weight: 750;
    cursor: pointer;
  }
  /* As large as the other choices. */
  footer fieldset {
    margin-bottom: 0.75rem;
    font-size: 1rem;
    color: var(--ink);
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
    main {
      padding-bottom: 0.5rem;
    }
    .columns {
      grid-template-columns: minmax(0, 1fr) minmax(0, 2.2fr);
      column-gap: 2.5rem;
    }
    .bottom {
      grid-column: 1 / -1;
    }
    /* One source after the other, and not one per line. */
    footer {
      position: relative;
      display: block;
    }
    /* Beside the line of the packs. */
    footer > :global(p:last-child) {
      position: absolute;
      top: 0;
      right: 0;
    }
    footer p {
      display: inline;
      margin-right: 0.75em;
    }
    /* A mouse needs less room than a finger. */
    @media (pointer: fine) {
      .chip {
        min-height: 34px;
        padding-inline: 0.7rem;
      }
      .content fieldset,
      footer fieldset,
      .options {
        gap: 0.4rem;
      }
      summary {
        padding-block: 0.35rem;
      }
      footer > :global(a) {
        top: 0.35rem;
      }
      .kind,
      .theme {
        padding-block: 0;
      }
      .kind label,
      .theme label {
        min-height: 30px;
      }
      .kind .stepper {
        margin-right: -0.5rem;
      }
      .kind .stepper button {
        width: 30px;
        min-height: 30px;
      }
      legend button {
        min-height: 26px;
      }
      .columns > .stack {
        gap: 0.55rem;
      }
      /* The name of a short choice is on its line: a floating legend is laid out as any other element. */
      .columns > .stack:first-child fieldset,
      .media {
        align-items: center;
      }
      .columns > .stack:first-child legend,
      .media legend {
        float: left;
        margin: 0 0.35rem 0 0;
      }
      .line .stepper button {
        min-height: 40px;
      }
    }
  }
</style>
