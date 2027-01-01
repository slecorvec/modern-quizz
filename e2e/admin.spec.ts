import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'
import { createApp } from '../server/app.ts'
import { readConfig } from '../server/config.ts'
import { Store } from '../server/store.ts'
import { mergeRules } from '../shared/rules.ts'
import { distinctLibrary, join, openGame } from './helpers.ts'

const library = distinctLibrary()
type Asked = (typeof questions)[number]
const questions = library.packs
  .flatMap((pack) => pack.questions['fr'] ?? [])
  .filter((question) => 'answer' in question)

/** A server for each test: phases that only end on demand, and a review file with one game. */
const test = base.extend<{ kinds: Record<string, object>; folder: string; baseURL: string }>({
  kinds: [{}, { option: true }],
  folder: async ({}, use) => use(mkdtempSync(path(tmpdir(), 'quiz-admin-'))),
  baseURL: async ({ browser, kinds, folder }, use) => {
    const config = readConfig({ ...process.env, DATA_DIR: folder })
    config.rules = mergeRules({
      phases: { plan: 0, intro: 60, reading: 0.5, reveal: 60, ranking: 60, themeChoice: 60 },
      kinds,
    })
    const app = await createApp(config, library, new Store(path(folder, 'quiz.sqlite')))
    await use(await app.http.listen({ port: 0, host: '127.0.0.1' }))
    // The server waits for its last connection.
    for (const context of browser.contexts()) await context.close()
    await app.close()
  },
})
const trueFalse = ['Tout le monde veut prendre sa place', 'Questions pour un champion']
const risk = ['Vrai ou faux', 'Questions pour un champion']
const hints = ['Tout le monde veut prendre sa place', 'Vrai ou faux']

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
async function current(host: Page): Promise<Asked> {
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
async function tap(phone: Page, right: boolean, question: Asked) {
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
/** The command of docs/install.md. */
const review = (folder: string) => {
  const env = { ...process.env, DATA_DIR: folder }
  const root = path(import.meta.dirname, '..')
  return execFileSync(process.execPath, ['server/review.ts'], { cwd: root, env, encoding: 'utf8' })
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

  test('[CLAIM-01] the previous question is flagged, in one tap', async ({ browser, folder }) => {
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
    await expect(flag).toHaveText(/^\s*✓ Signalée\s*$/)
    const buttons = await host.getByRole('button').count()
    await flag.click()
    await expect(flag).toHaveText(/^\s*✓ Signalée\s*$/)
    await expect(host.getByRole('button')).toHaveCount(buttons)
    await expect(host.getByText(/Pourquoi|Ambiguë/)).toHaveCount(0)

    await expect(asked(host)).toHaveText(third.text)
    await tap(ana, true, third)
    await expect(revealed(host)).toBeVisible()
    const { flags } = JSON.parse(review(folder))
    expect(flags).toMatchObject([{ question: second.key, reason: null }])
    expect(flags).toHaveLength(1)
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

interface Heard {
  shown: string
  timbre: string
  pitch: number
}
/** Notes what a screen shows each time it plays a sound, and what the sound is like. */
function listen() {
  const heard: Heard[] = []
  Object.assign(window, { heard })
  const note = (timbre: string, pitch = 0) => {
    const shows = (selector: string) => document.querySelector(selector) !== null
    const seconds = document.querySelector('[role=timer]')?.getAttribute('aria-label')
    const shown = shows('.podium') ? 'podium' : shows('.solution') ? 'reveal' : (seconds ?? 'other')
    heard.push({ shown, timbre, pitch })
  }
  const { start } = AudioScheduledSourceNode.prototype
  AudioScheduledSourceNode.prototype.start = function (...args) {
    if (this instanceof OscillatorNode) note(this.type, this.frequency.value)
    else note('other')
    return start.apply(this, args)
  }
  HTMLMediaElement.prototype.play = async () => note('file')
}
const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { heard: Heard[] }).heard.splice(0))
const sound = (page: Page) => page.getByRole('button', { name: /^Son / })

test.describe(() => {
  test.use({ kinds: { truefalse: { questions: 1, limit: 8 } } })
  test('[ADMIN-10] the sound: on by default, on the main screen only', async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, trueFalse)
    const ana = await join(browser, 'fr', code, 'Ana', (page) => page.addInitScript(listen))
    await host.context().addInitScript(listen)
    await host.evaluate(listen)
    await expect(sound(host)).toHaveText('Son activé')
    await expect(sound(host)).toHaveAttribute('aria-pressed', 'true')
    const muted = await host.context().newPage()
    await muted.goto(`/host/${code}`)
    await expect(sound(muted)).toHaveText('Son coupé')
    await sound(muted).click()
    await expect(sound(muted)).toHaveText('Son activé')
    await sound(muted).click()
    await expect(sound(muted)).toHaveText('Son coupé')
    await expect(sound(muted)).toHaveAttribute('aria-pressed', 'false')
    await heard(muted)

    await start(host)
    await expect(revealed(host)).toBeVisible({ timeout: 12_000 })
    await button(host, 'Suivant').click()
    for (const page of [host, muted]) await expect(page.locator('.podium')).toBeVisible()
    await expect(ana.getByRole('heading', { name: 'Tu finis 1er' })).toBeVisible()
    // The intro, of 60 s, is another case.
    const sounds = (await heard(host)).filter(({ shown }) => !(parseInt(shown) > 8))
    const shown = sounds.map(({ shown }) => shown)
    const seconds = ['8 s', '7 s', '6 s', '5 s', '4 s', '3 s', '2 s', '1 s']
    // "Time's up" is told by its notes: a slow screen may already show the reveal when it rings.
    const last = shown.lastIndexOf('1 s')
    expect(sounds.slice(last + 1, last + 5).map(({ pitch }) => Math.round(pitch))).toEqual([392, 311, 262, 196])
    const end = (text: string) => text === '0 s' || text === 'other'
    expect([...new Set(shown)].filter((text) => !end(text))).toEqual([...seconds, 'reveal', 'podium'])
    // The tune of the opening is over after one second.
    const clock = sounds.filter(({ shown, timbre }) => timbre === 'triangle' && parseInt(shown) < 8)
    const pitches = clock.filter(({ shown }) => !end(shown)).map(({ pitch }) => pitch)
    expect(pitches.length).toBeGreaterThan(9)
    for (const first of [0, 1]) {
      // Tick, then tock.
      const own = pitches.filter((_, i) => i % 2 === first)
      expect(own).toEqual([...new Set(own)].sort((a, b) => a - b))
    }
    expect(await heard(muted)).toEqual([])
    expect(await heard(ana)).toEqual([])
  })
})

test('[ADMIN-18] a countdown for the question, another one between two', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 2, risk)
  await host.context().addInitScript(listen)
  await host.reload()
  await join(browser, 'fr', code, 'Ana')
  /** The timbre of what is heard for a while, once the tune of the phase is over. */
  const timbre = async () => {
    await host.waitForTimeout(700)
    await heard(host)
    await host.waitForTimeout(2300)
    return [...new Set((await heard(host)).map(({ timbre }) => timbre))]
  }
  await button(host, 'Lancer la partie').click()
  await expect(host.getByText('Manche 1/2')).toBeVisible()
  const between = await timbre()
  expect(between).toHaveLength(1)
  await button(host, 'Suivant').click()
  await expect(asked(host)).toBeVisible()
  await expect(host.getByRole('timer')).toBeVisible()
  const question = await timbre()
  expect(question.length).toBeGreaterThan(0)
  expect(question).not.toContain(between[0])

  const silent = async () => {
    await button(host, 'Pause').click()
    await expect(paused(host)).toBeVisible()
    expect(await timbre()).toEqual([])
    await button(host, 'Reprendre').click()
    await expect(host.getByRole('timer')).toBeVisible()
  }
  await silent()
  await button(host, 'Suivant').click()
  await expect(revealed(host)).toBeVisible()
  expect(await timbre()).toEqual(between)
  await silent()
  for (let n = 2; n <= 8; n++) {
    await button(host, 'Suivant').click()
    await expect(host.getByText(`Question ${n}/8`)).toBeVisible()
    await expect(host.getByRole('timer')).toBeVisible()
    await button(host, 'Suivant').click()
    await expect(revealed(host)).toBeVisible()
  }
  await button(host, 'Suivant').click()
  await expect(host.getByText('Prochaine manche')).toBeVisible()
  expect(await timbre()).toEqual(between)
})

test.describe(() => {
  test.use({ kinds: { truefalse: { questions: 3, limit: 5 } } })
  test('[SOUND-04] the jingles of the opening, of the end and of the intermission', async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, trueFalse)
    const ana = await join(browser, 'fr', code, 'Ana')
    await host.evaluate(listen)
    /** Which tunes have started: by their first note, that no countdown plays. */
    const first = { 523: 'phones', 392: 'end', 784: 'intermission' } as const
    const tunes = async () => {
      const found: string[] = []
      for (const { timbre, pitch } of await heard(host)) {
        const name = first[Math.round(pitch) as keyof typeof first]
        const wave = name === 'intermission' ? 'custom' : 'triangle'
        // The jingle of the opening plays its first note twice.
        if (name && timbre === wave && found.at(-1) !== name) found.push(name)
      }
      return found
    }
    const opens = async (question: number) => {
      await expect(host.getByText(`Question ${question}/3`)).toBeVisible()
      await expect(button(ana, 'Passer')).toBeEnabled()
      await host.waitForTimeout(300)
    }
    await button(host, 'Lancer la partie').click()
    await expect(host.getByText('Manche')).toBeVisible()
    await tunes()
    await button(host, 'Suivant').click()
    await opens(1)
    expect(await tunes()).toEqual(['phones'])
    await expect(revealed(host)).toBeVisible({ timeout: 10_000 })
    expect(await tunes()).toEqual(['end', 'intermission'])

    await button(host, 'Suivant').click()
    await opens(2)
    await button(ana, 'Passer').click()
    await expect(revealed(host)).toBeVisible()
    expect(await tunes()).toEqual(['phones', 'intermission'])

    await button(host, 'Suivant').click()
    await opens(3)
    await button(host, 'Pause').click()
    await expect(paused(host)).toBeVisible()
    expect(await tunes()).toEqual(['phones'])
    await button(host, 'Reprendre').click()
    await expect(button(ana, 'Passer')).toBeEnabled({ timeout: 10_000 })
    await host.waitForTimeout(300)
    expect(await tunes()).toEqual(['phones'])
    await button(ana, 'Passer').click()
    await expect(revealed(host)).toBeVisible()
    expect(await tunes()).toEqual(['intermission'])
  })
})

test('[SOUND-05] the sound tried in the lobby, and its volume', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, trueFalse)
  const ana = await join(browser, 'fr', code, 'Ana')
  /** The level of what goes to the speakers. */
  const measure = () => {
    const { connect } = AudioNode.prototype
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) Object.assign(window, { master: this })
      return Reflect.apply(connect, this, args) as AudioNode
    } as typeof connect
  }
  await host.context().addInitScript(measure)
  await host.context().addInitScript(listen)
  await host.reload()
  const level = () => host.evaluate(() => (window as unknown as { master: GainNode }).master.gain.value)
  const volume = host.getByRole('slider', { name: 'Volume' })
  const tries = host.getByRole('button', { name: /Tester le son/ })
  await sound(host).click()
  if ((await sound(host).innerText()) !== 'Son coupé') await sound(host).click()
  await expect(sound(host)).toHaveText('Son coupé')
  await heard(host)

  await tries.click()
  await expect(sound(host)).toHaveText('Son activé')
  await expect.poll(level).toBe(1)
  await host.waitForTimeout(500)
  const notes = await heard(host)
  const pitches = notes.map(({ pitch }) => Math.round(pitch))
  expect(pitches[0]).toBe(523)
  // That of the reveal, with its own bell.
  expect(notes.some(({ timbre, pitch }) => timbre === 'custom' && Math.round(pitch) === 784)).toBe(true)
  // A second tap does not play it twice at once.
  await tries.click()
  await host.waitForTimeout(300)
  expect(await heard(host)).toEqual([])

  await volume.fill('0.25')
  await expect.poll(level).toBeCloseTo(0.25)
  await host.reload()
  await expect(volume).toHaveValue('0.25')
  await start(host)
  await expect.poll(level).toBeCloseTo(0.25)
  await expect(button(ana, 'Passer')).toBeEnabled()
  await expect(tries).toHaveCount(0)
  await volume.fill('0.5')
  await expect.poll(level).toBeCloseTo(0.5)
  // The arrows are for the slider, the space bar still for the pause.
  await volume.click()
  await host.keyboard.press('Space')
  await expect(paused(host)).toBeVisible()
})

test('[ADMIN-19] a browser that plays nothing before a click', async ({
  browser: usual,
  baseURL,
  launchOptions,
}) => {
  const browser = await usual.browserType().launch({
    ...launchOptions,
    args: ['--autoplay-policy=document-user-activation-required'],
  })
  const context = await browser.newContext({ locale: 'fr-FR', baseURL })
  let page = await context.newPage()
  await page.goto('/new')
  await button(page, 'Créer la partie').click()
  await page.waitForURL(/\/host\//)
  const address = page.url()
  for (const target of ['the button', 'elsewhere', 'the space bar']) {
    // Nobody has clicked in a new tab yet.
    await page.close()
    page = await context.newPage()
    await page.goto(address)
    await expect(sound(page)).toHaveText('Son : clique ici')
    if (target === 'the button') await sound(page).click()
    else if (target === 'elsewhere') await page.locator('main').click()
    else await sound(page).press(' ', { delay: 300 })
    await expect(sound(page)).toHaveText('Son activé')
  }
  // Tabs that are still silent take the sound from no other.
  await page.reload()
  const third = await context.newPage()
  await third.goto(address)
  for (const tab of [page, third]) await expect(sound(tab)).toHaveText('Son : clique ici')
  const second = await context.newPage()
  await second.goto(address)
  await expect(sound(second)).toHaveText('Son : clique ici')
  await sound(second).click()
  await expect(sound(second)).toHaveText('Son activé')
  // One of them gives way once woken, unless its own button was used.
  await page.locator('main').click()
  await expect(sound(page)).toHaveText('Son coupé')
  await sound(third).click()
  await expect(sound(third)).toHaveText('Son activé')
  await expect(sound(second)).toHaveText('Son activé')
  await browser.close()
})

test('[ADMIN-11] the main screen in a second tab', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, risk)
  const ana = await join(browser, 'fr', code, 'Ana')
  await start(host)
  const { text } = await current(host)

  const second = await host.context().newPage()
  await second.goto(`/host/${code}`)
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
  await expect(button(host, 'Son activé')).toBeVisible()

  // A third one takes the sound from neither.
  const third = await host.context().newPage()
  await third.goto(`/host/${code}`)
  await expect(button(third, 'Son coupé')).toBeVisible()
  for (const page of [host, second]) await expect(button(page, 'Son activé')).toBeVisible()
})

for (const focus of ['nothing', 'the button Next, just clicked', 'a dialog, just closed']) {
  test(`[ADMIN-15] the space bar pauses and resumes, with the focus on ${focus}`, async ({
    browser,
  }) => {
    const { host, code } = await openGame(browser, 'fr', 1, risk)
    const ana = await join(browser, 'fr', code, 'Ana')
    await start(host)
    const { text } = await current(host)
    await expect(button(ana, 'Passer')).toBeEnabled()
    if (focus === 'nothing') await asked(host).click()
    if (focus === 'a dialog, just closed') {
      await button(host, 'Joueurs').click()
      await host.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click()
    }

    await host.keyboard.press('Space')
    for (const page of [host, ana]) {
      await expect(paused(page)).toBeVisible()
      await expect(page.getByText(text)).toBeHidden()
    }
    await host.keyboard.press('Space')
    // A third press while it is about to resume.
    await expect(ana.getByRole('heading', { name: /Reprise/ })).toBeVisible()
    await expect(button(host, 'Pause')).toBeVisible()
    await host.keyboard.press('Space')
    // The title is the same during the countdown, not the button.
    await expect(button(host, 'Reprendre')).toBeVisible()
    for (const page of [host, ana]) await expect(paused(page)).toBeVisible()
    await host.keyboard.press('Space')
    for (const page of [host, ana]) await expect(asked(page)).toHaveText(text)
    await expect(button(ana, 'Passer')).toBeEnabled()
  })
}

test('[ADMIN-14] another browser cannot take the game over', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, risk)
  const ana = await join(browser, 'fr', code, 'Ana')
  await start(host)
  const { text } = await current(host)
  // A newcomer, a player, then the admin of another game.
  const newcomer = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  const player = await ana.context().newPage()
  const { host: other } = await openGame(browser, 'fr', 1)
  for (const page of [newcomer, player, other]) {
    await page.goto(`/host/${code}`)
    await expect(page.getByText(/Cette partie a été créée dans un autre navigateur/)).toBeVisible()
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(page.getByText(text)).toBeHidden()
    await expect(page.getByText('Ana')).toBeHidden()
  }
  await expect(asked(host)).toHaveText(text)
  await expect(asked(ana)).toHaveText(text)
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

// --- Flags ---------------------------------------------------------------------------------

test('[CLAIM-15] each player flags the question on their phone', async ({ browser, folder }) => {
  const { host, code } = await openGame(browser, 'fr', 1, hints)
  const ana = await join(browser, 'fr', code, 'Zorglub')
  const bob = await join(browser, 'fr', code, 'Quetzalcoatl')
  await start(host)
  const { key, answer } = await current(host)
  const flag = (phone: Page) => phone.getByRole('button', { name: /Signaler|Signalée/ })
  await expect(button(ana, 'Passer')).toBeEnabled()
  await expect(flag(ana)).toHaveCount(0)
  await type(ana, String(answer))
  await type(bob, 'xyzzy')
  await expect(revealed(host)).toBeVisible()
  const scores = await standings(host).allInnerTexts()
  await expect(host.getByRole('button', { name: /^Signaler/ })).toHaveText(/^\s*⚑ Signaler\s*$/)

  await expect(flag(ana)).toHaveText(/^\s*⚑ Signaler\s*$/)
  for (const phone of [ana, bob]) await expect(button(phone, 'J’avais raison')).toHaveCount(0)
  await expect(bob.getByText('ta réponse était bonne')).toBeVisible()
  const buttons = await ana.getByRole('button').count()
  await flag(ana).click()
  await expect(flag(ana)).toHaveText(/^\s*✓ Signalée\s*$/)
  await flag(ana).click()
  await expect(flag(ana)).toHaveText(/^\s*✓ Signalée\s*$/)
  await expect(ana.getByRole('button')).toHaveCount(buttons)
  await expect(ana.getByText(/Pourquoi|Ambiguë/)).toHaveCount(0)
  await expect(ana.getByText('Merci, c’est noté')).toBeVisible()
  await flag(bob).click()
  await expect(flag(bob)).toHaveText(/Signalée/)

  await expect(host.getByRole('button', { name: /^Signaler/ })).toHaveText(/^\s*⚑ Signaler\s*$/)
  expect(await standings(host).allInnerTexts()).toEqual(scores)
  await button(host, 'Suivant').click()
  await expect(button(ana, 'Passer')).toBeEnabled()
  await expect(flag(ana)).toHaveCount(0)

  const file = review(folder)
  expect(JSON.parse(file).flags).toMatchObject([
    { question: key, reason: null, answer: String(answer) },
    { question: key, reason: null, answer: 'xyzzy' },
  ])
  expect(JSON.parse(file).flags).toHaveLength(2)
  expect(file).not.toMatch(/Zorglub|Quetzalcoatl/i)
})

test.describe(() => {
  test.use({ kinds: { hints: { questions: 3 } } })
  test('[CLAIM-09] the review file, without any nickname', async ({ browser, folder }) => {
    const from = Date.now()
    const { host, code } = await openGame(browser, 'fr', 1, hints)
    const ana = await join(browser, 'fr', code, 'Zorglub')
    const bob = await join(browser, 'fr', code, 'Quetzalcoatl')
    await start(host)
    const first = await current(host)
    await type(ana, String(first.answer))
    await type(bob, 'xyzzy')
    await host.getByRole('button', { name: 'Signaler la question précédente' }).click()
    await button(host, 'Suivant').click()
    await expect(host.getByText('Question 2/3')).toBeVisible()
    const second = await current(host)
    await type(ana, 'plugh')
    await type(bob, String(second.answer))
    await ana.getByRole('button', { name: 'Signaler' }).click()
    await expect(ana.getByText('Merci, c’est noté')).toBeVisible()
    await button(host, 'Suivant').click()
    await expect(host.getByText('Question 3/3')).toBeVisible()
    const third = await current(host)
    await type(ana, String(third.answer))
    await type(bob, 'xyzzy')
    await expect(revealed(host)).toBeVisible()
    await button(host, 'Annuler la question').click()
    await expect(host.locator('.podium')).toBeVisible()

    const file = review(folder)
    const { flags, claims, stats } = JSON.parse(file)
    const dated = { at: expect.any(Number) }
    expect(library.packs.map(({ name }) => name)).toContain(first.key.split('/')[0])
    expect(flags).toEqual([
      { question: first.key, reason: null, answer: null, ...dated },
      { question: second.key, reason: null, answer: 'plugh', ...dated },
    ])
    expect(flags[0].at).toBeGreaterThanOrEqual(from)
    expect(flags[0].at).toBeLessThanOrEqual(Date.now())
    expect(claims).toEqual([])
    // Without the last one, skipped at the reveal.
    expect(stats).toHaveLength(2)
    expect(stats).toContainEqual({ question: first.key, answered: 2, right: 1 })
    expect(stats).toContainEqual({ question: second.key, answered: 2, right: 1 })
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
