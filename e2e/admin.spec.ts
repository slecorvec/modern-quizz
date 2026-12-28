import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { test as base, expect, type Browser, type Page } from '@playwright/test'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { loadLibrary } from '../server/packs.ts'
import { Store } from '../server/store.ts'
import { mergeRules } from '../shared/rules.ts'
import type { Question } from '../shared/types.ts'
import { join, openGame } from './helpers.ts'

const library = loadLibrary([path(import.meta.dirname, '..', 'packs')]).library
const questions = library.packs.flatMap((pack) => pack.questions['fr'] ?? [])

/** A server for each test: phases that only end on demand, and a review file with one game. */
const test = base.extend<{ kinds: Record<string, object>; baseURL: string }>({
  kinds: [{}, { option: true }],
  baseURL: async ({ browser, kinds }, use) => {
    const folder = mkdtempSync(path(tmpdir(), 'quiz-admin-'))
    const config = readConfig({ ...process.env, DATA_DIR: folder, ADMIN_SECRET: 'e2e secret' })
    config.rules = mergeRules({
      phases: { intro: 60, reading: 0.5, reveal: 60, ranking: 60, themeChoice: 60 },
      kinds,
    })
    const app = await createApp(config, library, new Store(path(folder, 'quiz.sqlite')))
    await use(await app.http.listen({ port: 0, host: '127.0.0.1' }))
    // The server waits for its last connection.
    for (const context of browser.contexts()) await context.close()
    await app.close()
  },
})
const trueFalse = ['Choix du risque', 'Quatre indices']
const risk = ['Vrai ou faux', 'Quatre indices']
const hints = ['Choix du risque', 'Vrai ou faux']

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const asked = (page: Page) => page.locator('h1.question, section.question > h1')
const standings = (host: Page) => host.locator('aside li')
const header = (phone: Page) => phone.getByRole('button', { name: 'Menu' })
const revealed = (page: Page) => page.getByText('La bonne réponse')
const paused = (page: Page) => page.getByRole('heading', { name: 'Pause' })
const secondsLeft = async (page: Page) =>
  parseInt((await page.getByRole('timer').getAttribute('aria-label'))!)

/** Starts the game and goes straight to the first question. */
async function start(host: Page) {
  await button(host, 'Lancer la partie').click()
  await skipIntro(host)
}
async function skipIntro(host: Page) {
  await expect(host.getByText('Manche')).toBeVisible()
  await button(host, 'Suivant').click()
  await expect(asked(host)).toBeVisible()
}
async function current(host: Page): Promise<Question> {
  await expect(asked(host)).toBeVisible()
  const text = await asked(host).textContent()
  const found = questions.filter((question) => question.text === text)
  if (found[0]!.type !== 'hints') return found[0]!
  // Many of them are only "Who am I?".
  const hint = await host.locator('.hints li').first().textContent()
  return found.find((question) => question.type === 'hints' && hint!.endsWith(question.hints[0]!))!
}
/** The last answer brings the reveal at once. */
const sent = (phone: Page) =>
  expect(phone.getByText('Réponse envoyée').or(revealed(phone))).toBeVisible()
async function tap(phone: Page, right: boolean, question: Question) {
  await button(phone, (question.answer === true) === right ? 'Vrai' : 'Faux').click()
  await sent(phone)
}
async function type(phone: Page, text: string) {
  await phone.getByRole('textbox').fill(text)
  await phone.getByRole('button', { name: 'Envoyer' }).click()
  await sent(phone)
}

const players = (host: Page) => host.getByRole('dialog', { name: 'Joueurs' })
const openPlayers = (host: Page) => host.getByRole('button', { name: /^Joueurs/ }).click()
const closePlayers = (host: Page) => button(host, 'Fermer').click()
/** The line of a player in the open dialog. It stays the same one when the ranking changes. */
async function line(host: Page, name: string) {
  const names = players(host).getByRole('textbox')
  const values = () => names.evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value))
  await expect.poll(values).toContain(name)
  const field = (await names.nth((await values()).indexOf(name)).elementHandle())!
  const row = (await field.evaluateHandle((e) => e.closest('li')!)).asElement()!
  const press = async (text: string) => (await row.$(`button:text-is("${text}")`))!.click()
  return { field, press }
}
async function adjust(host: Page, name: string, by: number) {
  await openPlayers(host)
  const { press } = await line(host, name)
  for (let n = Math.abs(by) / 25; n > 0; n--) await press(by > 0 ? '+25' : '−25')
  await closePlayers(host)
}
async function stop(host: Page) {
  await button(host, 'Arrêter').click()
  await button(host, 'Oui').click()
  await expect(host.locator('.podium')).toBeVisible()
}
async function signIn(browser: Browser) {
  const page = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await page.goto('/admin')
  await page.getByLabel('Mot de passe du serveur').fill('e2e secret')
  await button(page, 'Entrer').click()
  return page
}
async function review(host: Page) {
  await host.goto('/admin')
  const download = host.waitForEvent('download')
  await button(host, 'Télécharger les questions à revoir').click()
  return readFileSync(await (await download).path(), 'utf8')
}

// --- Admin controls ------------------------------------------------------------------------

test('[ADMIN-01] a pause hides the question and stops the timer', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, risk)
  const ana = await join(browser, 'fr', code, 'Ana')
  await start(host)
  const { text } = await current(host)
  await expect.poll(() => secondsLeft(host)).toBeLessThan(25)

  const before = await secondsLeft(host)
  await button(host, 'Pause').click()
  for (const page of [host, ana]) {
    await expect(paused(page)).toBeVisible()
    await expect(page.getByText(text)).toBeHidden()
    await expect(page.getByRole('timer')).toBeHidden()
  }
  const answers = ana.locator('section').getByRole('button')
  await expect(answers).toHaveCount(0)
  await ana.reload()
  await expect(paused(ana)).toBeVisible()
  await expect(answers).toHaveCount(0)

  const resumed = Date.now()
  await button(host, 'Reprendre').click()
  for (const n of [3, 2, 1]) {
    await expect(host.locator('.huge')).toHaveText(String(n))
    await expect(ana.getByRole('heading', { name: `Reprise dans ${n}` })).toBeVisible()
    await expect(ana.getByText(text)).toBeHidden()
  }
  await expect(asked(host)).toHaveText(text)
  expect(Date.now() - resumed).toBeGreaterThan(2800)
  for (const page of [host, ana]) {
    await expect(asked(page)).toHaveText(text)
    const after = await secondsLeft(page)
    expect(after).toBeLessThanOrEqual(before)
    expect(after).toBeGreaterThanOrEqual(before - 2)
  }
  await expect(button(ana, 'Passer')).toBeEnabled()
})

test.describe(() => {
  test.use({ kinds: { truefalse: { questions: 1, limit: 60 } } })
  test('[ADMIN-04] next ends each phase at once', async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 2, trueFalse)
    const ana = await join(browser, 'fr', code, 'Ana')
    const next = button(host, 'Suivant')
    await button(host, 'Lancer la partie').click()
    for (const page of [host, ana]) {
      await expect(page.getByRole('heading', { name: 'Vrai ou faux' })).toBeVisible()
    }
    await next.click()
    await expect(asked(host)).toBeVisible()
    await expect(button(ana, 'Passer')).toBeEnabled()
    await next.click()
    for (const page of [host, ana]) await expect(revealed(page)).toBeVisible()
    await next.click()
    await expect(host.getByText('Prochaine manche')).toBeVisible()
    await expect(ana.getByText('0 points')).toBeVisible()
    await next.click()
    await expect(host.getByText('Manche 2/2')).toBeVisible()
    for (const page of [host, ana]) {
      await expect(page.getByRole('heading', { name: 'Vrai ou faux' })).toBeVisible()
    }
  })
})

test.describe(() => {
  test.use({ kinds: { truefalse: { questions: 3, limit: 60 } } })

  test('[ADMIN-05] a skipped question changes no score', async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, trueFalse)
    const ana = await join(browser, 'fr', code, 'Ana')
    const bob = await join(browser, 'fr', code, 'Bob')
    await join(browser, 'fr', code, 'Cleo')
    await start(host)
    await adjust(host, 'Ana', 50)
    await adjust(host, 'Bob', 100)
    const scores = ['1 Bob 100', '2 Ana 50', '3 Cleo 0']
    await expect(standings(host)).toHaveText(scores)

    const skipped = await current(host)
    await tap(ana, true, skipped)
    await tap(bob, false, skipped)
    await expect(host.getByText('2/3 réponses')).toBeVisible()
    await button(host, 'Annuler la question').click()
    await expect(host.getByText('Question 2/3')).toBeVisible()
    await expect(asked(host)).not.toHaveText(skipped.text)
    await expect(standings(host)).toHaveText(scores)
    await expect(header(ana)).toHaveText(/Ana\s*50 pts\s*2e/)
    await expect(header(bob)).toHaveText(/Bob\s*100 pts\s*1er/)
    await expect(button(ana, 'Passer')).toBeEnabled()
  })

  test('[CLAIM-01] the previous question is flagged, with a reason', async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, trueFalse)
    const ana = await join(browser, 'fr', code, 'Ana')
    await start(host)
    await button(ana, 'Passer').click()
    await expect(revealed(host)).toBeVisible()
    await button(host, 'Suivant').click()
    await expect(host.getByText('Question 2/3')).toBeVisible()
    const second = await current(host)
    await button(ana, 'Passer').click()
    await expect(revealed(host)).toBeVisible()
    await button(host, 'Suivant').click()
    await expect(host.getByText('Question 3/3')).toBeVisible()
    const third = await current(host)

    const flag = host.getByRole('button', { name: 'Signaler la question précédente' })
    await expect(flag).toHaveAccessibleName(new RegExp(RegExp.escape(second.text)))
    await flag.click()
    await button(host, 'Ambiguë').click()
    await expect(flag).toContainText('Signalée')
    await expect(button(host, 'Ambiguë')).toBeHidden()

    await expect(asked(host)).toHaveText(third.text)
    await tap(ana, true, third)
    await expect(revealed(host)).toBeVisible()
    const { flags } = JSON.parse(await review(host))
    const flagged = flags.map(({ question }: { question: string }) => question)
    expect([...new Set(flagged)]).toEqual([second.key])
    expect(flags.at(-1).reason).toBe('ambiguous')
  })
})

test('[ADMIN-06] a score is adjusted, never below zero', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  await join(browser, 'fr', code, 'Bob')
  await start(host)
  await adjust(host, 'Bob', 25)
  await expect(standings(host)).toHaveText(['1 Bob 25', '2 Ana 0'])
  await expect(header(ana)).toHaveText(/Ana\s*0 pts\s*2e/)
  await adjust(host, 'Ana', 50)
  await expect(standings(host)).toHaveText(['1 Ana 50', '2 Bob 25'])
  await expect(header(ana)).toHaveText(/Ana\s*50 pts\s*1er/)
  await adjust(host, 'Ana', -1000)
  await expect(standings(host)).toHaveText(['1 Bob 25', '2 Ana 0'])
  await expect(header(ana)).toHaveText(/Ana\s*0 pts\s*2e/)
})

test('[ADMIN-07] a player is renamed, not with a taken nickname', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await start(host)
  await adjust(host, 'Ana', 50)

  await openPlayers(host)
  const { field } = await line(host, 'Ana')
  await field.fill('Zoé')
  await field.press('Enter')
  await expect(standings(host)).toHaveText(['1 Zoé 50', '2 Bob 0'])
  await expect(header(ana)).toHaveText(/Zoé\s*50 pts\s*1er/)

  await field.fill('bób')
  await field.press('Enter')
  await expect(players(host).getByText('Ce pseudo est déjà pris.')).toBeVisible()
  await expect(standings(host)).toHaveText(['1 Zoé 50', '2 Bob 0'])
  await expect(header(ana)).toHaveText(/Zoé\s*50 pts\s*1er/)
  await closePlayers(host)

  await stop(host)
  await expect(host.locator('.podium')).toContainText('Zoé')
  for (const phone of [ana, bob]) {
    await expect(phone.getByRole('listitem')).toHaveText(['1 Zoé 50', '2 Bob 0'])
    await expect(phone.getByText('Ana', { exact: true })).toHaveCount(0)
  }
})

test('[ADMIN-08] a removed player can come back, from zero', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  await join(browser, 'fr', code, 'Bob')
  await start(host)
  await adjust(host, 'Ana', 50)
  await openPlayers(host)
  await (await line(host, 'Ana')).press('Retirer')
  await closePlayers(host)
  await expect(standings(host)).toHaveText(['1 Bob 0'])
  await expect(header(ana)).toBeHidden()
  await expect(asked(ana)).toBeHidden()
  await expect(ana.getByText('Tu as été retiré de la partie.')).toBeVisible()

  await ana.goto((await host.locator('.qr').getByRole('img').getAttribute('aria-label'))!)
  await ana.getByLabel('Ton pseudo').fill('Ana')
  await button(ana, 'Jouer').click()
  await expect(header(ana)).toHaveText(/Ana\s*0 pts\s*2e/)
  await expect(standings(host)).toHaveText(['1 Bob 0', '2 Ana 0'])
})

test('[ADMIN-09] stop asks for a confirmation', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, risk)
  const ana = await join(browser, 'fr', code, 'Ana')
  await start(host)
  await adjust(host, 'Ana', 25)
  const { text } = await current(host)
  await button(host, 'Arrêter').click()
  await expect(host.getByRole('dialog')).toBeVisible()
  await button(host, 'Non').click()
  await expect(host.getByRole('dialog')).toBeHidden()
  for (const page of [host, ana]) {
    await expect(asked(page)).toHaveText(text)
    await expect(page.getByRole('timer')).toBeVisible()
  }
  await expect(standings(host)).toHaveText(['1 Ana 25'])

  await stop(host)
  await expect(host.locator('.podium')).toContainText('Ana')
  await expect(ana.getByRole('heading', { name: 'Tu finis 1er' })).toBeVisible()
})

test.describe(() => {
  test.use({ kinds: { truefalse: { questions: 3, limit: 60 } } })
  test('[ADMIN-10] the sound: on the main screen only, once switched on', async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, trueFalse)
    const ana = await join(browser, 'fr', code, 'Ana')
    for (const page of [host, ana]) {
      await page.addInitScript(() => {
        const count = () => (document.documentElement.dataset['sounds'] += '!')
        const { start } = AudioScheduledSourceNode.prototype
        AudioScheduledSourceNode.prototype.start = function (...args) {
          count()
          return start.apply(this, args)
        }
        HTMLMediaElement.prototype.play = async () => void count()
      })
      await page.reload()
    }
    const sounds = (page: Page) =>
      page.evaluate(() => document.documentElement.dataset['sounds']?.match(/!/g)?.length ?? 0)
    const question = async () => {
      await button(ana, 'Passer').click()
      await expect(revealed(host)).toBeVisible()
      await button(host, 'Suivant').click()
      await expect(button(ana, 'Passer')).toBeEnabled()
    }
    const sound = host.getByRole('button', { name: /^Son / })
    await expect(sound).toHaveText('Son coupé')
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    await start(host)
    await question()
    expect(await sounds(host)).toBe(0)

    await sound.click()
    await expect(sound).toHaveText('Son activé')
    await expect(sound).toHaveAttribute('aria-pressed', 'true')
    const first = await sounds(host)
    await question()
    await expect.poll(() => sounds(host)).toBeGreaterThan(first)

    await sound.click()
    await expect(sound).toHaveText('Son coupé')
    await expect(sound).toHaveAttribute('aria-pressed', 'false')
    const last = await sounds(host)
    await button(ana, 'Passer').click()
    await expect(revealed(host)).toBeVisible()
    await stop(host)
    expect(await sounds(host)).toBe(last)
    expect(await sounds(ana)).toBe(0)
  })
})

test('[ADMIN-11] a second main screen, with the secret', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, risk)
  const ana = await join(browser, 'fr', code, 'Ana')
  await start(host)
  const { text } = await current(host)
  await button(host, 'Son coupé').click()

  const stranger = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await stranger.goto(`/host/${code}`)
  await expect(stranger.getByText('Reconnecte-toi avec le mot de passe du serveur.')).toBeVisible()
  await expect(button(stranger, 'Pause')).toBeHidden()

  const second = await signIn(browser)
  await second.getByRole('listitem').filter({ hasText: code }).getByRole('link').click()
  await expect(asked(second)).toHaveText(text)
  await expect(button(second, 'Son coupé')).toBeVisible()
  await expect(button(host, 'Son activé')).toBeVisible()
  await button(second, 'Pause').click()
  for (const page of [host, second, ana]) {
    await expect(paused(page)).toBeVisible()
    await expect(page.getByText(text)).toBeHidden()
  }
  await expect(button(second, 'Son coupé')).toBeVisible()
  await button(second, 'Son coupé').click()
  await expect(button(second, 'Son activé')).toBeVisible()
})

test('[ADMIN-12] closing the game from the podium', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  await start(host)
  await stop(host)
  await expect(ana.getByRole('heading', { name: 'Tu finis 1er' })).toBeVisible()
  await expect(ana.getByText('La partie est terminée.')).toBeHidden()
  await button(host, 'Fermer la partie').click()
  await button(host, 'Oui').click()
  await expect(ana.getByText('La partie est terminée.')).toBeVisible()

  const late = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await late.goto(`/${code}`)
  await expect(late.getByText('Aucune partie avec ce code.')).toBeVisible()
  await expect(late.getByLabel('Ton pseudo')).toBeHidden()
})

// --- Flags and "I was right" ---------------------------------------------------------------

test('[CLAIM-03] a refused answer is accepted in one tap', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, hints)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await start(host)
  await adjust(host, 'Bob', 50)
  await type(ana, 'xyzzy')
  await button(bob, 'Passer').click()
  await expect(ana.getByRole('heading', { name: 'Raté' })).toBeVisible()
  await expect(standings(host)).toHaveText(['1 Bob 50', '2 Ana 0'])
  await expect(button(bob, 'J’avais raison')).toBeHidden()
  await button(ana, 'J’avais raison').click()
  await expect(ana.getByText('Demande envoyée')).toBeVisible()

  await expect(host.getByRole('button', { name: /^Joueurs/ })).toHaveText(/Joueurs\s*1/)
  await openPlayers(host)
  const request = players(host).getByRole('listitem').filter({ hasText: 'xyzzy' })
  await expect(request).toContainText('Ana')
  await button(host, 'Accepter').click()
  await expect(request).toBeHidden()
  // The first hint is worth 100 points.
  await expect(standings(host)).toHaveText(['1 Ana 100', '2 Bob 50'])
  await expect(header(ana)).toHaveText(/Ana\s*100 pts\s*1er/)
  await expect(header(bob)).toHaveText(/Bob\s*50 pts\s*2e/)
})

test.describe(() => {
  test.use({ kinds: { hints: { questions: 2 } } })
  test('[CLAIM-09] the review file, without any nickname', async ({ browser }) => {
    const from = Date.now()
    const { host, code } = await openGame(browser, 'fr', 1, hints)
    const ana = await join(browser, 'fr', code, 'Zorglub')
    const bob = await join(browser, 'fr', code, 'Quetzalcoatl')
    await start(host)
    const first = await current(host)
    await type(ana, String(first.answer))
    await type(bob, 'xyzzy')
    await host.getByRole('button', { name: 'Signaler la question précédente' }).click()
    await button(host, 'Mal écrite').click()
    await button(host, 'Suivant').click()
    await expect(host.getByText('Question 2/2')).toBeVisible()
    const second = await current(host)
    await type(ana, 'plugh')
    await type(bob, String(second.answer))
    await button(ana, 'J’avais raison').click()
    await openPlayers(host)
    await button(host, 'Accepter').click()
    await closePlayers(host)
    await button(host, 'Suivant').click()
    await expect(host.locator('.podium')).toBeVisible()

    const file = await review(host)
    const { flags, accepted, stats } = JSON.parse(file)
    const dated = { at: expect.any(Number) }
    expect(first.key).toMatch(/^(general-knowledge|openquizzdb|video-games)\/./)
    expect(flags.at(-1)).toEqual({ question: first.key, reason: 'wording', ...dated })
    expect(flags.at(-1).at).toBeGreaterThanOrEqual(from)
    expect(flags.at(-1).at).toBeLessThanOrEqual(Date.now())
    expect(accepted).toEqual([{ question: second.key, text: 'plugh', ...dated }])
    expect(stats).toHaveLength(2)
    expect(stats).toContainEqual({ question: first.key, answered: 2, right: 1 })
    expect(stats).toContainEqual(expect.objectContaining({ question: second.key, answered: 2 }))
    expect(file).not.toMatch(/Zorglub|Quetzalcoatl/i)
  })
})

// --- Leaving and coming back ---------------------------------------------------------------

test('[BACK-01] a page reloaded before and after answering', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, risk)
  const ana = await join(browser, 'fr', code, 'Ana')
  await join(browser, 'fr', code, 'Bob')
  await start(host)
  await adjust(host, 'Ana', 50)
  await button(ana, '2 choix 50').click()
  await expect(ana.locator('.choice')).toHaveCount(2)
  await expect.poll(() => secondsLeft(ana)).toBeLessThan(23)

  const { text } = await current(host)
  await ana.reload()
  await expect(header(ana)).toHaveText(/Ana\s*50 pts\s*1er/)
  await expect(asked(ana)).toHaveText(text)
  expect(await secondsLeft(ana)).toBeLessThan(23)
  // The choice of risk is final.
  await expect(ana.locator('.choice')).toHaveCount(2)
  await expect(button(ana, '4 choix 100')).toBeHidden()

  const choice = ana.locator('.choice').first()
  const answer = (await choice.textContent())!.trim().slice(1).trim()
  await choice.click()
  await expect(ana.getByText('Réponse envoyée')).toBeVisible()
  await expect(host.getByText('1/2 réponses')).toBeVisible()
  await ana.reload()
  await expect(header(ana)).toHaveText(/Ana\s*50 pts\s*1er/)
  await expect(ana.getByText('Réponse envoyée')).toBeVisible()
  await expect(ana.locator('section').getByRole('button')).toHaveCount(0)
  await expect(ana.locator('section')).toContainText(answer)
})

test('[BACK-03] the recovery code moves the player to another phone', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await ana.getByLabel('Nom de l’équipe').fill('Les Rouges')
  await button(ana, 'Créer l’équipe').click()
  await bob.getByRole('button', { name: 'Rejoindre Les Rouges' }).click()
  await expect(bob.getByText('Ana, Bob')).toBeVisible()
  await start(host)
  await adjust(host, 'Les Rouges', 50)
  await expect(header(ana)).toHaveText(/Les Rouges\s*50 pts\s*1er/)
  await header(ana).click()
  const menu = (phone: Page) => phone.getByRole('dialog', { name: 'Menu' })
  const recovery = (await menu(ana).locator('.recovery b').textContent())!

  const other = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await other.goto(`/${code}`)
  await button(other, 'J’ai un code de secours').click()
  await other.getByLabel('Code de secours').fill(recovery)
  await button(other, 'Reprendre ma place').click()
  await expect(header(other)).toHaveText(/Les Rouges\s*50 pts\s*1er/)
  await header(other).click()
  await expect(menu(other).getByRole('heading', { name: 'Ana', exact: true })).toBeVisible()
  await expect(host.getByText('2 joueurs')).toBeVisible()
})
