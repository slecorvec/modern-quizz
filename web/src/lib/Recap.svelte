<script lang="ts">
  import type { Award, Named, Recap } from '../../../shared/messages.ts'
  import Badge from './Badge.svelte'
  import { number, ordinal, share, t } from './i18n.svelte.ts'
  /** The synthesis of the game, on the main screen. */
  let { recap }: { recap: Recap } = $props()

  function how(award: Award): string {
    switch (award.for) {
      case 'fastest':
        return t('fastestHow', { n: number(award.seconds) })
      case 'accurate':
        return t('accurateHow', { share: share(award.share), n: award.answers })
      case 'streak':
        return t('streakHow', { n: award.count })
      case 'comeback':
        return t('comebackHow', { from: ordinal(award.from), to: ordinal(award.to) })
      case 'action': {
        const { do: kind, team, target, points } = award.action
        return t(`${kind}Done`, { team: team.name, target: target?.name ?? '', n: points })
      }
    }
  }
  const who = (award: Award): Named[] => (award.for === 'action' ? [award.action.team] : award.who)
</script>

{#snippet named({ name, badge }: Named)}
  <span>{#if badge !== null}<Badge {badge} />{/if} {name}</span>
{/snippet}

<ul class="figures">
  <li>
    <b>{recap.questions}</b>
    {t(recap.questions === 1 ? 'figQuestions1' : 'figQuestions')}
  </li>
  <li><b>{recap.answers}</b> {t(recap.answers === 1 ? 'figAnswers1' : 'figAnswers')}</li>
  {#if recap.share !== null}<li><b>{share(recap.share)}</b> {t('figShare')}</li>{/if}
  {#if recap.duels > 0}
    <li><b>{recap.duels}</b> {t(recap.duels === 1 ? 'figDuels1' : 'figDuels')}</li>
  {/if}
</ul>

{#if recap.awards.length + recap.best.length > 0}
  <ul class="awards">
    {#each recap.awards as award (award.for)}
      <li>
        <h3>{t(`award_${award.for}`)}</h3>
        <p class="who">
          {#each who(award) as one (one.name)}{@render named(one)}{/each}
        </p>
        <p class="how">{how(award)}</p>
      </li>
    {/each}
    {#if recap.best.length > 0}
      <li class={{ many: recap.best.length > 1 }}>
        <h3>{t('award_best')}</h3>
        <div>
          {#each recap.best as { team, nicks, right } (team.name)}
            <p class="mate">
              {@render named({ name: nicks.join(', '), badge: team.badge })}
              <small>
                {right === 1 ? t('rightCount1') : t('rightCount', { n: right })}
              </small>
            </p>
          {/each}
        </div>
      </li>
    {/if}
  </ul>
{/if}

{#if recap.hardest && recap.easiest}
  <ul class="questions">
    {#each [['hardest', recap.hardest], ['easiest', recap.easiest]] as const as [title, { text, answer, found, asked }] (title)}
      <li>
        <h3>{t(title)}, {t('foundBy', { n: found, total: asked })}</h3>
        <p>
          {text}
          <b>{typeof answer === 'boolean' ? t(answer ? 'true' : 'false') : answer}</b>
        </p>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .figures {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 2em;
    color: var(--soft);
  }
  .figures b {
    font-size: 1.5em;
    line-height: 1.1;
    color: var(--ink);
  }
  .awards,
  .questions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5em;
  }
  .awards li {
    flex: 1 1 11em;
  }
  .awards .many {
    flex: 2 1 min(100%, 22em);
  }
  .questions li {
    flex: 1 1 min(100%, 22em);
  }
  li {
    min-width: 0;
    line-height: 1.25;
  }
  .awards li,
  .questions li {
    background: var(--sunken);
    border-radius: var(--radius);
    padding: 0.45em 0.8em;
  }
  h3 {
    color: var(--soft);
    font-size: 0.8em;
    font-weight: 650;
    line-height: 1.3;
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.7em;
    font-size: 1.1em;
    font-weight: 800;
  }
  .awards :global(svg) {
    width: 1.2em;
    height: 1.2em;
    vertical-align: -0.25em;
  }
  .how,
  .questions p {
    font-size: 0.85em;
  }
  .mate {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.5em;
  }
  .mate span {
    font-weight: 800;
  }
  .many div {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10em), 1fr));
    gap: 0 0.5em;
  }
  small {
    color: var(--soft);
  }
</style>
