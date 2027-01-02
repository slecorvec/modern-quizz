<script lang="ts">
  import type { Options } from '../../../shared/messages.ts'
  import { defaultRules } from '../../../shared/rules.ts'
  import { voted, type Kind } from '../../../shared/types.ts'
  import { i18n, number, share, t } from './i18n.svelte.ts'
  import { publicInfo } from './session.svelte.ts'

  /** What a player could not guess, for the settings of this game only. */
  let { options }: { options: Options } = $props()

  const rules = $derived(publicInfo()?.rules ?? defaultRules)
  /** Those whose questions only come in other rounds included: they keep their own rules. */
  const coming = $derived([...options.kinds, ...(options.guests ?? [])])
  const named = (kinds: Kind[], ...others: string[]) =>
    new Intl.ListFormat(i18n.lang).format([
      ...kinds.filter((kind) => coming.includes(kind)).map((kind) => t('quoted', { text: i18n.names.kinds[kind].name })),
      ...others,
    ])
  const bonus = $derived(share(rules.speedBonus.share))
  const falling = $derived(named(['hints', 'picture']))
  const memory = $derived(named(['chain']))
  const costly = $derived(
    named(['risk', 'truefalse', 'music', 'film', 'witness', 'list', 'pair', 'videogame', 'flags']),
  )
  const ladder = $derived(named(['ladder']))
  /** The rounds that the general rules are about: the ladder has its own. */
  const others = $derived(coming.filter((kind) => kind !== 'ladder'))
  const letters = $derived(named(['letters']))
  /** Those where the best answer of a team is the one of a member. */
  const usual = $derived(others.filter((kind) => kind !== 'letters'))
  /** Where answering fast brings more. */
  const quick = $derived(usual.some((kind) => !['hints', 'picture', 'chain'].includes(kind)))
  /** The ladder has none, and is alone in its game. */
  const acting = $derived(options.actions && others.length > 0)
  /** In teams: one answer by majority, or the best one, lowered by the wrong ones. */
  const majority = $derived(named(options.kinds.filter(voted), ...(options.duels ? [t('ruleVoteDuel')] : [])))
  const best = $derived(!usual.every(voted))
  const penalised: Kind[] = ['risk', 'music', 'film', 'witness', 'list', 'videogame', 'flags']
  const lowered = $derived(named([...penalised, 'hints', 'picture']))
</script>

<div class="rules">
  <h2>{t('rules')}</h2>
  <ul>
    {#if quick || falling}
      <li>
        <b>{t('ruleSpeed')}</b>
        {#if !falling}{t('ruleSpeedMore', { n: bonus })}
        {:else if !quick}{t('ruleSpeedHints')}
        {:else}{t('ruleSpeedExcept', { n: bonus, kinds: falling })}{/if}
        {#if memory}{t('ruleSpeedNone', { kinds: memory })}{/if}
      </li>
    {/if}
    {#if costly}
      <li>
        <b>{t('rulePenalty', { n: rules.penalty })}</b>
        {t('rulePenaltyMore', { kinds: costly })}
      </li>
    {/if}
    {#if letters}
      <li>
        <b>{t('ruleLetters', { kind: letters })}</b>
        {t('ruleLettersMore', rules.kinds.letters.points)}
      </li>
    {/if}
    {#if ladder}<li><b>{t('ruleLadder', { kind: ladder })}</b> {t('ruleLadderMore')}</li>{/if}
    {#if options.games}<li><b>{t('ruleGames')}</b> {t('ruleGamesMore')}</li>{/if}
    {#if options.duels}
      <li><b>{t('ruleDuel')}</b> {t('ruleDuelMore', { n: rules.duel.points })}</li>
    {/if}
    {#if options.star}
      <li><b>{t('ruleStar')}</b> {t('ruleStarMore')}</li>
    {/if}
    {#if options.pot}
      <li><b>{t('rulePot')}</b> {t('rulePotMore', { n: rules.pot.points, most: rules.pot.most })}</li>
    {/if}
    {#if options.tokens}
      <li>
        <b>{t(rules.tokens.count === 1 ? 'ruleTokens1' : 'ruleTokens', { n: rules.tokens.count })}</b>
        {t('ruleTokensMore', { gain: number(rules.tokens.gain) })}
      </li>
    {/if}
    {#if options.lastDouble}<li><b>{t('ruleDouble')}</b> {t('ruleDoubleMore')}</li>{/if}
    {#if options.mixed}
      {#if acting}<li><b>{t('ruleLast')}</b> {t('ruleLastGift')}</li>{/if}
    {:else if options.teams || acting}
      <li><b>{t('ruleLast')}</b> {t(acting ? 'ruleLastFree' : 'ruleLastTheme')}</li>
    {/if}
  </ul>
  {#if options.teams}
    <h3>{t('ruleTeams')}</h3>
    <ul>
      {#if best}<li><b>{t('ruleBest')}</b> {t('ruleBestMore')}</li>{/if}
      {#if lowered}
        <li>
          <b>{t('ruleMates', { n: share(rules.teams.wrongCost) })}</b>
          {t('ruleMatesMore', { kinds: lowered })}
          {#if named(penalised)}{t('ruleAllWrong', { n: rules.penalty })}{/if}
        </li>
      {/if}
      {#if letters}<li><b>{t('ruleLetters', { kind: letters })}</b> {t('ruleLettersTeam')}</li>{/if}
      {#if majority}<li><b>{t('ruleVote')}</b> {t('ruleVoteMore', { kinds: majority })}</li>{/if}
    </ul>
  {/if}
  {#if acting}
    <h3>{t('actionsTitle')}</h3>
    <p>{t('ruleActionsWhen')} {#if options.teams}{t('ruleActionsTeam')}{/if}</p>
    <ul>
      <li><b>{t('double_')}</b> : {t('doubleHelp')}</li>
      <li><b>{t('steal')}</b> : {t('stealHelp', { n: share(rules.actions.stolen) })}</li>
      <li><b>{t('block')}</b> : {t('blockHelp')}</li>
    </ul>
    <p><b>{t('ruleActionsOnce')}</b> {t('ruleActionsFree')}</p>
    <p>{t('ruleStake')}</p>
    {#if options.duels}<p>{t('ruleDuelActions')}</p>{/if}
    {#if ladder}<p>{t('ruleLadderActions', { kind: ladder })}</p>{/if}
  {/if}
</div>

<style>
  .rules,
  ul {
    display: grid;
    gap: 0.5rem;
    text-align: left;
    line-height: 1.3;
  }
  h2 {
    font-size: 1.25rem;
  }
  h3 {
    font-size: 1.05rem;
    margin-top: 0.4rem;
  }
  li {
    padding-left: 0.75rem;
    border-left: 3px solid var(--lamp);
  }
</style>
