<script lang="ts">
  import type { Offer } from '../../../shared/messages.ts'
  import type { Action, Answer } from '../../../shared/types.ts'
  import { hintValue } from '../../../shared/scoring.ts'
  import { defaultRules } from '../../../shared/rules.ts'
  import Actions from '../lib/Actions.svelte'
  import Badge from '../lib/Badge.svelte'
  import Lamps from '../lib/Lamps.svelte'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Mark from '../lib/Mark.svelte'
  import Standings from '../lib/Standings.svelte'
  import { i18n, ordinal, recall, remember, t } from '../lib/i18n.svelte.ts'
  import { publicInfo, Session, themeName } from '../lib/session.svelte.ts'

  // The address never changes without a new page.
  // svelte-ignore state_referenced_locally
  let { code }: { code: string } = $props()
  // svelte-ignore state_referenced_locally
  const session = new Session(code)

  let nick = $state('')
  let teamName = $state('')
  let recovery = $state('')
  let recovering = $state(false)
  let menu = $state<HTMLDialogElement>()
  let text = $state('')
  let mode = $state<'two' | 'four' | 'typed' | null>(null)
  /** The attack whose target is being chosen. */
  let attack = $state<'steal' | 'block' | null>(null)

  const view = $derived(session.player)
  const rules = $derived(publicInfo()?.rules ?? defaultRules)
  const question = $derived(view?.question ?? null)
  const asking = $derived(
    view !== null && ['loading', 'reading', 'question', 'holding'].includes(view.phase),
  )
  const seconds = $derived(
    view?.openAt ? Math.max(0, (session.now - view.openAt) / 1000) : 0,
  )
  /** By this phone's clock: the server's word may be late. */
  const started = $derived(session.open || view?.phase === 'question' || view?.phase === 'holding')
  const left = $derived(Math.max(0, (question?.limit ?? 0) - seconds))
  const hintsShown = $derived(
    question?.hints
      ? Math.min(question.hints.length, 1 + Math.floor(seconds / (question.limit / 4)))
      : 0,
  )

  // Each question starts from a blank screen.
  let shown = 0
  $effect(() => {
    if (question && question.id !== shown && view?.phase !== 'reveal') {
      shown = question.id
      // The choice of risk is final, even after reloading the page.
      const [id, chosen] = (recall(`quiz.risk.${code}`) ?? '').split(' ')
      mode = Number(id) === question.id ? (chosen as typeof mode) : null
      text = ''
    }
  })

  /** What has just appeared under the finger cannot be tapped yet: an action is final. */
  let settled = $state(false)
  function settle() {
    settled = false
    const timer = setTimeout(() => (settled = true), 500)
    return () => clearTimeout(timer)
  }
  $effect(() => {
    void attack
    if (phase === 'reveal') return settle()
  })

  const phase = $derived(view?.phase)
  $effect(() => {
    if (phase !== 'reveal') return
    attack = null
    // What was refused at the last reveal does not matter any more.
    session.error = null
  })
  const names = { double: 'double_', steal: 'steal', block: 'block' } as const
  const mine = $derived(
    (view?.actions ?? []).filter(({ team, target }) =>
      [team.id, target?.id].includes(view?.me.side),
    ),
  )

  function buy(kind: Action, target = '') {
    const price = view?.offer?.price ?? 0
    session.buy(kind === 'double' ? { do: kind, price } : { do: kind, target, price })
    attack = null
  }

  function risk(chosen: 'two' | 'four' | 'typed') {
    mode = chosen
    remember(`quiz.risk.${code}`, `${shown} ${chosen}`)
  }

  function send(event: SubmitEvent) {
    event.preventDefault()
    if (text.trim()) session.answer({ mode: 'typed', text: text.trim() })
  }
  function join(event: SubmitEvent) {
    event.preventDefault()
    if (recovering) session.recover(recovery)
    else session.join(nick)
  }
  function createTeam(event: SubmitEvent) {
    event.preventDefault()
    session.createTeam(teamName)
    teamName = ''
  }
  const given = (answer: Answer): string => {
    if (answer.mode === 'pass') return ''
    if (answer.mode === 'typed') return answer.text
    if (answer.mode === 'bool') return t(answer.value ? 'true' : 'false')
    return question?.choices?.[answer.choice] ?? ''
  }
</script>

{#snippet field(value: number)}
  <form class="typed" onsubmit={send}>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="text"
      aria-label={t('yourAnswer')}
      placeholder={t('yourAnswer')}
      bind:value={text}
      maxlength="80"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="send"
      autofocus={session.open}
      readonly={!session.open}
    />
    <button class="main" disabled={!session.open || !text.trim()}>
      {t('send')} <small class="number">{t('pointsShort', { n: value })}</small>
    </button>
  </form>
{/snippet}

{#snippet price(points: number, free: boolean)}
  <b class="number">{free ? t('free') : t('stake', { n: points })}</b>
{/snippet}

<!-- What the team has bought: on its own phones only. -->
{#snippet bought()}
  {#if view?.bought}
    {const { do: kind, target, price: paid, free, by } = $derived(view.bought)}
    <div class="card action" role="status">
      <p class="soft">{t('forNext')}</p>
      <p>
        <b>{t(names[kind])}</b>
        {#if target}<Badge badge={target.badge} /> {target.name}{/if}
      </p>
      <p>{@render price(paid, free)} <span class="soft">{t('boughtBy', { nick: by })}</span></p>
    </div>
  {/if}
{/snippet}

{#snippet offer(it: Offer)}
  {const ready = $derived(settled && it.possible)}
  <div class="card action">
    <p class="soft">{t('forNext')}</p>
    {#if attack}
      <p><b>{t(names[attack])}</b> : {t('whom')}</p>
      <p>{@render price(it.price, it.free)}</p>
      {#each it.targets as target (target.id)}
        <button disabled={!settled} onclick={() => attack && buy(attack, target.id)}>
          <Badge badge={target.badge} />
          {target.name}
        </button>
      {/each}
      <button class="quiet" onclick={() => (attack = null)}>{t('back')}</button>
    {:else}
      <p>{@render price(it.price, it.free)}</p>
      <button disabled={!ready} onclick={() => buy('double')}>
        <b>{t('double_')}</b> <small>{t('doubleHelp')}</small>
      </button>
      {#if it.targets.length > 0}
        <button disabled={!ready} onclick={() => (attack = 'steal')}>
          <b>{t('steal')}</b> <small>{t('stealHelp')}</small>
        </button>
        <button disabled={!ready} onclick={() => (attack = 'block')}>
          <b>{t('block')}</b> <small>{t('blockHelp')}</small>
        </button>
      {/if}
      {#if !it.possible}<p class="soft">{t('tooDear')}</p>{/if}
    {/if}
    {#if session.error}
      <p class="problem" role="alert">{i18n.names.errors[session.error]}</p>
    {/if}
  </div>
{/snippet}

<main>
  {#if view}
    <header>
      <button class="quiet who" onclick={() => menu?.showModal()} aria-label={t('menu')}>
        {#if view.me.team}<Badge badge={view.me.team.badge} />{/if}
        <b>{view.me.team?.name ?? view.me.nick}</b>
        <span class="number">{t('pointsShort', { n: view.me.score })}</span>
        <span class="number soft">{ordinal(view.me.rank)}</span>
      </button>
      {#if view.progress && view.phase !== 'podium'}
        <span class="soft number">
          {#if view.round?.double}<b class="double">×2</b>{/if}
          {t('questionShort', { n: view.progress.index + 1, total: view.progress.total })}
        </span>
      {/if}
    </header>
  {/if}

  {#if session.everOnline && !session.online && view?.phase !== 'closed'}
    <p class="banner" role="status">{t('reconnecting')}</p>
  {/if}

  {#if session.error === 'no-game'}
    <section class="center">
      <h1>{i18n.names.errors['no-game']}</h1>
      <a class="button main" href="/">{t('back')}</a>
    </section>
  {:else if session.welcome}
    <form class="center join" onsubmit={join}>
      <p class="code">{code}</p>
      {#if recovering}
        <input
          type="text"
          class="upper"
          aria-label={t('recoveryCode')}
          placeholder={t('recoveryCode')}
          bind:value={recovery}
          maxlength="8"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
        <button class="main" disabled={recovery.trim().length < 6}>{t('recover')}</button>
      {:else}
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          aria-label={t('nickname')}
          placeholder={t('nickname')}
          bind:value={nick}
          maxlength="16"
          autocomplete="off"
          spellcheck="false"
          autofocus
        />
        <button class="main" disabled={!nick.trim()}>{t('play')}</button>
        {#if session.welcome.started}<p class="soft">{t('joinLate')}</p>{/if}
      {/if}
      {#if session.error}
        <p class="problem" role="alert">{i18n.names.errors[session.error]}</p>
      {/if}
      <button type="button" class="quiet" onclick={() => (recovering = !recovering)}>
        {recovering ? t('back') : t('haveCode')}
      </button>
      <LangSwitch />
    </form>
  {:else if !view}
    <section class="center"><p class="soft">{t('connecting')}</p></section>
  {:else if view.phase === 'closed' || view.phase === 'podium'}
    <section class="center">
      <p class="huge pop">{ordinal(view.me.rank)}</p>
      <h1>{t('finalRank', { rank: ordinal(view.me.rank) })}</h1>
      <p class="number">{t('points', { n: view.me.score })}</p>
      {#if view.podium}<Standings list={view.podium} me={view.me.side} />{/if}
      <p class="soft">{view.phase === 'closed' ? t('gameClosed') : t('thanks')}</p>
    </section>
  {:else if view.paused && !view.paused.resumeAt && view.phase !== 'reveal' && view.phase !== 'ranking'}
    <section class="center">
      <h1>{t('paused')}</h1>
      {#if view.paused.auto}<p class="soft">{t('pausedAuto')}</p>{/if}
    </section>
  {:else if view.paused?.resumeAt}
    <section class="center">
      <h1 class="number">{t('resumeIn', { n: Math.ceil(session.until(view.paused.resumeAt, 'resume')) })}</h1>
    </section>
  {:else if view.phase === 'lobby'}
    <section class="center">
      <h1>{t('youAreIn', { nick: view.me.nick })}</h1>
      <p>{t('waitStart')}</p>
      {#if view.teams}
        <div class="card teams">
          {#if view.me.team}
            <h2><Badge badge={view.me.team.badge} /> {view.me.team.name}</h2>
            <p>{view.me.team.members.join(', ')}</p>
            <button onclick={() => session.leaveTeam()}>{t('leaveTeam')}</button>
          {:else}
            <p class="soft">{t('teamHelp', { n: rules.teams.size })}</p>
            {#if view.teams.length > 0}
              <ul>
                {#each view.teams as team (team.id)}
                  {const full = $derived(team.members.length >= rules.teams.size)}
                  <li>
                    <button
                      disabled={full}
                      aria-label="{t('joinTeam')} {team.name}"
                      onclick={() => session.joinTeam(team.id)}
                    >
                      <Badge badge={team.badge} />
                      <span><b>{team.name}</b><small>{team.members.join(', ')}</small></span>
                      <small>{full ? t('teamFull') : t('joinTeam')}</small>
                    </button>
                  </li>
                {/each}
              </ul>
            {:else}
              <p>{t('noTeam')}</p>
            {/if}
            <form onsubmit={createTeam}>
              <input
                type="text"
                aria-label={t('teamName')}
                placeholder={t('teamName')}
                bind:value={teamName}
                maxlength="16"
                autocomplete="off"
                spellcheck="false"
              />
              <button class="main" disabled={!teamName.trim()}>{t('createTeam')}</button>
            </form>
          {/if}
          {#if session.error}
            <p class="problem" role="alert">{i18n.names.errors[session.error]}</p>
          {/if}
        </div>
      {/if}
      <p class="card recovery">
        <span class="soft">{t('recoveryHelp')}</span>
        <b>{view.me.recovery}</b>
      </p>
    </section>
  {:else if view.phase === 'intro' && view.round}
    <section class="center">
      <p class="soft number">
        {t('round', { n: view.round.index + 1, total: view.round.total })}
      </p>
      <h1>{i18n.names.kinds[view.round.kind].name}</h1>
      <p class="theme">{themeName(view.round.theme)}</p>
      <p>{i18n.names.kinds[view.round.kind].rule}</p>
      {#if view.round.double}<p><b class="double">{t('double')}</b></p>{/if}
      {@render bought()}
    </section>
  {:else if view.phase === 'loading'}
    <section class="center"><h1>{t('getReady')}</h1></section>
  {:else if question && asking}
    <section class="question">
      {#if !started}
        <p class="soft">{t('getReady')}</p>
      {:else}
        <Lamps {left} total={question.limit} />
      {/if}
      <h1>{question.text}</h1>

      {#if !view.playing}
        <p class="soft">{t('nextOne')}</p>
      {:else if session.answered}
        <div class="done pop" role="status">
          <h2>{session.answered.mode === 'pass' ? t('passed') : t('sent')}</h2>
          {#if given(session.answered)}
            <p>{t('yourAnswer')} : <b>{given(session.answered)}</b></p>
          {/if}
          <p class="soft">{t('waitOthers')}</p>
        </div>
      {:else if question.kind === 'truefalse'}
        <div class="choices two">
          <button
            class="choice a"
            disabled={!session.open}
            onclick={() => session.answer({ mode: 'bool', value: true })}
          >
            <span aria-hidden="true">✓</span>{t('true')}
          </button>
          <button
            class="choice b"
            disabled={!session.open}
            onclick={() => session.answer({ mode: 'bool', value: false })}
          >
            <span aria-hidden="true">✗</span>{t('false')}
          </button>
        </div>
      {:else if question.kind === 'hints'}
        {#if started}
          <ol class="hints">
            {#each question.hints!.slice(0, hintsShown) as hint, i (i)}
              <li class="pop"><b aria-label={t('hint', { n: i + 1 })}>{i + 1}</b>{hint}</li>
            {/each}
          </ol>
          {@render field(hintValue(rules, seconds))}
        {/if}
      {:else if mode === null}
        <div class="risks">
          <button disabled={!session.open} onclick={() => risk('two')}>
            {t('two')} <b class="number">{rules.kinds.risk.points.two}</b>
          </button>
          <button disabled={!session.open} onclick={() => risk('four')}>
            {t('four')} <b class="number">{rules.kinds.risk.points.four}</b>
          </button>
          {#if question.typed}
            <button disabled={!session.open} onclick={() => risk('typed')}>
              {t('typed')} <b class="number">{rules.kinds.risk.points.typed}</b>
            </button>
          {/if}
        </div>
      {:else if mode === 'typed'}
        {@render field(rules.kinds.risk.points.typed)}
      {:else}
        <div class="choices">
          {#each question.choices! as choice, i (i)}
            {#if mode === 'four' || question.two!.includes(i)}
              <button
                class="choice {'abcd'[i]}"
                disabled={!session.open}
                onclick={() => session.answer({ mode: mode as 'two' | 'four', choice: i })}
              >
                <Mark index={i} />{choice}
              </button>
            {/if}
          {/each}
        </div>
      {/if}

      {#if view.playing && !session.answered && started}
        <button
          class="quiet pass"
          disabled={!session.open}
          onclick={() => session.answer({ mode: 'pass' })}
        >
          {t('pass')}
        </button>
      {/if}
    </section>
  {:else if view.phase === 'reveal' && view.result && question && view.solution}
    {const { verdict, points, claim, mates } = $derived(view.result)}
    <section class="question reveal">
      {#if view.playing}
        <div class="verdict pop {verdict}" role="status">
          <h1>{claim === 'accepted' ? t('claimAccepted') : t(verdict === 'close' ? 'close_' : verdict)}</h1>
          {#if !view.me.team}<p class="number">{points > 0 ? `+${points}` : points}</p>{/if}
        </div>
        {#if view.me.team}
          <div class="card mates">
            <b class="number">
              <Badge badge={view.me.team.badge} />
              {t('yourTeamScore', { points: points > 0 ? `+${points}` : points })}
            </b>
            <ul>
              {#each mates as mate (mate.nick)}
                <li>
                  {mate.nick} : {t(mate.verdict === 'close' ? 'close_' : mate.verdict)}
                </li>
              {/each}
            </ul>
            <Actions list={mine} />
          </div>
        {/if}
      {/if}
      {@render bought()}
      {#if view.offer}{@render offer(view.offer)}{/if}
      <p class="soft">{question.text}</p>
      <div class="card stack solution">
        <p class="soft">{t('goodAnswer')}</p>
        <h2>
          {typeof view.solution.answer === 'boolean'
            ? t(view.solution.answer ? 'true' : 'false')
            : view.solution.answer}
        </h2>
        {#if view.solution.explanation}<p>{view.solution.explanation}</p>{/if}
      </div>
      {#if view.answer && given(view.answer)}
        <p class="soft">{t('yourAnswer')} : {given(view.answer)}</p>
      {/if}
      {#if claim === 'possible'}
        <button onclick={() => session.claim()}>{t('iWasRight')}</button>
      {:else if claim === 'sent'}
        <p class="soft" role="status">{t('claimSent')}</p>
      {:else if claim === 'refused'}
        <p class="soft" role="status">{t('claimRefused')}</p>
      {/if}
    </section>
  {:else if view.phase === 'ranking'}
    <section class="center">
      <p class="huge pop">{ordinal(view.me.rank)}</p>
      <p class="number">{t('points', { n: view.me.score })}</p>
      {#if view.freeAction}<p><b>{t('freeAction')}</b></p>{/if}
      {@render bought()}
      {#if view.themeChoice?.chosen}
        <p class="soft">{t('nextTheme')}</p>
        <h1>{themeName(view.themeChoice.chosen)}</h1>
      {:else if view.themeChoice?.chooser === view.me.side}
        <h1>{t(view.me.team ? 'chooseThemeTeam' : 'chooseTheme')}</h1>
        <div class="risks">
          {#each view.themeChoice.options as theme (theme)}
            <button class="main" onclick={() => session.chooseTheme(theme)}>
              {themeName(theme)}
            </button>
          {/each}
        </div>
      {/if}
    </section>
  {/if}
</main>

{#if view}
  <dialog bind:this={menu} aria-label={t('menu')}>
    <div class="stack">
      <h2>{view.me.nick}</h2>
      <p class="recovery">
        <span class="soft">{t('recoveryHelp')}</span>
        <b>{view.me.recovery}</b>
      </p>
      <LangSwitch />
      <button onclick={() => menu?.close()}>{t('close')}</button>
    </div>
  </dialog>
{/if}

<style>
  main {
    width: min(100%, 40rem);
    margin: 0 auto;
    padding: max(0.5rem, env(safe-area-inset-top)) 1rem max(0.75rem, env(safe-area-inset-bottom));
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
    align-content: start;
    gap: 0.5rem;
    overflow-wrap: anywhere;
  }
  main > :global(:only-child) {
    grid-row: 1 / -1;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
  }
  .who {
    padding: 0;
    min-width: 0;
    color: var(--ink);
    justify-content: flex-start;
  }
  .who b {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: left;
    line-height: 1.15;
  }
  .banner {
    grid-row: 1;
    grid-column: 1;
    z-index: 2;
    align-self: start;
    background: var(--wrong);
    color: light-dark(#fff, #14224a);
    padding: 0.6rem 1rem;
    border-radius: var(--radius);
    font-weight: 650;
  }
  .center {
    display: grid;
    gap: 1rem;
    align-content: center;
    justify-items: center;
    text-align: center;
  }
  .center h1 {
    font-size: clamp(1.75rem, 8vw, 2.5rem);
  }
  .join {
    justify-items: stretch;
  }
  .join input {
    text-align: center;
  }
  .join :global([role='group']) {
    justify-self: center;
  }
  .upper {
    text-transform: uppercase;
    letter-spacing: 0.2em;
  }
  .upper::placeholder {
    text-transform: none;
    letter-spacing: normal;
  }
  .code {
    font-size: 3rem;
    font-weight: 800;
    letter-spacing: 0.2em;
    text-indent: 0.2em;
    text-align: center;
  }
  .theme {
    background: var(--ink);
    color: var(--bg);
    padding: 0.3rem 1rem;
    border-radius: 99px;
    font-weight: 700;
  }
  .double {
    background: var(--lamp);
    color: var(--on-lamp);
    border-radius: 99px;
    padding: 0.15rem 0.6rem;
  }
  .huge {
    font-size: 5rem;
    font-weight: 800;
    line-height: 1;
  }
  .recovery {
    display: grid;
    gap: 0.5rem;
    font-size: 0.95rem;
  }
  .recovery b {
    font-size: 1.6rem;
    letter-spacing: 0.2em;
  }
  .teams,
  .teams ul,
  .teams form,
  .mates {
    display: grid;
    gap: 0.6rem;
    width: 100%;
  }
  .teams li button {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }
  .teams li span {
    flex: 1;
    display: grid;
    line-height: 1.2;
  }
  .teams small {
    color: var(--soft);
    font-weight: 500;
  }
  .mates b {
    font-size: 1.3rem;
  }
  .action {
    display: grid;
    gap: 0.5rem;
    width: 100%;
    text-align: left;
  }
  .action button {
    justify-content: flex-start;
    text-align: left;
    line-height: 1.2;
  }
  .action small {
    font-weight: 500;
    min-width: 0;
  }
  .action button b {
    flex: none;
  }
  .question {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    min-height: 0;
  }
  .question > h1 {
    font-size: clamp(1.25rem, 5.6vw, 1.75rem);
    font-weight: 700;
    line-height: 1.2;
  }
  .choices,
  .risks {
    display: grid;
    gap: 0.6rem;
    width: 100%;
    margin-top: auto;
  }
  .choice {
    min-height: 60px;
    justify-content: flex-start;
    text-align: left;
    border: 0;
    color: #fff;
    font-size: 1.1rem;
    font-weight: 700;
    line-height: 1.15;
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
  .two {
    grid-template-columns: 1fr 1fr;
  }
  .two .choice {
    min-height: 7rem;
    justify-content: center;
    font-size: 1.4rem;
  }
  .risks button {
    justify-content: space-between;
    min-height: 60px;
    font-size: 1.15rem;
  }
  .risks button.main {
    justify-content: center;
  }
  .risks b {
    font-size: 1.4rem;
    font-weight: 800;
  }
  .pass {
    align-self: center;
  }
  .typed {
    display: grid;
    gap: 0.6rem;
    margin-top: auto;
  }
  .typed small {
    font-weight: 650;
  }
  .hints {
    display: grid;
    gap: 0.4rem;
  }
  .hints li {
    display: flex;
    gap: 0.6rem;
    line-height: 1.25;
  }
  .hints b {
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--lamp);
    color: var(--on-lamp);
    font-size: 0.9rem;
  }
  .done {
    margin: auto;
    text-align: center;
  }
  .verdict {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem;
    border-radius: var(--radius);
    background: var(--sunken);
  }
  .verdict h1 {
    font-size: 1.6rem;
  }
  .verdict p {
    font-size: 2rem;
    font-weight: 800;
  }
  .verdict.right,
  .verdict.close {
    background: var(--c);
    color: #fff;
  }
  .verdict.wrong {
    background: var(--b);
    color: #fff;
  }
  .solution {
    gap: 0.4rem;
  }
  dialog {
    border: 0;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    padding: 1.5rem;
    width: min(100% - 2rem, 24rem);
  }
  dialog::backdrop {
    background: rgb(8 14 32 / 0.6);
  }
  @media (orientation: landscape) and (max-height: 500px) {
    main {
      width: 100%;
      padding-block: 0.25rem;
      gap: 0.25rem;
    }
    .choices,
    .risks {
      grid-template-columns: 1fr 1fr;
    }
    .choice,
    .risks button {
      min-height: 52px;
    }
    .two .choice {
      min-height: 5rem;
    }
    .typed {
      grid-template-columns: 1fr auto;
    }
    .hints {
      grid-template-columns: 1fr 1fr;
      column-gap: 1rem;
      font-size: 0.95rem;
    }
    .question {
      gap: 0.5rem;
    }
    .question > h1 {
      font-size: 1.2rem;
    }
  }
</style>
