<script lang="ts">
  import { untrack } from 'svelte'
  import type { AdminAction } from '../../../shared/messages.ts'
  import { canCome } from '../../../shared/media.ts'
  import { breaksOf, defaultRules, planTime, watchTime } from '../../../shared/rules.ts'
  import { hintsAt } from '../../../shared/scoring.ts'
  import { readTrack } from '../../../shared/tracks.ts'
  import { isClip, isPlayed, type Kind } from '../../../shared/types.ts'
  import Actions from '../lib/Actions.svelte'
  import Axis from '../lib/Axis.svelte'
  import Badge from '../lib/Badge.svelte'
  import Banner from '../lib/Banner.svelte'
  import Break from '../lib/Break.svelte'
  import Curve from '../lib/Curve.svelte'
  import Clip from '../lib/Clip.svelte'
  import { clip } from '../lib/clip.svelte.ts'
  import { beatAt } from '../lib/countdown.ts'
  import Duel from '../lib/Duel.svelte'
  import Flag from '../lib/Flag.svelte'
  import Found from '../lib/Found.svelte'
  import Grid from '../lib/Grid.svelte'
  import Lamps from '../lib/Lamps.svelte'
  import Ladder from '../lib/Ladder.svelte'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Last from '../lib/Last.svelte'
  import LettersBoard from '../lib/LettersBoard.svelte'
  import Example from '../lib/mini/Example.svelte'
  import Item from '../lib/mini/Item.svelte'
  import type { MiniGame } from '../../../shared/minigames.ts'
  import Race from '../lib/mini/Race.svelte'
  import Mark from '../lib/Mark.svelte'
  import Next from '../lib/Next.svelte'
  import { setMood } from '../lib/mood.ts'
  import { choiceName } from '../lib/pair.ts'
  import Star from '../lib/Star.svelte'
  import Picture from '../lib/Picture.svelte'
  import Programme from '../lib/Programme.svelte'
  import Qr from '../lib/Qr.svelte'
  import Ready from '../lib/Ready.svelte'
  import Recap from '../lib/Recap.svelte'
  import Standings from '../lib/Standings.svelte'
  import Steps from '../lib/Steps.svelte'
  import Trail from '../lib/Trail.svelte'
  import { adminKey, i18n, number, recall, remember, sharedOut, someOf, t } from '../lib/i18n.svelte.ts'
  import { music } from '../lib/music.svelte.ts'
  import { starPicture } from '../lib/star.svelte.ts'
  import { pictures } from '../lib/pictures.svelte.ts'
  import { guestName, publicInfo, Session, themeName } from '../lib/session.svelte.ts'
  import { sound } from '../lib/sound.svelte.ts'

  // The address never changes without a new page.
  // svelte-ignore state_referenced_locally
  let { code }: { code: string } = $props()
  // svelte-ignore state_referenced_locally
  const session = new Session(code, recall(adminKey(code)) ?? '')

  let people = $state<HTMLDialogElement>()
  let pace = $state<HTMLDialogElement>()
  let asking = $state<{ text: string; then: AdminAction } | null>(null)
  let sure = $state<HTMLDialogElement>()

  const view = $derived(session.host)
  const phase = $derived(view?.phase)
  const question = $derived(view?.question ?? null)
  const address = $derived(`${publicInfo()?.publicUrl ?? location.origin}/${code}`)
  const shortAddress = $derived(address.replace(/^https?:\/\//, ''))
  const seconds = $derived(view?.openAt ? Math.max(0, (session.now - view.openAt) / 1000) : 0)
  const left = $derived(Math.max(0, (question?.limit ?? 0) - seconds))
  const hintsShown = $derived(
    !question?.hints
      ? 0
      : phase === 'reveal'
        ? 4
        : phase === 'reading'
          ? 0
          : hintsAt(publicInfo()?.rules ?? defaultRules, seconds),
  )
  const playing = $derived(
    phase !== undefined && !['lobby', 'podium', 'closed'].includes(phase),
  )
  /** Rising ladder: beyond, only their number. */
  const mostLines = 8
  /** Mini-games whose solutions are lines of text, not grids: there is room to write them larger. */
  const lines: MiniGame[] = ['sequence', 'stroop', 'sums', 'rotation']
  const headcount = $derived(
    [
      view?.players === 1 ? t('player1') : t('players', { n: view?.players ?? 0 }),
      ...(view?.teams?.length
        ? [view.teams.length === 1 ? t('team1') : t('teams', { n: view.teams.length })]
        : []),
    ].join(' · '),
  )
  /** During an interlude: the texts of its game. */
  const game = $derived(view?.interlude ? i18n.names.games[view.interlude.game] : null)
  /** During a duel; at the ranking, it is only asked for. */
  const duel = $derived(phase === 'ranking' ? null : (view?.duel ?? null))
  const alone = $derived(view?.people.filter(({ team }) => !team) ?? [])
  const chooser = $derived(
    view?.standings.find(({ id }) => id === (view.themeChoice ?? view.roundChoice)?.chooser)?.name ?? '',
  )

  const act = (action: AdminAction) => session.admin(action)
  function confirm(text: string, then: AdminAction) {
    asking = { text, then }
    sure?.showModal()
  }

  // --- Blind test and clips
  const asked = $derived(phase !== 'reveal' && isPlayed(question?.kind) && !view?.picture ? question : null)
  /** A question with a video, not with a sound; a mini-game or a duel during the round has none. */
  const filmed = $derived(isClip(question?.kind ?? view?.loads ?? view?.round?.kind) && !view?.interlude && !duel)
  const track = $derived(view?.track ?? null)
  const excerpt = $derived.by(() => {
    // What happens next: each scene has its own length.
    if (asked?.kind === 'witness') return track?.id === asked.id ? (track.length ?? 0) : 0
    const kind = asked && (asked.kind as Kind)
    const own = kind && (publicInfo()?.rules ?? defaultRules).kinds[kind]
    return own && 'excerpt' in own ? own.excerpt : 0
  })
  /** In *what happens next*, the excerpt comes before the answers. */
  const lead = $derived(asked?.kind === 'witness' ? excerpt : 0)
  /** Where the video stops: after the answers, the scene goes on. */
  const stop = $derived(phase === 'sequel' ? excerpt + (track?.sequel ?? 0) : excerpt)
  /** Only the music or the video is heard during its question. */
  const listening = $derived(phase === 'question' && asked !== null && asked.kind !== 'witness')
  const audible = $derived(sound.on && !sound.blocked)
  const start = $derived(publicInfo()?.rules.kinds.music.start ?? 0)
  const onVideo = ({ from }: { from: string }) => from === 'youtube' || from === 'video'
  $effect(() => {
    // The tab that has the sound loads the excerpt; the folder may be chosen later.
    void music.chosen
    if (!track || onVideo(track) || !audible) return
    untrack(() => {
      const { id } = track
      void music.load(track, code, session.key, start).then((ok) => {
        if (ok !== null) session.track(id, ok)
      })
    })
  })
  /** The game waits for the main screen, which must say what it has. */
  const waiting = $derived(phase === 'loading' || !!view?.paused?.music)
  const late = $derived(!!view?.paused?.music && phase === 'loading')
  let wasLate = false
  $effect(() => {
    // "Resume" tries again a video that does not come.
    if (wasLate && !late && phase === 'loading') untrack(() => clip.retry())
    wasLate = late
    clip.held = phase === 'reveal' || (!!view?.paused && !view.paused.music)
  })
  $effect(() => {
    // Unlike a sound, a video is seen while it loads: only when the game waits for it.
    if (!track || !onVideo(track) || !audible || !waiting || clip.held || !clip.box) return
    const { kinds } = publicInfo()?.rules ?? defaultRules
    const kind = question?.kind ?? view?.loads
    const share = kind === 'film' || kind === 'year' ? kinds[kind].start : 0
    untrack(() => {
      const { id } = track
      void clip.load(track, share, code, session.key).then((ok) => {
        if (ok === null) return
        // In the middle of its question, nothing can replace it any more.
        const over = !ok && phase !== 'loading'
        if (over) clip.skip(id)
        // Without the sound, the question waits: said, or tried again, once it is back.
        if (audible) session.track(id, ok || over, ok ? Math.round(clip.start) : undefined)
      })
    })
  })
  const loaded = $derived(filmed ? clip.loaded : music.loaded)
  $effect(() => {
    // Said when it matters, and again when a main screen connects: the server then forgets it.
    if (waiting && audible && track && loaded === track.id) session.track(track.id, true)
  })
  /** Seconds since the start of the excerpt, by the clock of the server; negative before it. */
  const at = $derived(
    asked && phase === 'sequel' && view?.endsAt
      ? stop - (view.endsAt - session.now) / 1000
      : !asked || !view?.openAt || (phase !== 'reading' && phase !== 'question')
        ? null
        : (session.now - view.openAt) / 1000 + lead,
  )
  /** The screen was opened again in the middle of a question; another tab may have the sound. */
  const lost = $derived.by(() => {
    if (!asked || view?.paused || !sound.on) return null
    if (phase === 'sequel') return loaded === asked.id && clip.without !== asked.id ? null : asked.id
    if (loaded === asked.id) return null
    // Nothing is left to see: the question can go on.
    return filmed && at !== null && at >= excerpt ? null : asked.id
  })
  $effect(() => {
    if (lost === null || (phase !== 'reading' && phase !== 'question' && phase !== 'sequel')) return
    const timer = setTimeout(() => session.track(lost, false), 1000)
    return () => clearTimeout(timer)
  })
  /** The same, or null when it must be silent. */
  const position = $derived.by(() => {
    const { paused = null } = view ?? {}
    if (paused && (paused.resumeAt === null || session.now < paused.resumeAt)) return null
    return at !== null && at >= 0 && at < stop ? at : null
  })
  $effect(() => music.follow(asked?.id ?? null, position, !sound.on, sound.volume))
  $effect(() => () => music.follow(null, null, true))
  $effect(() => {
    if (!clip.follow(asked?.id ?? null, position, !sound.on, sound.volume)) session.track(asked!.id, false)
  })
  /** Where the excerpt goes on after the countdown of a pause. */
  const again = $derived(
    view?.paused?.resumeAt && view.openAt ? (view.paused.resumeAt - view.openAt) / 1000 + lead : null,
  )
  $effect(() => {
    if (again !== null && again >= 0 && again < excerpt && clip.loaded === asked?.id) clip.place(again)
  })
  /** The excerpt is still to be watched, although the answers may be open. */
  const watching = $derived(filmed && at !== null && at < stop)
  /** The last question asked: at its reveal, the server no longer says which one it was. */
  let last = $state<number | null>(null)
  $effect(() => {
    if (asked) last = asked.id
  })
  /** Not during a pause, unless the game waits for it. */
  const onScreen = $derived.by(() => {
    if (!view || clip.shown === null || clip.without === clip.shown) return false
    if (view.paused) return !!view.paused.music && clip.loaded === null && clip.shown === track?.id
    // Another main screen may have had this one.
    if (phase === 'reveal') return clip.shown === last
    return phase === 'loading' ? clip.shown === track?.id : watching && clip.shown === asked?.id
  })
  /** The height of what is above the player, in pixels: a long question leaves it less room. */
  let above = $state(0)
  /** Until then, no screen says what is asked. */
  const secret = $derived(question?.kind === 'witness' && phase === 'reading')

  // --- Hidden picture
  $effect(() => {
    // The one of the reveal too: this screen may have been opened again since.
    for (const picture of [view?.revealed, view?.picture]) {
      if (!picture) continue
      untrack(() => {
        void pictures.load(picture, code, session.key).then((ok) => {
          if (ok !== null && picture.id === view?.picture?.id) session.track(picture.id, ok)
        })
      })
    }
  })
  $effect(() => {
    const picture = view?.picture
    const waiting = phase === 'loading' || view?.paused?.music
    if (waiting && picture && pictures.get(picture.id)) session.track(picture.id, true)
  })
  // --- Mystery star: asked again at each phase, when the server could not give it.
  $effect(() => {
    if (view?.star && phase) void starPicture.load(code, session.key, view.star.id)
  })

  const drawn = $derived(phase === 'reveal' ? view?.revealed : view?.picture)
  const image = $derived(pictures.get(drawn?.id))

  const needsFolder = $derived(
    !!view?.settings.ownMusic && canCome(view.settings, 'music'),
  )
  const lacksFolder = $derived(track?.from === 'local' && !music.chosen)
  const musicProblem = $derived(
    lacksFolder
      ? 'musicFolder'
      : !sound.on
        ? 'musicOff'
        : sound.blocked
          ? filmed
            ? 'clipBlocked'
            : 'musicBlocked'
          : filmed
            ? 'clipWait'
            : 'musicWait',
  )
  let found = $state.raw<{ themes: Record<string, number>; ignored: number } | null>(null)
  async function chooseFolder({ currentTarget }: Event & { currentTarget: HTMLInputElement }) {
    const paths = music.choose(currentTarget.files ?? [])
    if (phase !== 'lobby') return
    const sounds = paths.filter(readTrack)
    // Any part of a big library will do.
    const some = sounds
      .map((path) => ({ path, draw: Math.random() }))
      .sort((a, b) => a.draw - b.draw)
      .slice(0, 500)
      .map(({ path }) => path)
    try {
      const reply = await fetch(`/api/games/${code}/tracks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-quiz-key': session.key },
        body: JSON.stringify({ paths: some }),
      })
      if (!reply.ok) throw new Error(reply.statusText)
      const { themes } = (await reply.json()) as { themes: Record<string, number> }
      found = { themes, ignored: paths.length - sounds.length }
    } catch {
      music.choose([])
      found = null
      folderProblem = true
      return
    }
    folderProblem = false
  }
  let folderProblem = $state(false)

  // svelte-ignore state_referenced_locally
  sound.join(code)
  /** A hidden picture is still to be looked at. */
  const unclear = $derived(
    !!question && !asked && phase === 'question' && question.limit - left < watchTime(publicInfo()?.rules ?? defaultRules, question),
  )
  /** People answer on their phones, with nothing left to watch here. */
  const open = $derived(
    (phase === 'question' || phase === 'holding' || phase === 'vote') && !view?.paused && !watching && !unclear,
  )
  $effect(() => setMood(!playing ? null : open ? 'question' : 'between'))
  $effect(() => () => setMood(null))
  let heard = ''
  let opened = false
  /** When the time of the running question is up; null when its music is all that is heard. */
  let deadline: number | null = null
  let rang = -Infinity
  $effect(() => {
    if (!view) return
    const now = `${phase}${view.round?.index}${view.progress?.index}`
    const known = heard !== ''
    const calls = open && !opened
    opened = open
    // Also after a pause: people have looked up.
    if (known && calls && ((phase === 'question' && !(asked && !filmed)) || phase === 'vote')) sound.phones()
    if (now === heard) {
      if (phase === 'question') deadline = timeUp()
      return
    }
    heard = now
    untrack(() => {
      // A little before, by this clock, is the same instant.
      if (deadline !== null && session.now > deadline - 300) {
        sound.timesUp()
        rang = performance.now()
      }
      deadline = phase === 'question' ? timeUp() : null
      if (!known) return
      const wait = Math.max(0, 0.8 - (performance.now() - rang) / 1000)
      if (phase === 'vote' && open && !calls) sound.phones(wait)
      if (phase === 'reveal') sound.intermission(wait)
      if (phase === 'podium') sound.podium()
    })
  })
  const timeUp = () =>
    listening || !question || !view?.openAt || view.paused ? null : view.openAt + question.limit * 1000
  /** The time left, on the screen and in the sound; null when nothing is counted down. */
  const countdown = $derived.by(() => {
    if (!view || view.paused) return null
    if (phase === 'question') return question && { left, total: question.limit }
    if (phase !== 'reveal' && phase !== 'ranking' && phase !== 'intro' && phase !== 'star' && phase !== 'plan') return null
    const rules = publicInfo()?.rules ?? defaultRules
    const { reveal, ranking } = breaksOf(rules, view.settings)
    const total =
      duel && !duel.theme
        ? rules.duel.choice
        : phase === 'star'
          ? rules.star.shown
          : phase === 'plan'
            ? planTime(rules, view.settings)
          : phase === 'ranking'
            ? ranking + (view.star ? rules.star.time : 0)
            : phase === 'reveal'
              ? // As the server: another game comes next.
                view.interlude || duel ? ranking : reveal
              : rules.phases[phase]
    return { left: session.until(view.endsAt, total), total }
  })
  const beat = $derived(countdown && beatAt(countdown.left))
  $effect(() => {
    if (!beat) return
    // Only a new beat is heard: neither the mute button nor a new view plays the last one again.
    untrack(() => {
      // The first one would cover the tune of the phase.
      if (!countdown || beat >= countdown.total || listening) return
      sound.beat(phase === 'question' ? 'question' : 'between', beat, countdown.total)
    })
  })

  // The home page only offers the way back to a game that exists.
  $effect(() => {
    if (session.error === 'no-game' || phase === 'closed') remember(adminKey(code), null)
  })

  // Once it is about to resume, it can be paused again.
  const held = $derived(!!view?.paused && view.paused.resumeAt === null)

  function keys(event: KeyboardEvent) {
    if (event.key !== ' ' || !playing || (event.target as HTMLElement).closest('button,input'))
      return
    event.preventDefault()
    act({ do: held ? 'resume' : 'pause' })
  }

  /** Clicked with the mouse, a button must not take the space bar, now or after its dialog. */
  function release({ detail, target }: MouseEvent) {
    if (detail > 0) (target as HTMLElement).closest<HTMLElement>('nav button, nav input')?.blur()
  }
</script>

{#snippet star(open: number[] | null)}
  {const { tiles, columns } = $derived((publicInfo()?.rules ?? defaultRules).star)}
  <Star image={starPicture.image} {tiles} {columns} {open} />
{/snippet}

{#snippet folder()}
  <div class="folder">
    <label class="button">
      {t('chooseFolder')}
      <input type="file" webkitdirectory multiple onchange={chooseFolder} />
    </label>
    <p class="soft" role="status">
      {#if folderProblem}{t('failed')}
      {:else if !found}{t('folderHelp')}
      {:else if Object.keys(found.themes).length === 0}{t('folderNone')}
      {:else}
        {t('folderFound', {
          list: Object.entries(found.themes)
            .map(([theme, n]) => `${themeName(theme)} (${n})`)
            .join(', '),
        })}
        {#if found.ignored > 0}{t('folderIgnored', { n: found.ignored })}{/if}
      {/if}
    </p>
  </div>
{/snippet}

<svelte:window
  onkeydown={keys}
  onkeyup={() => sound.wake()}
  onclickcapture={release}
  onclick={() => sound.wake()}
/>

{#if session.error === 'not-admin' || session.error === 'no-game'}
  <section class="alone">
    <h1>{i18n.names.errors[session.error]}</h1>
    <a class="button main" href="/">{t('home')}</a>
  </section>
{:else if !view}
  <section class="alone"><p class="soft">{t('connecting')}</p></section>
{:else}
  <div class={['stage', { lobby: phase === 'lobby', over: view.recap }]}>
    <header>
      <!-- Always first: where the game is. -->
      {#if view.round && playing}
        <b class="where-at number">{t('round', { n: view.round.index + 1, total: view.round.total })}</b>
      {:else if view.plan && playing}
        {const total = $derived(view.plan.filter(({ kind }) => kind).length)}
        <b class="where-at number">{total === 1 ? t('planRound1') : t('planRounds', { n: total })}</b>
      {/if}
      {#if game && playing}
        <b>{t('miniGame')}</b>
        <span>{game.name}</span>
      {:else if duel && playing}
        <b>{t('duel')}</b>
        {#if duel.theme}<span class="theme">{themeName(duel.theme)}</span>{/if}
      {:else if view.round && playing}
        <span>{i18n.names.kinds[view.round.kind].name}</span>
        {const guest = $derived(guestName(view))}
        {#if guest}<b>{guest}</b>{/if}
        {const theme = $derived(view.round.theme ?? question?.theme)}
        {#if theme}<span class="theme">{themeName(theme)}</span>{/if}
        {#if view.round.double}<b class="double">{t('double')}</b>{/if}
        {#if view.round.pot}<b class="double">{t('pot')}</b>{/if}
        {#if view.progress}
          <span class="number">
            {t('question', { n: view.progress.index + 1, total: view.progress.total })}
          </span>
        {/if}
      {:else if !playing}
        <b>Knowledge Party</b>
      {/if}
      <span class="right number">{headcount}</span>
      {#if !session.online}<b class="problem" role="status">{t('reconnecting')}</b>{/if}
    </header>

    <main
      class={{ filmed, beside: (onScreen || (question?.kind === 'videogame' && image)) && phase === 'reveal', halted: view.paused }}
      style:--above="{above}px"
    >
      {#if filmed && phase && ['loading', 'reading', 'question', 'holding', 'sequel', 'reveal'].includes(phase)}
        <!-- Only an advertisement is worth a click, where the title is no secret. -->
        <Clip
          cropped={(question?.kind ?? view.loads) !== 'year' && phase !== 'sequel' && phase !== 'reveal'}
          away={!onScreen}
          inert={view.loads !== 'year' || phase !== 'loading'}
        />
      {/if}
      {#if view.paused}
        <div class="big" bind:offsetHeight={above}>
          <h1>{t('paused')}</h1>
          {#if view.paused.resumeAt}
            <p class="huge number">{Math.ceil(session.until(view.paused.resumeAt, (publicInfo()?.rules ?? defaultRules).phases.resume))}</p>
          {:else if view.paused.music}
            <p>{t(view.picture ? 'pictureWait' : musicProblem)}</p>
            {#if lacksFolder}{@render folder()}{/if}
          {:else if view.paused.auto}
            <p class="soft">{t('pausedAuto')}</p>
          {/if}
        </div>
        <!-- The absent first: they are the ones to look for. -->
        {@render crowd(view.people.toSorted((a, b) => Number(a.here) - Number(b.here)), !!view.solution)}
      {/if}
      {#if view.paused && phase !== 'reveal' && phase !== 'ranking' && phase !== 'star' && phase !== 'plan'}
        <!-- Nobody uses the pause to think. -->
      {:else if phase === 'lobby'}
        {#if needsFolder}
          {@render folder()}
        {/if}
        {#if view.people.length === 0}
          <p class="soft wait">{t('noPlayer')}</p>
        {:else}
          {#if view.teams?.length}
            <ul class="teams">
              {#each view.teams as team (team.id)}
                <li class="pop">
                  <b><Badge badge={team.badge} /> {team.name}</b>
                  <span>
                    {#each view.people.filter((person) => person.team === team.id) as { id, nick, here }, i (id)}
                      {i > 0 ? ', ' : ''}<span class={{ away: !here }}
                        >{nick}{#if !here}{' '}<small><i>({t('away')})</i></small>{/if}</span
                      >
                    {/each}
                  </span>
                </li>
              {/each}
            </ul>
          {/if}
          {@render crowd(alone)}
        {/if}
      {:else if phase === 'plan' && view.plan}
        <div class="plan-title">
          <h1 class="question">{t('planTitle')}</h1>
          <p class="soft"><small>{t('planMayChange')}</small></p>
        </div>
        <Programme steps={view.plan} teams={!!view.teams?.length} double={view.options.lastDouble} />
      {:else if view.interlude && game && phase === 'intro'}
        <div class="big">
          <h1 class="pop">{game.name}</h1>
          <p>{game.rule}</p>
          <Example game={view.interlude.game} />
        </div>
      {:else if duel && phase === 'intro'}
        <div class="big">
          <h1 class="pop">{t('duel')}</h1>
          <Duel {duel} large />
          {#if duel.theme}
            <p class="theme pop">{themeName(duel.theme)}</p>
          {:else}
            <h2>{t('duelChooses', { name: duel.challenger.name })}</h2>
            <p class="options">
              {#each duel.options as theme (theme)}<span class="theme">{themeName(theme)}</span>{/each}
            </p>
          {/if}
          <p>
            {t(duel.doubles ? 'duelRule' : 'duelRuleAlone', {
              ...{ n: (publicInfo()?.rules ?? defaultRules).duel.points },
              ...{ name: duel.challenger.name, other: duel.opponent.name },
            })}
          </p>
        </div>
      {:else if phase === 'intro' && view.round}
        <div class="big">
          <h1 class="pop">{i18n.names.kinds[view.round.kind].name}</h1>
          {#if view.round.theme}<p class="theme">{themeName(view.round.theme)}</p>{/if}
          {#if view.round.options}
            <p class="versus">{view.round.options.join(t('orElse'))}</p>
          {/if}
          {#if view.round.pot}
            {const { points: n, most } = $derived((publicInfo()?.rules ?? defaultRules).pot)}
            <h2 class="pop">{t('potTitle', { n })}</h2>
            <p>{t('potRule', { n, most })}</p>
          {:else}<p>{i18n.names.kinds[view.round.kind].rule}</p>{/if}
        </div>
      {:else if phase === 'loading' && filmed}
        <h1 class="ready" bind:offsetHeight={above}>{t('getReady')}</h1>
        <p class="where" role="status">{t(audible ? 'clipLoads' : musicProblem)}</p>
      {:else if phase === 'loading'}
        <div class="big"><h1>{t('getReady')}</h1></div>
      {:else if secret || phase === 'sequel'}
        <p class="where">{t(secret ? 'watchClip' : 'watchSequel')}</p>
      {:else if view.interlude && game && question}
        {#if view.solution}
          <div class="mini told">
            <div>
              <h1 class="question small">{game.name}</h1>
              <p class="soft">{t(view.solution.grid ? 'solvedGrid' : 'miniSolution')}</p>
              {#if view.solution.grid}
                <Grid givens={question.givens!} solution={view.solution.grid} />
              {:else if question.puzzle && view.solution.play}
                {const rights = $derived(view.solution.play)}
                <!-- The last sequence to repeat holds the ones before. -->
                {const from = $derived(view.interlude.game === 'simon' ? rights.length - 1 : 0)}
                <ul class={['answers', { lines: lines.includes(view.interlude.game) }]}>
                  {#each question.puzzle.slice(from) as item, i (i)}
                    <li><Item {item} given={[]} right={rights[from + i]!} /></li>
                  {/each}
                </ul>
              {/if}
            </div>
            <div>
              {#if view.race}<Race race={view.race} />{/if}
              <Actions list={view.actions ?? []} most={mostLines} />
              <Next {view} />
            </div>
          </div>
        {:else}
          <h1 class="question">{game.name}</h1>
          <p>{game.rule}</p>
          <div class="mini running">
            <Example game={view.interlude.game} />
            {#if view.race}<Race race={view.race} />{/if}
          </div>
        {/if}
      {:else if question}
        {#if view.ladder}<Ladder ladder={view.ladder} />{/if}
        {#if duel}<Duel {duel} large />{/if}
        {#if duel && phase === 'reveal'}
          <!-- On one line when they fit: with the choices below, a television has no room left. -->
          <div class="outcome">
            {#if duel.winner === null}<p><b>{t('duelNobody')}</b></p>{/if}
            {#if duel.doubled?.length}<p>{t('duelDoubles', { names: someOf(duel.doubled, mostLines) })}</p>{/if}
            <Next {view} />
          </div>
        {/if}
        <h1
          class={['question', { small: phase === 'reveal' || phase === 'vote' || question.steps }]}
          bind:offsetHeight={above}
        >
          {question.text}
        </h1>
        {#if question.clue}<p class="where">{question.clue}</p>{/if}
        {#if (question.kind === 'picture' || question.kind === 'videogame') && drawn && (phase === 'reveal' || seconds > 0)}
          {#if image}
            <Picture
              {image}
              effect={drawn.effect}
              seconds={phase === 'reveal' ? null : seconds}
              limit={question.limit}
              at={(publicInfo()?.rules ?? defaultRules).kinds.picture.at}
            />
          {:else}<p class="soft">{t('pictureComing')}</p>{/if}
        {/if}
        {#if question.flag}
          <p class={['flag', { small: phase === 'reveal' }]}><Banner address={question.flag} /></p>
        {/if}
        {#if question.hints}
          <ol class="hints">
            {#each question.hints.slice(0, hintsShown) as hint, i (i)}
              <li class="pop"><b>{i + 1}</b>{hint}</li>
            {/each}
          </ol>
        {/if}
        {#if question.letter}
          <LettersBoard
            letter={question.letter}
            categories={question.categories!}
            doubts={view.doubts}
            found={view.found}
          />
        {/if}
        {#if phase === 'reveal' && view.solution && view.spread}
          {#if question.letter}
            <!-- Above, by category. -->
          {:else if view.solution.grid}
            <div class="solved">
              <Grid givens={question.givens!} solution={view.solution.grid} />
              <p>
                {t('solvedGrid')}<br />
                <strong class="number">
                  {view.spread.finished
                    ? t(view.spread.finished === 1 ? 'finished1' : 'finished', {
                        n: view.spread.finished,
                      })
                    : t('finished0')}
                </strong>
              </p>
            </div>
          {:else}
            <div class="solution pop">
              <span>{t('goodAnswer')}</span>
              {#if view.solution.items}
                <Axis direction={question.direction!}>
                  <ol class="ordered">
                    {#each view.solution.items as { label, value }, i (i)}
                      <li>
                        <b class="number">{value}</b>
                        <span>{label}</span>
                        <small class="number">{t('placedBy', { n: view.spread.placed[i]! })}</small>
                      </li>
                    {/each}
                  </ol>
                </Axis>
              {:else if view.solution.steps || view.solution.intruder}
                {const { placed } = $derived(view.spread)}
                <Found solution={view.solution} choices={question.choices}>
                  {#snippet count(i)}{t('foundCount', { n: placed[i]! })}{/snippet}
                </Found>
              {:else}
                <strong>
                  {typeof view.solution.answer === 'boolean'
                    ? t(view.solution.answer ? 'true' : 'false')
                    : typeof view.solution.answer === 'number'
                      ? number(view.solution.answer, question.unit)
                      : choiceName(question, view.solution.answer!)}
                </strong>
              {/if}
              {#if view.solution.explanation}<p>{view.solution.explanation}</p>{/if}
              {#if view.solution.credit}<small>{t('credit', { credit: view.solution.credit })}</small>{/if}
            </div>
          {/if}
          {#if view.spread.closest.length > 0}
            <p class="soft">{t('closest')}</p>
            <ol class="closest">
              {#each view.spread.closest as { nick, value } (nick)}
                <li><b>{nick}</b> <span class="number">{number(value, question.unit)}</span></li>
              {/each}
            </ol>
          {/if}
          {const most = $derived(Math.max(1, ...view.spread.choices.map(({ count }) => count)))}
          {#if view.spread.choices.length > 0}
            <ul class={['spread', { six: question.kind === 'list' }]}>
              {#each view.spread.choices as { label, count, right }, i (i)}
                <li class={{ good: right }}>
                  <span class="label">
                    {#if typeof label === 'boolean'}{t(label ? 'true' : 'false')}
                    {:else if question.kind === 'list'}{right ? '✓' : '✗'} {label}
                    {:else}<Mark index={i} />{#if question.flags}<Banner address={question.flags[i]!} small />{/if}{choiceName(question, label)}{/if}
                  </span>
                  <span
                    class="bar {question.kind === 'list' ? (right ? 'c' : 'b') : 'abcd'[i]}" style:--share={count / most}></span>
                  <b class="number">{count}</b>
                </li>
              {/each}
            </ul>
          {/if}
          {#if view.spread.typed.length > 0}
            <p class="soft">{t('typedAnswers')}</p>
            <ul class="typed">
              {#each view.spread.typed as { text, count, right } (text)}
                <li class={{ good: right }}>{right ? '✓' : '✗'} {text} <b class="number">{count}</b></li>
              {/each}
            </ul>
          {/if}
          {#if view.spread.silent > 0}
            <p class="soft">{t('silent', { n: view.spread.silent })}</p>
          {/if}
          {#if view.shift}
            <p class="soft shift">{t(view.shift === 'up' ? 'harder' : 'easier')}</p>
          {/if}
          {#if view.shared}<p><b>{sharedOut(view.shared)}</b></p>{/if}
          <Actions list={view.actions ?? []} most={mostLines} />
          {#if view.tokens.length > 0}
            {const { gain } = $derived((publicInfo()?.rules ?? defaultRules).tokens)}
            <p class="tokens">
              <span class="soft">{t('tokenShown', { gain: number(gain) })}</span>
              {#each view.tokens.slice(0, mostLines) as { id, name, badge }, i (id)}
                {i > 0 ? ', ' : ''}{#if badge !== null}<Badge {badge} />{/if}
                <b>{name}</b>
              {/each}
              {#if view.tokens.length > mostLines}
                {t('tokenOthers', { n: view.tokens.length - mostLines })}
              {/if}
            </p>
          {/if}
          {#if view.decided.length > 0}
            <p class="soft">{t('teamsAnswered')}</p>
            <ul class="typed teams-said">
              {#each view.decided.slice(0, mostLines) as { name, badge, answer, right }, i (i)}
                <li class={{ good: right }}>
                  {right ? '✓' : '✗'} <Badge {badge} /> {name} 
                  <b>
                    {typeof answer === 'string'
                      ? choiceName(question, answer)
                      : t(answer ? 'true' : 'false')}
                  </b>
                </li>
              {/each}
            </ul>
          {/if}
          {#if view.fallen.length > 0}
            <ul class="typed fallen">
              {#each view.fallen.slice(0, mostLines) as { name, badge, left, points }, i (i)}
                <li>
                  {#if badge !== null}<Badge {badge} />{/if}
                  {t(`fell_${left}`, { name, n: points })}
                </li>
              {/each}
              {#if view.fallen.length > mostLines}
                <li>{t('fellMore', { n: view.fallen.length - mostLines })}</li>
              {/if}
            </ul>
          {/if}
        {:else if question.pick}
          <ul class="items four flags">
            {#each question.flags! as address, i (i)}
              <li class="label"><Mark index={i} /><Banner {address} /></li>
            {/each}
          </ul>
        {:else if question.kind === 'ladder' || question.kind === 'witness' || question.kind === 'flags' || question.kind === 'duel' || (question.kind === 'risk' && view.round?.pot)}
          <ul class="items four">
            {#each question.choices! as choice, i (i)}
              <li class="label"><Mark index={i} />{choice}</li>
            {/each}
          </ul>
        {:else if question.kind === 'music' || (asked && question.kind === 'videogame')}
          <p class={['listen', { playing: music.playing }]} aria-hidden="true">
            {#each { length: 7 }, i (i)}<span style:--i={i}></span>{/each}
          </p>
          <p class="where">
            {t(lacksFolder ? 'musicFolder' : 'listen')}
          </p>
          {#if lacksFolder}{@render folder()}{/if}
          <p class="where">{t('four')} · {t('typed')} — {t('onPhones')}</p>
        {:else if question.kind === 'film' || question.kind === 'videogame'}
          <p class="where">{t('four')} · {t('typed')} — {t('onPhones')}</p>
        {:else if question.kind === 'year'}
          <p class="where">{t('aYear')}</p>
        {:else if question.kind === 'list'}
          <ul class="items six">
            {#each question.choices! as choice (choice)}<li>{choice}</li>{/each}
          </ul>
          <p class="where">{t('intruderHere')}</p>
        {:else if question.kind === 'pair'}
          <ul class="items three">
            {#each question.choices! as choice, i (i)}
              <li class="label"><Mark index={i} />{choiceName(question, choice)}</li>
            {/each}
          </ul>
        {:else if question.steps}
          {#if phase === 'reading'}
            <Steps
              steps={question.steps}
              each={question.each!}
              left={view.openAt ? Math.max(0, (view.openAt - session.now) / 1000) : 0}
            />
          {:else}
            <p class="where">{t('typeInOrder', { n: question.steps.length })}</p>
          {/if}
        {:else if question.kind === 'picture'}
          <p class="where">{t('typeOnPhones')}</p>
        {:else if question.kind === 'truefalse'}
          <p class="where">{t('true')} · {t('false')}</p>
        {:else if question.kind === 'risk'}
          <p class="where">
            {t('two')} · {t('four')}{question.typed ? ` · ${t('typed')}` : ''} — {t('onPhones')}
          </p>
        {:else if question.items}
          <Axis direction={question.direction!}>
            <!-- Side by side: in a column between the two ends, they would look sorted. -->
            <ul class="items loose">
              {#each question.items as item (item)}<li>{item}</li>{/each}
            </ul>
          </Axis>
        {:else if question.givens}
          <Grid givens={question.givens} />
        {:else if question.unit}
          <p class="where">{t('aNumber')} ({question.unit})</p>
        {/if}
      {:else if phase === 'star' && view.star?.result}
        {const { answer, credit, by, points } = $derived(view.star.result)}
        <div class="big">
          <h2>★ {t('star')}</h2>
          {@render star(null)}
          <h1 class="pop">{answer}</h1>
          <p><b>{by.length > 0 ? t('starFound', { names: someOf(by, mostLines), n: points }) : t('starNobody')}</b></p>
          {#if credit}<small>{t('credit', { credit })}</small>{/if}
        </div>
      {:else if phase === 'ranking'}
        {#if view.star}
          {const { text, open, points, named = 0 } = $derived(view.star)}
          <div class="big starred">
            <h2>★ {t('star')}</h2>
            {@render star(open)}
            <p>{text} <b class="number">{t('starWorth', { n: points })}</b></p>
            <p class="soft">
              {t('starPhones')}{#if named > 0}{' '}· {t(named === 1 ? 'starNamed1' : 'starNamed', { n: named })}{/if}
            </p>
          </div>
        {/if}
        <div class="choice">
          {#if view.plan && view.round}<Trail steps={view.plan} at={view.round.index} />{/if}
          {#if view.duel}
            <h2 class="pop">
              {t('duelAsked', { name: view.duel.challenger.name, other: view.duel.opponent.name })}
            </h2>
          {/if}
          <Next {view} />
          {#if view.last}<Last last={view.last} />{/if}
          {#if view.roundChoice && !view.roundChoice.chosen}
            <h2>{t('someoneChoosesRound', { nick: chooser })}</h2>
            <p class="options">
              {#each view.roundChoice.options as kind (kind)}
                <span class="theme">{i18n.names.kinds[kind].name}</span>
              {/each}
            </p>
          {:else if view.themeChoice?.chosen}
            <h1 class="pop">{themeName(view.themeChoice.chosen)}</h1>
          {:else if view.themeChoice}
            <h2>{t('someoneChooses', { nick: chooser })}</h2>
            <p class="options">
              {#each view.themeChoice.options as theme (theme)}
                <span class="theme">{themeName(theme)}</span>
              {/each}
            </p>
          {/if}
        </div>
        <div class="columns"><Standings list={view.standings} /></div>
      {:else if phase === 'podium' || phase === 'closed'}
        <div class="ends">
          <ol class="podium">
            {#each view.standings.slice(0, 3) as { id, name, team, score, rank, here } (id)}
              <li class="place{rank} pop">
                <span class={{ away: !here }}>
                  {#if team}<Badge badge={team.badge} />{/if}
                  {name}{#if !here}{' '}<small><i>({t('away')})</i></small>{/if}
                </span>
                {#if team}<small>{team.members.join(', ')}</small>{/if}
                <b class="number">{score}</b>
                <i>{rank}</i>
              </li>
            {/each}
          </ol>
          {#if view.recap?.curve}<Curve curve={view.recap.curve} />{/if}
        </div>
        {#if view.recap}
          <Recap recap={view.recap} />
        {:else}
          <div class="columns"><Standings list={view.standings.slice(3)} /></div>
        {/if}
      {/if}
    </main>

    <aside>
      <div class="qr">
        <Qr url={address} />
      </div>
      <p class="address">
        {#if phase === 'lobby'}<span class="soft">{t('scan')}, {t('orType')}</span>{/if}
        <b>{shortAddress}</b>
      </p>
      {#if playing && phase !== 'ranking' && phase !== 'plan'}
        <div class="top"><Standings list={view.standings.slice(0, 5)} /></div>
      {:else if view.recap && view.standings.length > 3}
        <!-- Scrolls, and so takes the focus of the keyboard. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="top columns rest" tabindex="0" role="region" aria-label={t('ranking')}>
          <Standings list={view.standings.slice(3)} />
        </div>
      {/if}
    </aside>

    <div class="timer">
      {#if countdown}<Lamps {...countdown} />{/if}
      {#if countdown && question && phase === 'question'}
        <span class="number soft">
          {t('answered', { n: view.answered, total: view.expected })}
          {#if view.ladder && question.limit > (publicInfo()?.rules.kinds.ladder.limit ?? Infinity)}
            · {t('extraTime')}
          {/if}
        </span>
      {:else if view.voting}
        <span class="soft">
          <span class="number">{t('voted', { n: view.answered, total: view.expected })}</span>
          {#if view.voting.length > 0}
            · {t('voteAwaited', { names: someOf(view.voting.map((name) => ({ name })), 6) })}
          {/if}
        </span>
      {/if}
      {#if view.ready && !view.paused}<Ready ready={view.ready} people={view.people} />{/if}
    </div>

    <nav>
      {#if phase === 'lobby'}
        <button class="main"
          disabled={view.players === 0 || !view.startable || (needsFolder && !music.chosen)}
          onclick={() => act({ do: 'start' })}
        >
          {t('start')}
        </button>
      {:else if playing}
        <button class="main" onclick={() => act({ do: held ? 'resume' : 'pause' })}>
          {held ? t('resume') : t('pause')}
        </button>
        <button onclick={() => act({ do: 'next' })}>{t('next')}</button>
        {#if phase !== 'intro' && phase !== 'ranking' && phase !== 'star' && phase !== 'plan'}
          <button onclick={() => act({ do: 'skip' })}>{t('skip')}</button>
        {/if}
      {/if}
      {#if view.flag}
        <Flag
          done={view.flag.done}
          title="{t('flagTitle')} : {view.flag.text}"
          onflag={() => act({ do: 'flag' })}
        />
      {/if}
      <button aria-pressed={sound.on} onclick={() => sound.toggle()}>
        {!sound.on ? t('soundOff') : sound.blocked ? t('soundBlocked') : t('soundOn')}
      </button>
      <input
        class="volume"
        type="range"
        min="0"
        max="1"
        step="0.05"
        aria-label={t('volume')}
        title={t('volume')}
        value={sound.volume}
        oninput={({ currentTarget }) => sound.setVolume(Number(currentTarget.value))}
      />
      {#if phase === 'lobby'}<button onclick={() => sound.test()}>♪ {t('soundTest')}</button>{/if}
      <button onclick={() => people?.showModal()}>
        {t('managePlayers')}
      </button>
      {#if playing}
        <button onclick={() => pace?.showModal()}>{t('pace')}</button>
        <button onclick={() => confirm(t('stopSure'), { do: 'stop' })}>{t('stop')}</button>
      {:else if phase !== 'closed'}
        <button onclick={() => confirm(t('closeSure'), { do: 'close' })}>{t('closeGame')}</button>
      {:else}
        <a class="button main" href="/new">{t('newGame')}</a>
      {/if}
      <LangSwitch />
    </nav>
  </div>

  {#snippet crowd(list: typeof view.people, short = false)}
    <ul class={['crowd', { short }]}>
      {#each list as { id, nick, team, here } (id)}
        {const badge = $derived(view.standings.find((side) => side.id === team)?.team?.badge)}
        <li class={['pop', { away: !here }]}>
          {#if badge !== undefined}<Badge {badge} />{/if}
          {nick}{#if !here}{' '}<small><i>({t('away')})</i></small>{/if}
        </li>
      {/each}
    </ul>
  {/snippet}
  {#snippet rename(id: string, name: string, label: string)}
    <input
      type="text"
      value={name}
      maxlength="16"
      aria-label={label}
      onchange={({ currentTarget }) => {
        act({ do: 'rename', id, name: currentTarget.value })
        // The new name comes back from the server, unless it is refused.
        currentTarget.value = name
      }}
    />
  {/snippet}
  {#snippet member(id: string)}
    {#if phase === 'lobby' && view.teams?.length}
      <select
        aria-label={t('team')}
        value={view.people.find((person) => person.id === id)?.team ?? ''}
        onchange={({ currentTarget }) => {
          act({ do: 'move', player: id, team: currentTarget.value || null })
          // As for a name: the move shows once accepted.
          currentTarget.value = view.people.find((person) => person.id === id)?.team ?? ''
        }}
      >
        <option value="">{t('alone')}</option>
        {#each view.teams as team (team.id)}<option value={team.id}>{team.name}</option>{/each}
      </select>
    {/if}
    <button class="quiet" onclick={() => act({ do: 'remove', player: id })}>{t('remove')}</button>
  {/snippet}

  <dialog bind:this={people} aria-label={t('managePlayers')}>
    <div class="stack">
      <h2>{t('managePlayers')}</h2>
      {#if session.error}<p class="problem">{i18n.names.errors[session.error]}</p>{/if}
      <ul class="people">
        {#each view.standings as { id, name, team, score } (id)}
          <li>
            {#if team}<Badge badge={team.badge} />{/if}
            {@render rename(id, name, team ? t('teamName') : t('rename'))}
            {#if playing || phase === 'podium'}
              <span class="score">
                <button aria-label="−25" onclick={() => act({ do: 'adjust', id, by: -25 })}
                  >−25</button
                >
                <b class="number">{score}</b>
                <button aria-label="+25" onclick={() => act({ do: 'adjust', id, by: 25 })}
                  >+25</button
                >
              </span>
            {/if}
            {#if !team}{@render member(id)}{/if}
          </li>
          {#each view.people.filter((person) => team && person.team === id) as person (person.id)}
            <li class="mate">
              {@render rename(person.id, person.nick, t('rename'))}
              {@render member(person.id)}
            </li>
          {/each}
        {/each}
      </ul>
      <button class="main" onclick={() => people?.close()}>{t('close')}</button>
    </div>
  </dialog>

  <dialog bind:this={pace} aria-label={t('pace')}>
    {const lasting = $derived(breaksOf(publicInfo()?.rules ?? defaultRules, view.settings))}
    <div class="stack">
      <h2>{t('pace')}</h2>
      <Break
        id="pace-reveal"
        label={t('breakQuestion')}
        value={lasting.reveal}
        onset={(reveal) => act({ do: 'breaks', ...lasting, reveal })}
      />
      <Break
        id="pace-ranking"
        label={t('breakRound')}
        value={lasting.ranking}
        onset={(ranking) => act({ do: 'breaks', ...lasting, ranking })}
      />
      <p class="soft">{t('paceHelp')}</p>
      <button class="main" onclick={() => pace?.close()}>{t('close')}</button>
    </div>
  </dialog>

  <dialog bind:this={sure} aria-label={asking?.text}>
    <div class="stack">
      <h2>{asking?.text}</h2>
      <button
        class="main"
        onclick={() => {
          if (asking) act(asking.then)
          sure?.close()
        }}>{t('confirm')}</button
      >
      <button onclick={() => sure?.close()}>{t('cancel')}</button>
    </div>
  </dialog>
{/if}

<style>
  .mini {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16em), 1fr));
    gap: 1em 2em;
    align-items: start;
    width: 100%;
  }
  .mini > div {
    display: grid;
    gap: 0.6em;
  }
  .answers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6em 1.2em;
  }
  /* Five grids and the ranking, without scrolling. */
  @media (min-width: 1100px) {
    .told {
      grid-template-columns: 3fr 2fr;
    }
    .answers {
      font-size: 0.8em;
    }
    .lines {
      font-size: 1.15em;
    }
    .running {
      font-size: 1.35em;
    }
  }
  .folder {
    display: grid;
    gap: 0.5em;
    justify-items: center;
    text-align: center;
  }
  .folder label {
    position: relative;
  }
  .folder input {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .folder label:focus-within {
    outline: 3px solid var(--lamp);
    outline-offset: 2px;
  }
  .listen {
    display: flex;
    justify-content: center;
    align-items: end;
    gap: 0.4em;
    height: 5em;
  }
  .listen span {
    width: 0.8em;
    height: 15%;
    border-radius: 99px;
    background: var(--lamp);
  }
  .playing span {
    height: 60%;
  }
  @media (prefers-reduced-motion: no-preference) {
    .playing span {
      height: 100%;
      transform-origin: bottom;
      animation: bars 0.7s calc(var(--i) * -0.23s) infinite alternate ease-in-out;
    }
  }
  @keyframes bars {
    from {
      transform: scaleY(0.2);
    }
  }
  .alone {
    display: grid;
    gap: 1.5rem;
    place-content: center;
    justify-items: center;
    text-align: center;
    padding: 1rem;
  }
  .stage {
    /* Grows with the screen, from a phone to a television. */
    font-size: clamp(1rem, min(0.6rem + 0.9vw, 2.5vh), 2.4rem);
    min-height: 100dvh;
    padding: 0.8em;
    display: grid;
    gap: 0.8em;
    grid-template:
      'head head' auto
      'main side' 1fr
      'time side' auto
      'nav nav' auto / minmax(0, 1fr) clamp(9rem, 20vw, 30rem);
    overflow-wrap: anywhere;
  }
  .lobby {
    grid-template-columns: minmax(0, 1fr) min(42vw, 60vh);
  }
  /* No timer any more: its place is for the summary. */
  .over {
    grid-template:
      'head head' auto
      'main side' 1fr
      'nav nav' auto / minmax(0, 1fr) clamp(9rem, 20vw, 30rem);
  }
  header {
    grid-area: head;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3em 1em;
  }
  .plan-title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 1em;
  }
  .where-at {
    padding: 0.1em 0.7em;
    border: 2px solid var(--lamp);
    border-radius: 99px;
  }
  .right {
    margin-left: auto;
    font-weight: 700;
  }
  .theme {
    background: var(--ink);
    color: var(--bg);
    padding: 0.15em 0.8em;
    border-radius: 99px;
    font-weight: 700;
  }
  .double {
    background: var(--lamp);
    color: var(--on-lamp);
    border-radius: 99px;
    padding: 0.1em 0.6em;
  }
  main {
    grid-area: main;
    background: var(--surface);
    border-radius: var(--radius);
    padding: clamp(1rem, 3vmin, 4rem);
    display: flex;
    flex-direction: column;
    gap: 0.7em;
    justify-content: center;
    min-width: 0;
  }
  aside {
    grid-area: side;
    display: flex;
    flex-direction: column;
    gap: 0.6em;
    min-width: 0;
  }
  .address {
    display: grid;
    text-align: center;
    line-height: 1.2;
  }
  .lobby .address b {
    font-size: 1.4em;
  }
  .timer {
    grid-area: time;
    display: grid;
    gap: 0.2em;
    min-height: 2.6em;
    align-content: center;
  }
  nav {
    grid-area: nav;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    font-size: clamp(0.95rem, 0.45em + 0.4rem, 1.4rem);
  }
  .volume {
    width: 7rem;
    min-height: 48px;
    margin: 0;
    accent-color: var(--lamp);
    cursor: pointer;
  }
  nav > :global(:last-child) {
    margin-left: auto;
  }
  .big {
    text-align: center;
    display: grid;
    gap: 0.8em;
    justify-items: center;
  }
  .big h1 {
    font-size: 2.6em;
  }
  .huge {
    font-size: 4em;
    font-weight: 800;
    line-height: 1;
  }
  /* The player comes first in the page, which never moves it, but under the question on the screen. */
  .filmed > .big,
  .filmed > h1 {
    order: -1;
  }
  .filmed {
    --around: calc(13em + 5.5rem + var(--above));
  }
  /* The players are listed under it. */
  .halted {
    --around: calc(21em + var(--above));
  }
  .question,
  .ready {
    font-size: clamp(1.4rem, 1.9em, 5rem);
    font-weight: 750;
  }
  .question.small {
    font-size: 1.35em;
  }
  .where {
    color: var(--soft);
  }
  .wait {
    text-align: center;
  }
  .outcome {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    gap: 0.2em 1.5em;
  }
  .crowd {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5em;
    font-size: 1.15em;
    font-weight: 700;
  }
  /* Two lines, then it scrolls: the reveal stays on screen. */
  .short {
    flex: none;
    max-height: 5em;
    overflow-y: auto;
  }
  .crowd li {
    align-content: center;
    background: var(--sunken);
    border-radius: 99px;
    padding: 0.3em 0.9em;
  }
  .teams {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12em), 1fr));
    gap: 0.5em;
  }
  .teams li {
    display: grid;
    gap: 0.2em;
    align-content: start;
    background: var(--sunken);
    border-radius: var(--radius);
    padding: 0.5em 0.8em;
  }
  .teams b {
    font-size: 1.15em;
  }
  .podium small {
    color: var(--soft);
    font-size: 0.65em;
  }
  .away,
  .podium .away small {
    color: var(--absent);
  }
  .hints {
    display: grid;
    gap: 0.4em;
  }
  .hints li {
    display: flex;
    gap: 0.6em;
    align-items: baseline;
  }
  .hints b {
    flex: none;
    width: 1.6em;
    height: 1.6em;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--lamp);
    color: var(--on-lamp);
  }
  .solution {
    background: var(--c);
    color: #fff;
    border-radius: var(--radius);
    padding: 0.6em 0.9em;
    display: grid;
  }
  .solution strong {
    font-size: 1.6em;
    line-height: 1.15;
  }
  .ordered {
    display: grid;
    gap: 0.2em;
    font-size: 1.1em;
  }
  .ordered li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.7em;
  }
  .ordered b {
    min-width: 4ch;
  }
  .ordered small {
    margin-left: auto;
    font-size: 0.75em;
  }
  .items,
  .closest {
    display: grid;
    gap: 0.35em;
  }
  .items li,
  .closest li {
    background: var(--sunken);
    border-radius: var(--radius);
    padding: 0.3em 0.8em;
  }
  .loose {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
    padding-block: 0.5em;
  }
  .closest {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14em), 1fr));
  }
  .closest li {
    display: flex;
    justify-content: space-between;
    gap: 0.8em;
  }
  .four {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, max(14em, 40%)), 1fr));
    font-size: 1.15em;
  }
  .six {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, max(12em, 30%)), 1fr));
  }
  .items.six,
  .three {
    font-size: 1.15em;
  }
  .spread.six {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, max(18em, 40%)), 1fr));
    gap: 0.35em 1.5em;
  }
  .three {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12em), 1fr));
  }
  .versus {
    font-size: 1.9em;
    font-weight: 800;
    line-height: 1.15;
  }
  .flag {
    --flag: 30vh;
    display: grid;
    justify-items: center;
  }
  .flag.small {
    --flag: 16vh;
  }
  .flags {
    --flag: 19vh;
  }
  .flags li {
    justify-content: center;
    padding-block: 0.6em;
  }
  .solved {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.5em 2em;
  }
  main :global(.grid) {
    --cell: clamp(34px, min(3.4em, 8.5vh, 11vw), 180px);
  }
  .spread {
    display: grid;
    gap: 0.35em;
  }
  .spread li {
    display: grid;
    grid-template-columns: minmax(6em, 40%) 1fr 2ch;
    align-items: center;
    gap: 0.6em;
    opacity: 0.75;
  }
  .label {
    display: flex;
    align-items: center;
    gap: 0.4em;
    line-height: 1.1;
  }
  .label :global(svg) {
    fill: var(--sunken);
  }
  .three .label :global(svg) {
    fill: var(--surface);
  }
  .label :global(.mark b) {
    color: var(--ink);
  }
  .bar {
    height: 1.1em;
    border-radius: 6px;
    width: max(4px, calc(var(--share) * 100%));
  }
  .a {
    background: var(--a);
  }
  .b {
    background: var(--b);
  }
  .c {
    background: var(--c);
  }
  .d {
    background: var(--d);
  }
  .spread li.good {
    opacity: 1;
    font-weight: 800;
  }
  .typed {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4em;
  }
  .typed li {
    background: var(--sunken);
    border-radius: 99px;
    padding: 0.15em 0.8em;
  }
  .typed .good {
    color: var(--right);
    font-weight: 700;
  }
  /* The star on the left, the ranking on the right; one above the other on a narrow screen. */
  @media (min-width: 1000px) {
    main:has(> .starred) {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
      grid-template-rows: auto 1fr;
      column-gap: 1.5em;
    }
    .starred {
      grid-row: 1 / span 2;
      align-self: center;
    }
  }
  .starred {
    gap: 0.5em;
  }
  /* Three columns there, for thirty players. */
  .starred ~ .columns {
    font-size: 0.8em;
  }
  .starred ~ .columns :global(ol) {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 11em), 1fr));
  }
  .starred ~ .columns :global(li) {
    padding-block: 0.15em;
  }
  .choice {
    display: grid;
    gap: 0.5em;
    text-align: center;
    justify-items: center;
  }
  .starred ~ .choice {
    gap: 0.3em;
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5em;
  }
  .columns :global(ol) {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 14em), 1fr));
  }
  .ends {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-end;
    gap: 0.7em 1.5em;
  }
  .ends > .podium {
    flex: 1 1 20em;
  }
  .over .timer {
    display: none;
  }
  .over main {
    padding: 0.7em 1em;
    gap: 0.55em;
  }
  .over .podium li {
    font-size: 1.05em;
  }
  .rest {
    flex: 1 1 0;
    min-height: 6em;
    overflow-y: auto;
    /* Room for the outline of the focus. */
    padding: 3px;
  }
  .podium {
    display: flex;
    justify-content: center;
    align-items: flex-end;
    gap: 0.5em;
  }
  .podium li {
    flex: 1 1 0;
    max-width: 10em;
    min-width: 0;
    display: grid;
    justify-items: center;
    text-align: center;
    font-size: 1.2em;
  }
  .podium span {
    font-weight: 800;
    line-height: 1.1;
  }
  .podium li > i {
    width: 100%;
    margin-top: 0.3em;
    display: grid;
    place-items: center;
    background: var(--lamp);
    color: var(--on-lamp);
    border-radius: 10px 10px 0 0;
    font-style: normal;
    font-weight: 800;
    font-size: 1.8em;
    height: 1.6em;
  }
  .place1 {
    order: 2;
  }
  .place2 {
    order: 1;
  }
  .place3 {
    order: 3;
  }
  .podium .place1 > i {
    height: 3.4em;
  }
  .podium .place2 > i {
    height: 2.4em;
  }
  /* Lower steps leave room for the summary. */
  .over .podium li > i {
    height: 1.2em;
  }
  .over .podium .place1 > i {
    height: 2.2em;
  }
  .over .podium .place2 > i {
    height: 1.7em;
  }
  button[aria-pressed='true'] {
    border-color: var(--lamp);
  }
  dialog {
    border: 0;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    padding: 1.5rem;
    width: min(100% - 1rem, 40rem);
    max-height: 90dvh;
  }
  dialog::backdrop {
    background: rgb(8 14 32 / 0.6);
  }
  .people {
    display: grid;
    gap: 0.5rem;
  }
  .people li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .mate {
    padding-left: 2.2rem;
  }
  .people select {
    min-height: 48px;
    max-width: 10rem;
    padding: 0 0.5rem;
    border: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
  }
  .people input {
    flex: 1 1 9rem;
    width: auto;
    min-width: 0;
    min-height: 48px;
    font-size: 1rem;
  }
  .score {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .score button {
    padding: 0 0.6rem;
  }
  .score b {
    min-width: 5ch;
    text-align: center;
  }
  /* The buttons stay in reach when a long reveal is taller than the screen. */
  @media (min-width: 641px) {
    nav {
      position: sticky;
      bottom: 0;
      padding: 0.4rem 0;
      background: var(--bg);
      z-index: 2;
    }
  }
  /* Next to the answer: the reveal has much to say. */
  @media (min-width: 1000px) {
    .beside {
      --pad: clamp(1rem, 3vmin, 4rem);
      --wide: max(356px, calc(45% - var(--pad)));
      position: relative;
      justify-content: flex-start;
      padding-right: calc(var(--wide) + 2.5 * var(--pad));
    }
    .beside > :global(.clip) {
      position: absolute;
      top: var(--pad);
      right: var(--pad);
      width: var(--wide);
    }
    .beside > :global(.frame) {
      position: absolute;
      top: var(--pad);
      right: var(--pad);
      width: min(var(--wide), 45vh * var(--ratio));
    }
  }
  @media (max-width: 640px) {
    .stage,
    .lobby {
      grid-template:
        'head' auto
        'main' 1fr
        'time' auto
        'side' auto
        'nav' auto / minmax(0, 1fr);
    }
    .over {
      grid-template:
        'head' auto
        'main' 1fr
        'side' auto
        'nav' auto / minmax(0, 1fr);
    }
    aside {
      flex-flow: row wrap;
      align-items: center;
    }
    .qr {
      width: 6.5rem;
    }
    .lobby aside {
      flex-direction: column;
    }
    .lobby .qr {
      width: min(100%, 16rem);
    }
    .address {
      flex: 1;
    }
    .top {
      flex-basis: 100%;
    }
    .rest {
      flex-grow: 0;
      overflow: visible;
    }
  }
</style>
