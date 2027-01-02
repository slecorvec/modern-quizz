<script lang="ts">
  import type { ClimbView, MateView, Offer, SideView } from '../../../shared/messages.ts'
  import { isClip, type Action, type Answer, type Lifeline } from '../../../shared/types.ts'
  import { fitsLetter } from '../../../shared/letters.ts'
  import { readNumber } from '../../../shared/number.ts'
  import { countRight, cut, totalOf } from '../../../shared/minigames.ts'
  import { hintsAt, hintValue, pictureValue } from '../../../shared/scoring.ts'
  import { defaultRules } from '../../../shared/rules.ts'
  import { repeated } from '../../../shared/sudoku.ts'
  import Actions from '../lib/Actions.svelte'
  import Advantages from '../lib/Advantages.svelte'
  import Axis from '../lib/Axis.svelte'
  import Badge from '../lib/Badge.svelte'
  import Banner from '../lib/Banner.svelte'
  import Compared from '../lib/Compared.svelte'
  import Duel from '../lib/Duel.svelte'
  import Flag from '../lib/Flag.svelte'
  import Found from '../lib/Found.svelte'
  import Grid from '../lib/Grid.svelte'
  import Lamps from '../lib/Lamps.svelte'
  import Ladder from '../lib/Ladder.svelte'
  import { keyboard } from '../lib/keyboard.ts'
  import LangSwitch from '../lib/LangSwitch.svelte'
  import Last from '../lib/Last.svelte'
  import LettersForm from '../lib/LettersForm.svelte'
  import LettersResult from '../lib/LettersResult.svelte'
  import LettersVote from '../lib/LettersVote.svelte'
  import Mark from '../lib/Mark.svelte'
  import Next from '../lib/Next.svelte'
  import Item from '../lib/mini/Item.svelte'
  import Play from '../lib/mini/Play.svelte'
  import MyRecap from '../lib/MyRecap.svelte'
  import { setMood } from '../lib/mood.ts'
  import Order from '../lib/Order.svelte'
  import { choiceName } from '../lib/pair.ts'
  import Picks from '../lib/Picks.svelte'
  import Recall from '../lib/Recall.svelte'
  import Programme from '../lib/Programme.svelte'
  import ReadyButton from '../lib/ReadyButton.svelte'
  import Rules from '../lib/Rules.svelte'
  import Standings from '../lib/Standings.svelte'
  import Steps from '../lib/Steps.svelte'
  import StarName from '../lib/StarName.svelte'
  import Source from '../lib/Source.svelte'
  import Token from '../lib/Token.svelte'
  import { vibration } from '../lib/vibration.svelte.ts'
  import Vibrations from '../lib/Vibrations.svelte'
  import { i18n, number, ordinal, recall, remember, share, sharedOut, someOf, t } from '../lib/i18n.svelte.ts'
  import { guestName, publicInfo, Session, themeName } from '../lib/session.svelte.ts'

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
  let book = $state<HTMLDialogElement>()
  /** Whether the rules are open. */
  let reading = $state(false)
  let text = $state('')
  /** Blind test: the other field of a song. */
  let artist = $state('')
  let mode = $state<'two' | 'four' | 'typed' | null>(null)
  /** Timeline: positions of the items as dealt, in the player's order; empty until one moves. */
  let order = $state.raw<number[]>([])
  /** Sudoku: the whole grid; empty until a cell is filled. */
  let cells = $state.raw<number[]>([])
  /** "Categories": one per category; empty until something is written. */
  let written = $state.raw<string[]>([])
  let picked = $state<number | null>(null)
  /** Avoid the intruder: positions of the propositions tapped. */
  let picks = $state.raw<number[]>([])
  /** Chain of memory: what is typed for each of its questions. */
  let texts = $state.raw<string[]>([])
  /** The other mini-games: the answers so far, one after the other. */
  let play = $state.raw<number[]>([])
  /** The attack whose target is being chosen. */
  let attack = $state<'steal' | 'block' | null>(null)

  /** Rising ladder: stopping is final, so it takes two taps. */
  let stopping = $state(false)
  let peeking = $state<HTMLDialogElement>()
  let challenging = $state<HTMLDialogElement>()

  /** In Firefox on Android: the phone would vibrate in Chrome. */
  let better = $state<HTMLDialogElement>()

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
  /** Of the choice of risk. */
  const risky = $derived(
    question?.kind === 'music' || question?.kind === 'film' || question?.kind === 'videogame' ? question.kind : 'risk',
  )
  const worth = $derived(rules.kinds[risky].points)
  /** Before the answers: a chain of memory shows its questions. */
  const toOpen = $derived(view?.openAt ? Math.max(0, (view.openAt - session.now) / 1000) : 0)
  const left = $derived(Math.max(0, (question?.limit ?? 0) - seconds))
  const hintsShown = $derived(question?.hints ? hintsAt(rules, seconds) : 0)
  /** "Categories": words of the others are still to judge. */
  const voting = $derived(!!view?.vote && !view.vote.done)

  /** During a duel; at the ranking, it is only asked for. */
  const duel = $derived(view?.phase === 'ranking' ? null : (view?.duel ?? null))
  /** Is this phone one of the two sides? */
  const dueling = $derived(
    !!duel && [duel.challenger.id, duel.opponent.id].includes(view?.me.side ?? ''),
  )
  /** The side that asked for the duel: it chooses the theme, and it alone can win points. */
  const asker = $derived(!!duel && duel.challenger.id === view?.me.side)
  const choosing = $derived(asker && !duel!.theme)
  const duelStake = $derived.by(() => {
    if (!dueling) return t(duel?.doubles ? 'duelNotYours' : 'duelForNothing')
    const key = asker ? 'duelYours' : 'duelDefends'
    const { name } = duel![asker ? 'opponent' : 'challenger']
    return t(view?.me.team ? `${key}Team` : key, { n: rules.duel.points, name })
  })
  /** The same during the question, where a small phone has little room. */
  const duelShort = $derived.by(() => {
    if (!dueling) return duelStake
    const end = asker ? 'Plays' : 'Holds'
    return t(view?.me.team ? `duelTeam${end}` : `duel${end}`, { n: rules.duel.points })
  })
  const duelEnd = $derived.by(() => {
    if (!duel || duel.winner === undefined || !view) return ''
    if (duel.winner === null) return t('duelNobody')
    const { id, name } = duel[duel.winner]
    if (id === view.me.side) {
      // The side challenged wins nothing else.
      if (!asker) return t(view.me.team ? 'duelKeptTeam' : 'duelKept')
      return t(view.me.team ? 'duelWinnerTeam' : 'duelWinnerMe')
    }
    const slower = dueling && !view.me.team && view.result?.verdict === 'right'
    return t(slower ? 'duelSlower' : 'duelWinner', { name })
  })
  /** The grid of a sudoku that was sent with something wrong or missing. */
  const mistaken = $derived.by(() => {
    const grid = view?.solution?.grid
    const own = view?.answer?.mode === 'grid' ? view.answer.cells : null
    return grid && own?.some((value, i) => value !== grid[i]) ? own : null
  })
  /** Shared pot: the running question, or the round about to begin. */
  const pot = $derived(!!view?.round?.pot && !view.interlude && !duel)
  const potTitle = $derived(t('potTitle', { n: rules.pot.points }))
  /** A duel has its four choices at once, and so have a pot and *what happens next*. */
  const taken = $derived(['duel', 'witness'].includes(question?.kind ?? '') || pot ? 'four' : mode)

  /**
   * What takes only one tap, and cannot be taken back, opens a little later than the answers, after a pause
   * too, or than the choice of risk it takes the place of: a tap aimed earlier is not an answer.
   */
  let fresh = $state(true)
  /** Until the server says so, the question is not back on screen. */
  const paused = $derived(!!view?.paused)
  $effect(() => {
    void taken
    fresh = true
    if (!session.open || paused) return
    const timer = setTimeout(() => (fresh = false), 500)
    return () => clearTimeout(timer)
  })
  const early = $derived(!session.open || fresh)

  /** What happens next: the question comes after the excerpt. */
  const secret = $derived(question?.kind === 'witness' && !started)
  /** Nobody else can do it. */
  const pickingTheme = $derived(
    !!view?.themeChoice && !view.themeChoice.chosen && view.themeChoice.chooser === view.me.side,
  )
  const pickingRound = $derived(
    !!view?.roundChoice && !view.roundChoice.chosen && view.roundChoice.chooser === view.me.side,
  )
  /** The card of the last side, when it has something to do or has done it. */
  const favoured = $derived(
    !!view && (pickingTheme || pickingRound || !!view.rivals ||
      (view.last?.side.id === view.me.side && (view.freeAction || !!view.duel || !!view.themeChoice?.chooser || !!view.roundChoice))),
  )

  /** Null in the lobby and at the podium, which have the colours of the site. */
  const mood = $derived(
    !view || ['lobby', 'podium', 'closed'].includes(view.phase)
      ? null
      : voting || (asking && started && view.playing && !view.paused)
        ? 'question'
        : 'between',
  )
  $effect(() => setMood(mood))
  // Once per game, and before a place is taken: nothing has to be moved to the other browser.
  $effect(() => {
    if (!better || !session.welcome || recall('quiz.chrome') === code) return
    remember('quiz.chrome', code)
    better.showModal()
  })
  $effect(() => () => setMood(null))
  vibration.follow(() => ({
    // A vote is one more thing to do, without an end to recall.
    ...(voting
      ? { question: -question!.id, called: true, left: 0, limit: 0 }
      : {
          question: question?.id ?? null,
          called: session.open && !session.answered,
          left,
          limit: question?.limit ?? 0,
        }),
    choosing: choosing || (view?.phase === 'ranking' && (pickingTheme || pickingRound || !!view.rivals)),
    attacked: view?.phase === 'reveal' && mine.some(({ target }) => target?.id === view.me.side),
  }), (ok) => session.notice('vibration', ok))
  const typing = keyboard((ok) => session.notice('keyboard', ok))

  // Each question starts from a blank screen.
  let shown = 0
  $effect(() => {
    if (question && question.id !== shown && view?.phase !== 'reveal') {
      shown = question.id
      // The choice of risk is final, even after reloading the page.
      const [id, chosen] = (recall(`quiz.risk.${code}`) ?? '').split(' ')
      mode = Number(id) === question.id ? (chosen as typeof mode) : null
      picked = null
      stopping = false
      // So is an unfinished answer: it is still sent at the limit.
      const kept = JSON.parse(recall(draftName) ?? '{}') as Partial<Kept>
      const same = kept.id === question.id
      text = (same && kept.text) || ''
      artist = ''
      order = (same && kept.order) || []
      cells = (same && kept.cells) || []
      picks = (same && kept.picks) || []
      texts = (same && kept.texts) || question.steps?.map(() => '') || []
      written = (same && kept.written) || []
      play = (same && kept.play) || []
    }
  })

  /** What an unfinished answer is worth sending: without a penalty, or tapped by somebody who is sure. */
  interface Kept {
    id: number
    text: string
    order: number[]
    cells: number[]
    picks: number[]
    texts: string[]
    written: string[]
    play: number[]
  }
  const unfinished = ['estimate', 'year', 'timeline', 'list', 'chain', 'sudoku', 'letters', 'mini']
  // svelte-ignore state_referenced_locally
  const draftName = `quiz.draft.${code}`
  const typedNumber = $derived(readNumber(text))
  const draft = $derived.by((): Answer | null => {
    if ((question?.kind === 'estimate' || question?.kind === 'year') && typedNumber !== null) {
      return { mode: 'number', value: typedNumber }
    }
    if (question?.kind === 'timeline' && order.length > 0) return { mode: 'order', order }
    if (question?.kind === 'list' && picks.length > 0) return { mode: 'picks', picks }
    if (question?.kind === 'chain' && texts.some((one) => one.trim())) {
      return { mode: 'chain', texts: texts.map((one) => one.trim()) }
    }
    const { givens } = question ?? {}
    if (givens && cells.some((n, i) => n > 0 && !givens[i])) return { mode: 'grid', cells }
    const { letter } = question ?? {}
    if (letter) {
      const words = written.map((word) => (fitsLetter(letter, word) ? word.trim() : ''))
      if (words.some(Boolean)) return { mode: 'words', words }
    }
    if (question?.puzzle && play.length > 0) return { mode: 'mini', play }
    return null
  })
  $effect(() => {
    session.keep(draft)
    if (!question || !asking || !unfinished.includes(question.kind)) return
    const kept: Kept = { id: question.id, text, order, cells, picks, texts, written, play }
    remember(draftName, JSON.stringify(kept))
  })
  $effect(() => {
    if (question?.kind !== 'mini' || !session.open) return
    const { givens } = question
    session.progress(question.id, givens ? cells.filter((n, i) => n > 0 && !givens[i]).length : play.length)
  })
  function playOn(next: number[]) {
    play = next
    // Nothing is left to change: every answer is final.
    if (next.length === totalOf(question!.puzzle!)) session.answer({ mode: 'mini', play: next })
  }
  /** During an interlude, or before it: the texts of its game. */
  const game = $derived(view?.interlude ? i18n.names.games[view.interlude.game] : null)
  function sendDraft(event?: SubmitEvent) {
    event?.preventDefault()
    if (draft) session.answer(draft)
  }
  function fill(digit: number) {
    if (picked !== null) cells = (cells.length > 0 ? cells : question!.givens!).with(picked, digit)
  }

  /** What has just appeared under the finger cannot be tapped yet: an action is final. */
  let settled = $state(false)
  function settle() {
    settled = false
    const timer = setTimeout(() => (settled = true), 500)
    return () => clearTimeout(timer)
  }
  $effect(() => {
    void attack
    // The themes come where the rounds were.
    void pickingRound
    if (phase === 'reveal' || phase === 'ranking') return settle()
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

  /** An action is for what comes next, a mini-game or a question. */
  const forGame = $derived(
    view?.phase === 'intro' && !duel ? view.interlude !== null : view?.nextInterlude != null,
  )

  function buy(kind: Action, target = '') {
    session.buy(kind === 'double' ? { do: kind } : { do: kind, target })
    attack = null
  }

  function lifeline(kind: Lifeline) {
    if (kind === 'peek') peeking?.showModal()
    else session.useLifeline({ do: kind })
  }
  function sawOf({ name, saw }: NonNullable<ClimbView['peek']>) {
    if (typeof saw === 'number') return t('peekSaw', { name, choice: 'ABCD'[saw]! })
    const keys = { waiting: 'peekWaiting', stops: 'peekStops', silent: 'peekSilent' } as const
    return t(keys[saw], { name })
  }
  function peekAt(target: string) {
    session.useLifeline({ do: 'peek', target })
    peeking?.close()
  }
  // Nothing is left to choose once the question is over.
  $effect(() => {
    if (!session.open) peeking?.close()
  })

  // A team-mate was quicker, or the ranking is over.
  $effect(() => {
    if (!view?.rivals) challenging?.close()
  })
  function challenge(target: string) {
    session.challenge(target)
    challenging?.close()
  }

  function risk(chosen: 'two' | 'four' | 'typed') {
    mode = chosen
    remember(`quiz.risk.${code}`, `${shown} ${chosen}`)
  }

  function send(event: SubmitEvent) {
    event.preventDefault()
    if (text.trim()) session.answer({ mode: 'typed', text: text.trim() })
  }
  function sendSong(event: SubmitEvent) {
    event.preventDefault()
    const song = { artist: artist.trim(), title: text.trim() }
    if (song.artist || song.title) session.answer({ mode: 'song', ...song })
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
  const doing = ({ did, answer }: MateView): string => {
    if (did === 'waiting') return t('mateWaiting')
    if (did === 'passed') return t('matePassed')
    return answer ? given(answer) : t('mateAnswered')
  }
  const given = (answer: Answer): string => {
    if (answer.mode === 'pass') return ''
    // Alone, the screen says it in its title.
    if (answer.mode === 'stop') return view?.me.team ? t('weStop') : ''
    if (answer.mode === 'typed') return answer.text
    if (answer.mode === 'song') return [answer.artist, answer.title].filter(Boolean).join(' – ')
    if (answer.mode === 'bool') return t(answer.value ? 'true' : 'false')
    if (answer.mode === 'number') return number(answer.value, question?.unit)
    if (answer.mode === 'words') return answer.words.filter(Boolean).join(', ')
    // Shown item by item, or cell by cell.
    if (['order', 'picks', 'chain', 'grid', 'mini'].includes(answer.mode)) return ''
    const label = 'choice' in answer ? question?.choices?.[answer.choice] : undefined
    return label === undefined ? '' : choiceName(question!, label)
  }
</script>

{#snippet field(value: number | null)}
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
      disabled={!session.open}
      {@attach typing}
    />
    <button class="main" disabled={!session.open || !text.trim()}>
      {t('send')} {#if value !== null}<small class="number">{t('pointsShort', { n: value })}</small>{/if}
    </button>
  </form>
{/snippet}

{#snippet songField(value: number)}
  <form class="typed" onsubmit={sendSong}>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="text"
      aria-label={t('artist')}
      placeholder={t('artist')}
      bind:value={artist}
      maxlength="80"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="send"
      autofocus={session.open}
      disabled={!session.open}
      {@attach typing}
    />
    <input
      type="text"
      aria-label={t('songTitle')}
      placeholder={t('songTitle')}
      bind:value={text}
      maxlength="80"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="send"
      disabled={!session.open}
      {@attach typing}
    />
    <button class="main" disabled={!session.open || !(text.trim() || artist.trim())}>
      {t('send')} <small class="number">{t('pointsShort', { n: value })}</small>
    </button>
  </form>
{/snippet}

{#snippet estimate(unit?: string)}
  <form class="typed" onsubmit={sendDraft}>
    <div class="amount">
      <!-- svelte-ignore a11y_autofocus -->
      <input
        type="text"
        inputmode={question?.kind === 'year' ? 'numeric' : 'decimal'}
        aria-label={t('yourAnswer')}
        placeholder={t(question?.kind === 'year' ? 'aYear' : 'aNumber')}
        bind:value={text}
        maxlength="20"
        autocomplete="off"
        enterkeyhint="send"
        autofocus={session.open}
        disabled={!session.open}
        {@attach typing}
      />
      {#if unit}<b>{unit}</b>{/if}
    </div>
    <button class="main" disabled={!session.open || !draft}>{t('send')}</button>
    <p class="soft understood" role="status">
      {#if typedNumber !== null}{t('understood', { value: number(typedNumber, unit) })}
      {:else if text.trim()}{t('notNumber')}{/if}
    </p>
  </form>
{/snippet}

<!-- Where the team votes. -->
{#snippet oneAnswer()}
  {#if view?.me.team}<p class="vote">{t('oneAnswer')}</p>{/if}
{/snippet}

{#snippet climbing(climb: ClimbView)}
  {const up = $derived(climb.left === null)}
  <p class="stakes number">
    {#if up}
      <span>{t('stakes', { right: climb.ifRight, wrong: climb.ifWrong })}</span>
    {:else}
      {t('audience', { n: view?.ladder?.audience ?? 0 })}
    {/if}
  </p>
  <!-- One or the other: the choices must stay on a small screen. -->
  {#if climb.again || climb.room || climb.peek}
    <p class="seen" role="status">
      {#if climb.again}<b>{t('choiceGone')}</b>{/if}
      {#if climb.room}
        <span>
          {t('roomCount', {
            n: climb.room.counts.reduce((a, b) => a + b, 0),
            total: climb.room.total,
          })}
        </span>
      {/if}
      {#if climb.peek}<span>{sawOf(climb.peek)}</span>{/if}
    </p>
  {:else}
    {@render oneAnswer()}
  {/if}
  <div class="choices">
    {#each question!.choices! as choice, i (i)}
      {const out = $derived(climb.two !== null && !climb.two.includes(i))}
      {const all = $derived(climb.room?.counts.reduce((a, b) => a + b, 0) ?? 0)}
      <button
        class={['choice', 'abcd'[i], { out }]}
        disabled={early || out}
        onclick={() => session.answer({ mode: 'four', choice: i })}
      >
        <Mark index={i} /><span>{choice}</span>
        {#if climb.room}
          <b class="share number">{all ? Math.round((100 * climb.room.counts[i]!) / all) : 0} %</b>
        {/if}
      </button>
    {/each}
  </div>
  {#if up}
    <div class="lifelines">
      {#each climb.lifelines as { do: kind, used, possible } (kind)}
        <button
          class={{ used }}
          disabled={!session.open || !possible}
          onclick={() => lifeline(kind)}>{t(kind)}</button
        >
      {/each}
    </div>
    {#if session.error}
      <p class="problem" role="alert">{i18n.names.errors[session.error]}</p>
    {/if}
  {/if}
{/snippet}

{#snippet pad(givens: number[])}
  {const size = $derived(Math.sqrt(givens.length))}
  {const total = $derived(givens.filter((n) => n === 0).length)}
  {const filled = $derived(cells.filter((n, i) => n > 0 && !givens[i]).length)}
  <Grid
    {givens}
    cells={cells.length > 0 ? cells : givens}
    {picked}
    disabled={!session.open}
    onpick={(at) => (picked = at)}
  />
  <div class="pad" style:--size={size}>
    {#each { length: size }, i (i)}
      <button disabled={!session.open || picked === null} onclick={() => fill(i + 1)}>{i + 1}</button>
    {/each}
    <button
      class="erase"
      disabled={!session.open || picked === null || !cells[picked]}
      onclick={() => fill(0)}>{t('erase')}</button
    >
    <button class="main" disabled={!session.open || !draft} onclick={() => sendDraft()}>
      {t('send')} <small class="number">{filled}/{total}</small>
    </button>
  </div>
{/snippet}

<!-- What a duel doubles, until that question is over. -->
{#snippet doubled()}
  {#if view?.doubled}
    {const { back, later } = $derived(view.doubled)}
    {const team = $derived(view.me.team ? 'Team' : '')}
    <p role="status">
      <b>{t(`${later ? 'doubledLater' : 'doubledNext'}${team}`, { kind: t('quoted', { text: i18n.names.kinds.ladder.name }) })}</b>
      {#if back}{t(`doubleBack${team}`)}{/if}
    </p>
  {/if}
{/snippet}

<!-- What the side has used: on its own phones only. -->
{#snippet bought()}
  {#if view?.bought}
    {const { do: kind, target, by } = $derived(view.bought)}
    <div class="card action" role="status">
      <h2>{t('actionsTitle')}</h2>
      <p class="soft">
      {t(forGame ? 'forNextGame' : 'forNext')}{view?.duelAhead ? `. ${t('notForDuel')}` : ''}
    </p>
      <p>
        <b>{t(names[kind])}</b>
        {#if target}{@render side(target)}{/if}
      </p>
      {#if view.me.team}<p class="soft">{t('boughtBy', { nick: by })}</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet side({ name, badge }: SideView)}
  {#if badge !== null}<Badge {badge} />{/if}
  {name}
{/snippet}

<!-- One action, with its state: how many times it can be used, or why it is not possible. -->
{#snippet deed(it: Offer, kind: Action, help: string)}
  {const { left: times, why } = $derived(it.actions[kind])}
  <button
    disabled={!settled || why !== null}
    onclick={() => (kind === 'double' ? buy(kind) : (attack = kind))}
  >
    <b>{t(names[kind])}</b>
    <span class={['state', { more: times > 1 && !why }]}>
      {#if why}{t(`no_${why}`)}{:else}<b class="number">{times === 1 ? t('timesLeft1') : t('timesLeft', { n: times })}</b>{/if}
    </span>
    <small>{help}</small>
  </button>
{/snippet}

{#snippet offer(it: Offer)}
  <div class="card action">
    <h2>{t('actionsTitle')}</h2>
    <p class="soft">
      {t(forGame ? 'forNextGame' : 'forNext')}{view?.duelAhead ? `. ${t('notForDuel')}` : ''}
    </p>
    {#if attack}
      <p><b>{t(names[attack])}</b> : {t('whom')}</p>
      <div class={['targets', { many: it.targets.length > 6 }]}>
        {#each it.targets as target (target.id)}
          <button disabled={!settled} onclick={() => attack && buy(attack, target.id)}>
            {@render side(target)}
          </button>
        {/each}
      </div>
      <button class="quiet" onclick={() => (attack = null)}>{t('back')}</button>
    {:else}
      {@render deed(it, 'double', t('doubleHelp'))}
      {@render deed(it, 'steal', t('stealHelp', { n: share(rules.actions.stolen) }))}
      {@render deed(it, 'block', t('blockHelp'))}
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
        <span class="mine">
          <span class="number">{t('pointsShort', { n: view.me.score })}</span>
          <span class="number soft">{ordinal(view.me.rank)}</span>
        </span>
      </button>
      {#snippet at()}
        {#if view.round}<b>{t('round', { n: view.round.index + 1, total: view.round.total })}</b>{/if}
      {/snippet}
      <!-- On a line of its own on a small phone: with what a duel doubles, all that a question has room for. -->
      {#snippet own(about = '')}
        {const won = $derived(view.doubled && !view.doubled.later)}
        {#if about || won}
          <small class="own-theme">{about} {#if won}<b class="double">{t('duel')} ×2</b>{/if}</small>
        {/if}
      {/snippet}
      {#if view.interlude}
        <span class="soft progress number">{@render at()}<span>{t('miniGame')}</span></span>
        {@render own()}
      {:else if duel && view.phase !== 'podium'}
        <span class="soft progress number">{@render at()}<span>{t('duel')}</span></span>
        {#if duel.theme}<small class="own-theme">{themeName(duel.theme)}</small>{/if}
      {:else if view.progress && view.phase !== 'podium'}
        <span class="soft number beside">
          <!-- One above the other: a nickname needs the width. -->
          <span class="times">
            {#if view.round?.double}<b class="double">×2</b>{/if}
            {#if view.token?.by && !view.token.back}<b class="double">×{number(rules.tokens.gain)}</b>{/if}
          </span>
          <span class="progress">{@render at()}{t('question', { n: view.progress.index + 1, total: view.progress.total })}</span>
        </span>
        <!-- The theme of a whole round is given at its intro. -->
        {const theme = $derived(view.round?.theme || !question?.theme ? null : themeName(question.theme))}
        {@render own([guestName(view), theme].filter(Boolean).join(' · '))}
      {:else if view.plan}
        {const total = $derived(view.plan.filter(({ kind }) => kind).length)}
        <b class="soft progress number">{total === 1 ? t('planRound1') : t('planRounds', { n: total })}</b>
      {/if}
      <button
        class="quiet book"
        aria-label={t('rules')}
        onclick={() => {
          reading = true
          book?.showModal()
        }}><span class="long">{t('rules')}</span><span class="short">?</span></button
      >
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
      {#if vibration.elsewhere}<Vibrations joining />{/if}
      <LangSwitch />
      {#if !recovering}<div class="card"><Rules options={session.welcome.options} /></div>{/if}
      <Source />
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
      {#if view.recap}<MyRecap recap={view.recap} me={view.me} />{/if}
    </section>
  {:else if view.paused && !view.paused.resumeAt && !['reveal', 'ranking', 'star', 'plan'].includes(view.phase)}
    <section class="center">
      <h1>{t('paused')}</h1>
      {#if view.paused.auto}
        {const asks = $derived(question?.kind ?? view.loads ?? view.round?.kind)}
        {const lacks = $derived(
          asks === 'picture'
            ? 'pausedPicture'
            : asks === 'videogame'
              ? 'pausedGame'
            : isClip(asks)
              ? 'pausedClip'
              : 'pausedMusic',
        )}
        <p class="soft">{t(view.paused.music ? lacks : 'pausedAuto')}</p>
      {/if}
    </section>
  {:else if view.paused?.resumeAt}
    <section class="center">
      <h1 class="number">{t('resumeIn', { n: Math.ceil(session.until(view.paused.resumeAt, rules.phases.resume)) })}</h1>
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
      <Vibrations />
    </section>
  {:else if view.phase === 'plan' && view.plan}
    <section class="center">
      <h1>{t('planTitle')}</h1>
      <Programme steps={view.plan} double={view.options.lastDouble} phone />
    </section>
  {:else if view.phase === 'intro' && view.round}
    <section class="center">
      {#if game}
        <p class="soft">{t('miniGame')}</p>
        <h1>{game.name}</h1>
        <p>{game.rule}</p>
        <p class="soft">{t('miniHelp')}</p>
      {:else if duel}
        <p class="soft">{t('duel')}</p>
        <Duel {duel} />
        {#if duel.theme}
          <h1>{themeName(duel.theme)}</h1>
        {:else if choosing}
          <h1>{t('duelChoose')}</h1>
          <div class="risks">
            {#each duel.options as theme (theme)}
              <button class="main" onclick={() => session.chooseDuelTheme(theme)}>
                {themeName(theme)}
              </button>
            {/each}
          </div>
        {:else}
          <h2>{t('duelChooses', { name: duel.challenger.name })}</h2>
          <p class="soft">{duel.options.map(themeName).join(' · ')}</p>
        {/if}
        <p>{duelStake}</p>
      {:else}
        {#if view.star?.mine?.wrong}<p class="soft" role="status">{t('starWrong', { text: view.star.mine.text })}</p>{/if}
        <p class="soft number">
          {t('round', { n: view.round.index + 1, total: view.round.total })}
        </p>
        <h1>{i18n.names.kinds[view.round.kind].name}</h1>
        {#if view.round.theme}<p class="theme">{themeName(view.round.theme)}</p>{/if}
        {#if view.round.options}<p class="options">{view.round.options.join(t('orElse'))}</p>{/if}
        {#if pot}
          <h2>{potTitle}</h2>
          <p>{t('potRule', { n: rules.pot.points, most: rules.pot.most })}</p>
        {:else}<p>{i18n.names.kinds[view.round.kind].rule}</p>{/if}
        {#if view.round.double}<p><b class="double">{t('double')}</b></p>{/if}
        {#if view.token?.open}
          <Token
            token={view.token}
            gain={rules.tokens.gain}
            team={view.me.team !== null}
            onplace={(on) => session.placeToken(on)}
          />
        {/if}
      {/if}
      {@render doubled()}
      {@render bought()}
    </section>
  {:else if view.phase === 'loading'}
    <section class="center"><h1>{t('getReady')}</h1></section>
  {:else if question && asking}
    <section
      class={[
        'question',
        {
          sudoku: question.givens,
          mini: question.puzzle,
          climb: (view.climb || duel) && !session.answered,
          duelling: duel,
        },
      ]}
      aria-label={game?.name ?? (secret ? t('watchClip') : question.text)}
    >
      <!-- Its room is kept from the start, like that of *Pass*: nothing moves when the answers open. -->
      <Lamps {left} total={question.limit} waiting={!started} />
      <!-- A mini-game takes all the room, and its rule has just been given. -->
      {#if game && !started}
        <h1>{game.name}</h1>
        <p>{game.rule}</p>
      {:else if !question.givens && !question.puzzle}<h1>{secret ? t('watchClip') : question.text}</h1>{/if}
      <!-- For who arrived late too: it is only to be looked at. -->
      {#if question.steps && !started}
        <Steps steps={question.steps} each={question.each!} left={toOpen} />
      {/if}
      {#if question.clue}<p class="soft">{question.clue}</p>{/if}
      {#if question.flag}<p class="flag"><Banner address={question.flag} /></p>{/if}
      {#if duel && view.playing && !session.answered}
        <!-- Who wins has been said before the question: a small phone has no room for it here. -->
        <p class="soft">{duelShort}</p>
      {/if}
      {#if pot && view.playing && !session.answered}<p class="soft">{potTitle}</p>{/if}

      {#if !view.playing}
        <p class="soft">{t('nextOne')}</p>
      {:else if secret}
        <!-- The main screen is all there is to look at. -->
      {:else if session.answered}
        <div class="done pop" role="status">
          <h2>
            {session.answered.mode === 'pass'
              ? t('passed')
              : session.answered.mode === 'stop' && !view.me.team
                ? t('stopped')
                : t('sent')}
          </h2>
          {#if given(session.answered)}
            <p>{t('yourAnswer')} : <b>{given(session.answered)}</b></p>
            {#if question.pick && session.answered.mode === 'four'}
              <p class="flag"><Banner address={question.flags![session.answered.choice]!} /></p>
            {/if}
          {/if}
          {#if view.mates}
            <ul class="card fellows">
              {#each view.mates as mate (mate.nick)}
                <li>
                  <span>{mate.nick}</span>
                  {#if mate.answer}<b>{doing(mate)}</b>{:else}<i class="soft">{doing(mate)}</i>{/if}
                </li>
              {/each}
            </ul>
          {:else}
            <p class="soft">{t('waitOthers')}</p>
          {/if}
        </div>
      {:else if view.climb}
        {@render climbing(view.climb)}
      {:else if question.kind === 'truefalse'}
        {@render oneAnswer()}
        <div class="choices two">
          <button
            class="choice a"
            disabled={early}
            onclick={() => session.answer({ mode: 'bool', value: true })}
          >
            <span aria-hidden="true">✓</span>{t('true')}
          </button>
          <button
            class="choice b"
            disabled={early}
            onclick={() => session.answer({ mode: 'bool', value: false })}
          >
            <span aria-hidden="true">✗</span>{t('false')}
          </button>
        </div>
      {:else if question.kind === 'pair'}
        {@render oneAnswer()}
        <div class="choices">
          {#each question.choices! as choice, i (i)}
            <button
              class="choice option {'abc'[i]}"
              disabled={early}
              onclick={() => session.answer({ mode: 'four', choice: i })}
            >
              <Mark index={i} />{choiceName(question, choice)}
            </button>
          {/each}
        </div>
      {:else if question.kind === 'list'}
        <Picks
          choices={question.choices!}
          {picks}
          points={rules.kinds.list.points}
          disabled={!session.open}
          onchange={(next) => (picks = next)}
          onsend={() => sendDraft()}
        />
      {:else if question.kind === 'chain'}
        {#if started && texts.length > 0}
          {#key question.id}
            <Recall
              {texts}
              {typing}
              disabled={!session.open}
              onchange={(next) => (texts = next)}
              onsend={() => sendDraft()}
            />
          {/key}
        {/if}
      {:else if question.kind === 'hints'}
        {#if started}
          <ol class="hints">
            {#each question.hints!.slice(0, hintsShown) as hint, i (i)}
              <li class="pop"><b aria-label={t('hint', { n: i + 1 })}>{i + 1}</b>{hint}</li>
            {/each}
          </ol>
          {@render field(pot ? null : hintValue(rules, seconds))}
        {/if}
      {:else if question.kind === 'picture'}
        {#if started}
          {@render field(pictureValue(rules, seconds))}
        {/if}
      {:else if question.kind === 'flags'}
        <div class={['choices', { pick: question.pick }]}>
          {#each question.choices! as choice, i (i)}
            <button
              class="choice {'abcd'[i]}"
              disabled={early}
              aria-label={question.pick ? t('thisFlag', { letter: choice }) : undefined}
              onclick={() => session.answer({ mode: 'four', choice: i })}
            >
              <Mark index={i} />
              {#if question.pick}<Banner address={question.flags![i]!} />{:else}{choice}{/if}
            </button>
          {/each}
        </div>
      {:else if question.kind === 'estimate' || question.kind === 'year'}
        {@render estimate(question.unit)}
      {:else if question.kind === 'timeline'}
        <div class="arrange">
          <Order
            items={question.items!}
            direction={question.direction!}
            order={order.length > 0 ? order : question.items!.map((_, i) => i)}
            disabled={!session.open}
            onmove={(next) => (order = next)}
          />
          <button class="main" disabled={!session.open || !draft} onclick={() => sendDraft()}>
            {t('send')}
          </button>
        </div>
      {:else if question.givens}
        {#if started || !game}{@render pad(question.givens)}{/if}
      {:else if question.puzzle}
        {#if started}
          <Play items={question.puzzle} {play} open={session.open} onplay={playOn} />
        {/if}
      {:else if question.letter}
        <LettersForm
          letter={question.letter}
          categories={question.categories!}
          words={written}
          {typing}
          open={session.open}
          onwrite={(words) => (written = words)}
          onsend={() => sendDraft()}
        />
      {:else if taken === null}
        <div class="risks">
          {#if question.kind === 'risk'}
            <button disabled={early} onclick={() => risk('two')}>
              {t('two')} <b class="number">{rules.kinds.risk.points.two}</b>
            </button>
          {/if}
          <button disabled={early} onclick={() => risk('four')}>
            {t('four')} <b class="number">{worth.four}</b>
          </button>
          {#if question.typed || risky !== 'risk'}
            <button disabled={early} onclick={() => risk('typed')}>
              {t('typed')} <b class="number">{worth.typed}</b>
            </button>
          {/if}
        </div>
      {:else if taken === 'typed' && question.song}
        {@render songField(worth.typed)}
      {:else if taken === 'typed'}
        {@render field(worth.typed)}
      {:else}
        {#if duel}{@render oneAnswer()}{/if}
        <div class="choices">
          {#each question.choices! as choice, i (i)}
            {#if taken === 'four' || question.two!.includes(i)}
              <button
                class="choice {'abcd'[i]}"
                disabled={early}
                onclick={() => session.answer({ mode: taken, choice: i })}
              >
                <Mark index={i} />{choice}
              </button>
            {/if}
          {/each}
        </div>
      {/if}

      {#if view.playing && !session.answered}
        {const climbs = $derived(!!view.climb && !view.climb.left)}
        <div class={['ways', { waiting: !started }]}>
          {#if climbs}
            {const labels = $derived(
              view.me.team
                ? (['stopTeam', 'stopTeamConfirm'] as const)
                : (['stopAt', 'stopConfirm'] as const),
            )}
            <button
              class={['pass', { main: stopping, quiet: !stopping }]}
              disabled={early}
              onclick={() => (stopping ? session.answer({ mode: 'stop' }) : (stopping = true))}
            >
              {t(labels[stopping ? 1 : 0], { n: view.climb!.now })}
            </button>
          {/if}
          <!-- Alone on the ladder, not to answer is to stop. -->
          {#if !climbs || view.me.team}
            <button
              class="quiet pass"
              disabled={early}
              onclick={() => session.answer({ mode: 'pass' })}>{t('pass')}</button
            >
          {/if}
        </div>
      {/if}
    </section>
  {:else if view.phase === 'vote' && view.vote}
    <section class="question" aria-label={question?.text}>
      <LettersVote
        vote={view.vote}
        team={!!view.me.team}
        onvote={(word, ok) => session.vote(word, ok)}
        ondone={() => session.endVote()}
      />
    </section>
  {:else if view.phase === 'sequel'}
    <section class="question">
      <h1>{t('watchSequel')}</h1>
      {#if view.playing && session.answered && given(session.answered)}
        <p>{t('yourAnswer')} : <b>{given(session.answered)}</b></p>
      {/if}
    </section>
  {:else if view.phase === 'reveal' && view.result && question && view.solution}
    {const { verdict, points, bonus, seconds, flagged, mates, decided } = $derived(view.result)}
    <section class="question reveal">
      {#if view.playing}
        <div class="verdict pop {verdict}" role="status">
          <div>
            <h1>
              {verdict === 'none' && view.climb?.leftNow
                ? t(view.me.team ? 'stoppedTeam' : 'stopped')
                : t(verdict === 'close' ? 'close_' : verdict)}
            </h1>
            {#if seconds !== null}
              <small>{t('answeredIn', { n: number(Math.round(seconds * 10) / 10) })}</small>
            {/if}
            {#if !view.me.team && bonus > 0}
              <small>{t('speedBonus', { n: bonus })}</small>
            {/if}
          </div>
          {#if !view.me.team}<p class="number">{points > 0 ? `+${points}` : points}</p>{/if}
        </div>
        {#if decided && given(decided)}
          <p class="decided">
            <span>{t('teamAnswered')} : <b>{given(decided)}</b></span>
            {#if view.answer && given(view.answer)}
              <span>{t('yourAnswer')} : <b>{given(view.answer)}</b></span>
            {/if}
          </p>
        {/if}
        {#if view.climb?.leftNow}
          <p role="status"><b>{t('leftWith', { n: view.climb.now })}</b></p>
        {:else if view.climb && !view.climb.left}
          <p role="status"><b>{t('climbs', { n: view.climb.now })}</b></p>
        {/if}
      {/if}
      {#if duel}
        <Duel {duel} />
        <p role="status"><b>{duelEnd}</b></p>
        {#if duel.doubled?.length}<p>{t('duelDoubles', { names: someOf(duel.doubled) })}</p>{/if}
      {/if}
      {@render doubled()}
      {#if view.shared}<p role="status"><b>{sharedOut(view.shared)}</b></p>{/if}
      {@render bought()}
      {#if view.offer}{@render offer(view.offer)}{/if}
      {#if view.playing}
        {#if view.me.team}
          <div class="card mates">
            <b class="number">
              <Badge badge={view.me.team.badge} />
              {t('yourTeamScore', { points: points > 0 ? `+${points}` : points })}
            </b>
            {#if bonus > 0}<p>{t('speedBonus', { n: bonus })}</p>{/if}
            <ul>
              {#each mates as mate (mate.nick)}
                <li>
                  {mate.nick} : {t(mate.verdict === 'close' ? 'close_' : mate.verdict)}
                </li>
              {/each}
            </ul>
            <Actions list={mine} />
          </div>
        {:else if mine.length > 0}
          <div class="card"><Actions list={mine} /></div>
        {/if}
      {/if}
      {#if view.interlude || duel}<Next {view} />{/if}
      {#if view.ladder}<Ladder ladder={view.ladder} />{/if}
      <p class="soft">{game?.name ?? question.text}</p>
      <div class="card stack solution">
        {#if !mistaken}
          <p class="soft">
            {t(
              question.letter
                ? 'yourWords'
                : view.solution.grid
                  ? 'solvedGrid'
                  : view.solution.play
                    ? 'miniSolution'
                    : 'goodAnswer',
            )}
          </p>
        {/if}
        {#if question.letter}
          <LettersResult categories={question.categories!} words={view.result.words ?? []} />
        {:else if view.solution.items}
          {const items = $derived(view.solution.items)}
          {#if view.answer?.mode === 'order'}
            <Compared {items} dealt={question.items!} order={view.answer.order} direction={question.direction!} />
          {:else}
            <Axis direction={question.direction!}>
              <ol class="ordered">
                {#each items as { label, value }, i (i)}
                  <li><span>{label}</span> <b class="number">{value}</b></li>
                {/each}
              </ol>
            </Axis>
          {/if}
        {:else if view.solution.grid}
          {const own = $derived(view.answer?.mode === 'grid' ? view.answer.cells : undefined)}
          {const grid = $derived(view.solution.grid)}
          {const asked = $derived(grid.map((_, i) => i).filter((i) => !question.givens![i]))}
          {#if own}
            <p>
              <b>
                {t('cellsRight', {
                  n: asked.filter((i) => own[i] === grid[i]).length,
                  total: asked.length,
                })}
              </b>
            </p>
          {/if}
          {#if mistaken}
            <div class="grids">
              <figure>
                <figcaption>{t('yourGrid')}</figcaption>
                <Grid givens={question.givens!} cells={mistaken} solution={grid} own />
              </figure>
              <figure>
                <figcaption>{t('rightGrid')}</figcaption>
                <Grid givens={question.givens!} cells={mistaken} solution={grid} />
              </figure>
            </div>
            {#if repeated(mistaken, grid).size > 0}<p class="soft">{t('repeatedCells')}</p>{/if}
          {:else}
            <Grid givens={question.givens!} cells={own} solution={grid} />
          {/if}
        {:else if view.solution.steps}
          {const typedOnes = $derived(view.answer?.mode === 'chain' ? view.answer.texts : [])}
          {const own = $derived(
            view.result.places?.map((right, i) => ({ right, text: typedOnes[i] })) ?? null,
          )}
          {#if own}
            <p>
              <b>{t('wellPlaced', { n: own.filter(({ right }) => right).length, total: own.length })}</b>
            </p>
          {/if}
          <Found solution={view.solution} {own} />
        {:else if view.solution.intruder}
          <Found solution={view.solution} choices={question.choices} />
          {#if view.answer?.mode === 'picks'}
            <p>{t('yourAnswer')} :</p>
            <ul class="tapped">
              {#each view.answer.picks as i (i)}
                {const good = $derived(question.choices![i] !== view.solution.intruder)}
                <li><b class={good ? 'good' : 'bad'}>{good ? '✓' : '✗'}</b> {question.choices![i]}</li>
              {/each}
            </ul>
          {/if}
        {:else if view.solution.play && question.puzzle}
          {const items = $derived(question.puzzle)}
          {const rights = $derived(view.solution.play)}
          {const own = $derived(view.answer?.mode === 'mini' ? view.answer.play : [])}
          {const parts = $derived(cut(items, own))}
          {#if own.length > 0}
            {const { right: n, total } = $derived(countRight({ items, right: rights }, own))}
            <p><b>{t('miniRight', { n, total })}</b></p>
          {/if}
          <ol class="played">
            {#each items as item, i (i)}
              <li><Item {item} given={parts[i]!} right={rights[i]!} /></li>
            {/each}
          </ol>
        {:else}
          <h2>
            {typeof view.solution.answer === 'boolean'
              ? t(view.solution.answer ? 'true' : 'false')
              : typeof view.solution.answer === 'number'
                ? number(view.solution.answer, question.unit)
                : choiceName(question, view.solution.answer!)}
          </h2>
        {/if}
        {#if question.flags}
          <ul class="names">
            {#each question.flags as address, i (i)}
              <li>
                <Banner {address} small />
                {#if question.choices![i] === view.solution.answer}<b>{question.choices![i]}</b>
                {:else}{question.choices![i]}{/if}
              </li>
            {/each}
          </ul>
        {/if}
        {#if view.solution.explanation}<p>{view.solution.explanation}</p>{/if}
        {#if view.solution.credit}
          <small class="soft">{t('credit', { credit: view.solution.credit })}</small>
        {/if}
      </div>
      {#if view.answer && view.answer.mode !== 'words' && given(view.answer) && !(decided && given(decided))}
        <p class="soft">{t('yourAnswer')} : {given(view.answer)}</p>
      {/if}
      <div class="stack">
        <Flag done={flagged} onflag={() => session.flag()} />
        <p class="soft" role="status">{t(flagged ? 'flagSent' : 'flagHelp')}</p>
      </div>
    </section>
  {:else if view.phase === 'star' && view.star?.result}
    {const { answer, by, points } = $derived(view.star.result)}
    <section class="center">
      <p class="soft">★ {t('star')}</p>
      <h1 class="pop">{answer}</h1>
      {#if by.some(({ id }) => id === view.me.side)}<p class="huge number pop">+{points}</p>
      {:else}
        <p>{by.length > 0 ? t('starFound', { names: someOf(by), n: points }) : t('starNobody')}</p>
      {/if}
      <p class="number">{t('points', { n: view.me.score })}</p>
    </section>
  {:else if view.phase === 'ranking'}
    <section class={['center', { top: favoured }]}>
      {#if favoured}
        <Advantages
          {view}
          {settled}
          onround={(kind) => session.chooseRound(kind)}
          ontheme={(theme) => session.chooseTheme(theme)}
          onduel={() => challenging?.showModal()}
          problem={session.error === 'duel-refused' ? i18n.names.errors[session.error] : null}
        />
      {/if}
      <p class="huge pop">{ordinal(view.me.rank)}</p>
      <p class="number">{t('points', { n: view.me.score })}</p>
      <Next {view} />
      {#if view.token}
        <p class="soft">
          {#if view.token.back}<b>{t('tokenReturned')}</b>{/if}
          {t('tokensLeft', { n: view.token.left })}
        </p>
      {/if}
      {@render doubled()}
      {@render bought()}
      {#if !favoured}
        {#if view.last}<Last last={view.last} />{/if}
        {#if view.freeAction}<p><b>{t(view.me.team ? 'freeActionKeptTeam' : 'freeActionKept')}</b></p>{/if}
        {#if view.duel}
          <p role="status">
            <b>{t('duelAsked', { name: view.duel.challenger.name, other: view.duel.opponent.name })}</b>
          </p>
        {/if}
        {#if view.themeChoice?.chosen}
          <p class="soft">{t('nextTheme')}</p>
          <h1>{themeName(view.themeChoice.chosen)}</h1>
        {/if}
      {/if}
      {#if view.star}
        <StarName star={view.star} {typing} team={!!view.me.team} onname={(name) => session.nameStar(name)} />
        {#if session.error === 'star-refused'}
          <p class="problem" role="alert">{i18n.names.errors[session.error]}</p>
        {/if}
      {/if}
    </section>
  {/if}
  {#if view?.ready && !view.paused}
    <ReadyButton ready={view.ready} on={view.isReady} onset={(page, on) => session.sayReady(page, on)} />
  {/if}
</main>

{#if vibration.elsewhere}
  <dialog bind:this={better} aria-label={t('chromeTitle')}>
    <div class="stack">
      <h2>{t('chromeTitle')}</h2>
      <p>{t('chromeWhy')}</p>
      <a class="button main" href={vibration.chrome}>{t('chromeOpen')}</a>
      <p class="soft">{t('chromeElse')}</p>
      <button onclick={() => better?.close()}>{t('chromeStay')}</button>
    </div>
  </dialog>
{/if}

{#if view?.rivals}
  <dialog bind:this={challenging} aria-label={t('duelWhom')}>
    <div class="stack">
      <h2>{t('duelWhom')}</h2>
      <p class="soft">
        {t(view.me.team ? 'duelHelpTeam' : 'duelHelp', { n: rules.duel.points })}
      </p>
      {#each view.rivals as { id, name, badge } (id)}
        <button onclick={() => challenge(id)}>
          {#if badge !== null}<Badge {badge} />{/if}
          {name}
        </button>
      {/each}
      <button class="quiet" onclick={() => challenging?.close()}>{t('back')}</button>
    </div>
  </dialog>
{/if}

{#if view?.climb}
  <dialog bind:this={peeking} aria-label={t('peekWhom')}>
    <div class="stack">
      <h2>{t('peekWhom')}</h2>
      <p class="soft">{t('peekHelp')}</p>
      {#each view.climb.targets as { id, name, badge } (id)}
        <button onclick={() => peekAt(id)}>
          {#if badge !== null}<Badge {badge} />{/if}
          {name}
        </button>
      {/each}
      <button class="quiet" onclick={() => peeking?.close()}>{t('back')}</button>
    </div>
  </dialog>
{/if}

{#if view}
  <dialog bind:this={menu} aria-label={t('menu')}>
    <div class="stack">
      <h2>{view.me.nick}</h2>
      <p class="recovery">
        <span class="soft">{t('recoveryHelp')}</span>
        <b>{view.me.recovery}</b>
      </p>
      <LangSwitch />
      <Vibrations />
      <button onclick={() => menu?.close()}>{t('close')}</button>
    </div>
  </dialog>
  <dialog bind:this={book} aria-label={t('rules')} onclose={() => (reading = false)}>
    {#if reading}
      <div class="stack">
        <Rules options={view.options} />
        <button class="main" onclick={() => book?.close()}>{t('close')}</button>
      </div>
    {/if}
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
  /* Where the game is, above the number of the question. */
  .progress {
    display: grid;
    justify-items: end;
    margin-left: auto;
    font-size: 0.9rem;
    line-height: 1.15;
    white-space: nowrap;
  }
  .beside {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    margin-left: auto;
  }
  /* Two lines, like the place in the game beside it: the name needs the width. */
  .mine {
    display: grid;
    line-height: 1.15;
  }
  .who .number {
    white-space: nowrap;
  }
  .own-theme {
    max-width: 8.5rem;
    font-weight: 700;
    line-height: 1.1;
  }
  /* As high as the theme beside it: the place in the game is just above. */
  .own-theme .double {
    padding-block: 0;
  }
  /* Upright, a line of its own: long names do not fit next to the rest. */
  @media (orientation: portrait) {
    header:has(.own-theme) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      row-gap: 0;
      margin-bottom: -0.3rem;
    }
    .own-theme {
      order: 1;
      grid-column: 1 / -1;
      max-width: none;
      /* In the empty part of the buttons above: a timeline fills the rest of a small phone. */
      margin-top: -0.35rem;
      pointer-events: none;
    }
  }
  .book {
    flex: none;
    min-width: 48px;
    padding: 0 0.25rem;
  }
  .long {
    text-decoration: underline;
  }
  .short {
    width: 1.75rem;
    border: 2px solid;
    border-radius: 50%;
  }
  @media (max-width: 379px) {
    .long {
      display: none;
    }
  }
  @media (min-width: 380px) {
    .short {
      display: none;
    }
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
  .top {
    align-content: start;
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
  .times {
    display: inline-grid;
    gap: 0.1rem;
    vertical-align: middle;
    text-align: center;
  }
  .times .double:not(:only-child) {
    padding-block: 0;
    line-height: 1.2;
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
    border: 3px solid var(--lamp);
  }
  .action h2 {
    font-size: 1.25rem;
  }
  .targets {
    display: grid;
    gap: 0.5rem;
  }
  .targets.many {
    grid-template-columns: 1fr 1fr;
  }
  .many button {
    padding-inline: 0.6rem;
  }
  .action button {
    justify-content: flex-start;
    text-align: left;
    line-height: 1.2;
  }
  /* The name and the state on one line, what it does below. */
  .action button:has(.state) {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.1rem 0.75rem;
  }
  .state {
    justify-self: end;
    text-align: right;
  }
  .state.more {
    background: var(--lamp);
    color: var(--on-lamp);
    border-radius: 99px;
    padding: 0.05rem 0.6rem;
  }
  .action small {
    grid-column: 1 / -1;
    font-weight: 500;
    min-width: 0;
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
  .played {
    display: grid;
    gap: 0.7rem;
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
  /* Big enough for a quick tap. */
  .option {
    min-height: 76px;
    font-size: 1.3rem;
  }
  .options {
    font-size: 1.6rem;
    font-weight: 800;
    line-height: 1.15;
  }
  .tapped {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.9rem;
  }
  /* Long, above what is played for and the choices. */
  @media (orientation: portrait) and (max-height: 600px) {
    .duelling > h1 {
      font-size: 1.2rem;
    }
  }
  .choice .share {
    margin-left: auto;
    white-space: nowrap;
  }
  .choice.out {
    visibility: hidden;
  }
  .flag {
    --flag: min(20vh, 11rem);
    display: grid;
    justify-items: center;
  }
  .flag ~ .choices {
    gap: 0.4rem;
  }
  .flag ~ .choices .choice {
    min-height: 52px;
  }
  .pick {
    --flag: min(15vh, 6rem);
    grid-template-columns: 1fr 1fr;
  }
  .pick .choice {
    flex-direction: column;
    justify-content: center;
    padding: 0.5rem;
    min-width: 0;
  }
  .names {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
    gap: 0.4rem 0.8rem;
  }
  .names li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    line-height: 1.15;
  }
  .stakes {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.8rem;
    line-height: 1.2;
  }
  .vote {
    line-height: 1.2;
  }
  .decided {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
  }
  .seen {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.9rem;
    background: var(--sunken);
    border-radius: 8px;
    padding: 0.2rem 0.6rem;
    line-height: 1.2;
  }
  /* Four choices and the lifelines, whatever the question. */
  .question.climb {
    gap: 0.45rem;
  }
  .climb > .choices {
    gap: 0.4rem;
  }
  .climb .choice {
    min-height: 48px;
    padding-block: 0.2rem;
  }
  .lifelines {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
  }
  .lifelines button {
    padding: 0.25rem;
    border-color: var(--lamp);
    line-height: 1.1;
  }
  .lifelines .used {
    text-decoration: line-through;
    border-color: var(--line);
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
  .ways {
    display: flex;
    justify-content: center;
    gap: 0.4rem;
  }
  .ways .quiet {
    white-space: nowrap;
  }
  .ways.waiting {
    visibility: hidden;
  }
  .typed {
    display: grid;
    gap: 0.6rem;
    margin-top: auto;
  }
  .typed small {
    font-weight: 650;
  }
  .amount {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 1.15rem;
  }
  .amount input {
    flex: 1;
    min-width: 0;
  }
  .amount b {
    max-width: 50%;
  }
  .understood {
    min-height: 1.35em;
  }
  .arrange {
    display: grid;
    gap: 0.6rem;
    margin-top: auto;
  }
  .question.sudoku {
    gap: 0.5rem;
  }
  .pad {
    display: grid;
    grid-template-columns: repeat(var(--size), minmax(48px, 1fr));
    gap: 0.4rem 0;
    width: min(100%, 24rem);
    margin: 0 auto;
  }
  .pad button {
    padding: 0;
    font-size: 1.25rem;
  }
  .pad .erase {
    grid-column: 1 / span calc(var(--size) / 2);
    font-size: 1rem;
  }
  .pad .main {
    grid-column: auto / span calc(var(--size) / 2);
    font-size: 1.1rem;
  }
  .ordered {
    display: grid;
    gap: 0.35rem;
  }
  .ordered li {
    display: flex;
    gap: 0.6rem;
    line-height: 1.2;
  }
  .ordered span {
    flex: 1;
    min-width: 0;
  }
  .solution :global(.grid) {
    --cell: min(48px, calc((100vw - 5rem) / 6));
  }
  .good {
    color: var(--right);
  }
  .bad {
    color: var(--wrong);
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
  .fellows {
    display: grid;
    gap: 0.4rem;
    margin-top: 0.75rem;
    min-width: min(16rem, 80vw);
    text-align: left;
  }
  .fellows li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1rem;
    line-height: 1.2;
  }
  .fellows :is(b, i) {
    min-width: 0;
    text-align: right;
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
  .verdict small {
    display: block;
    font-size: 0.95rem;
  }
  .verdict p {
    font-size: 2rem;
    font-weight: 800;
    white-space: nowrap;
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
  /* Side by side on the narrowest phone, to be compared cell by cell. */
  .grids {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
    width: 100%;
    container-type: inline-size;
  }
  .grids figure {
    margin: 0;
  }
  .grids figcaption {
    margin-bottom: 0.3rem;
    font-weight: 650;
    text-align: center;
  }
  .grids :global(.grid) {
    --cell: min(44px, (100cqw - 0.75rem) / 2 / var(--size));
  }
  .grids :global(.cell) {
    font-size: calc(var(--cell) * 0.6);
  }
  dialog {
    border: 0;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    padding: 1.5rem;
    width: min(100% - 2rem, 24rem);
    max-height: calc(100dvh - 2rem);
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
    /* The choices on the right, everything else on the left. */
    .question.climb {
      display: grid;
      grid-template-columns: 1fr 1fr;
      grid-auto-rows: auto;
      align-content: start;
      gap: 0.35rem 0.75rem;
    }
    .climb > :global(.lamps) {
      grid-column: 1 / -1;
    }
    .climb > .choices {
      grid-area: 2 / 2 / span 6;
      grid-template-columns: 1fr;
      align-self: start;
      gap: 0.25rem;
      margin-top: 0;
    }
    .climb > :not(.choices) {
      grid-column-start: 1;
    }
    /* The button takes the sixth place, after the five items. */
    .arrange {
      grid-template: repeat(4, auto) / 1fr 1fr;
      gap: 0.4rem;
    }
    .arrange :global(.order) {
      grid-area: 2 / 1 / -1 / -1;
    }
    /* The direction, when it is a sentence. */
    .arrange > :global(p) {
      grid-area: 1 / 1 / auto / -1;
    }
    .arrange > button {
      grid-area: 4 / 2;
      z-index: 1;
    }
    /* The grid is as high as the screen: everything else goes beside it. */
    main:has(> .question.sudoku > :global(.grid)) {
      grid-template: auto auto 1fr / auto minmax(0, 1fr);
      gap: 0 0.75rem;
    }
    main:has(> .question.sudoku > :global(.grid)) > header {
      grid-area: 1 / 2;
    }
    .question.sudoku:has(> :global(.grid)) {
      display: contents;
    }
    .question.sudoku > :global(.grid) {
      grid-area: 1 / 1 / -1 / 2;
      align-self: center;
    }
    .question.sudoku > .pad {
      grid-area: 3 / 2;
      align-self: start;
      grid-template-columns: repeat(3, 1fr);
      margin-top: 0.4rem;
    }
    .question.sudoku > .pad .erase {
      grid-column: auto;
    }
    .question.sudoku > .pad .main {
      grid-column: auto / span 2;
    }
    .question.sudoku > .ways {
      grid-area: 4 / 2;
    }
    /* So for the other mini-games. */
    main:has(> .question.mini > :global(.play)) {
      grid-template: auto auto 1fr auto / minmax(0, 23rem) minmax(0, 1fr);
      gap: 0 0.75rem;
    }
    main:has(> .question.mini > :global(.play)) > header {
      grid-area: 1 / 2;
    }
    .question.mini:has(> :global(.play)) {
      display: contents;
    }
    .question.mini > :global(.play) {
      grid-area: 1 / 1 / -1 / 2;
      align-self: center;
    }
    .question.mini > .ways {
      grid-area: 4 / 2;
    }
  }
</style>
