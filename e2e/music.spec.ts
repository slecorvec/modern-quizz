import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join as path } from 'node:path'
import { expect, type Browser, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Kind, Question } from '../shared/types.ts'
import { accepted, acceptance, choose, join, openGame, stillPhases, whole, withServer, words } from './helpers.ts'

const w = words.fr
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()

/** A sound that lasts: 8 bits, 4,000 samples per second. */
function wave(seconds: number): Buffer {
  const [rate, length] = [4000, seconds * 4000]
  const head = Buffer.alloc(44)
  head.write('RIFF')
  head.writeUInt32LE(36 + length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(rate, 24)
  head.writeUInt32LE(rate, 28)
  head.writeUInt16LE(1, 32)
  head.writeUInt16LE(8, 34)
  head.write('data', 36)
  head.writeUInt32LE(length, 40)
  return Buffer.concat([head, Buffer.alloc(length, 128)])
}
const films = ['Rocky', 'Alien', 'Vertigo', 'Gladiator', 'Titanic', 'Amadeus']
const bands = ['Queen', 'Nirvana', 'Blondie', 'Oasis', 'Metallica', 'Eagles']
function folderOf(files: Record<string, string | Buffer>) {
  const root = path(mkdtempSync(path(tmpdir(), 'quiz-music-')), 'Musique')
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(path(root, name)), { recursive: true })
    writeFileSync(path(root, name), content)
  }
  return root
}
const cinema = () => folderOf(Object.fromEntries(films.map((name) => [`films/${name}.wav`, wave(40)])))

const statements = [1, 2].map(
  (n): Question => ({
    key: `small/vf-${n}`,
    type: 'truefalse',
    theme: 'screen',
    difficulty: 1,
    text: `Affirmation ${n}`,
    answer: true,
  }),
)
const online = [0, 1, 2, 3, 4, 5].flatMap((i): Question[] => {
  const common = { type: 'audio' as const, difficulty: 1, text: 'Qu’est-ce que c’est ?' }
  return [
    { ...common, key: `small/s-${i}`, theme: 'music', artist: bands[i]!, answer: `Air ${films[i]}`, deezer: 100 + i },
    { ...common, key: `small/f-${i}`, theme: 'screen', answer: films[i]!, deezer: 200 + i },
  ]
})
const server = (questions: Question[], excerpt = 15) =>
  withServer({
    library: new Library(
      [
        { id: 'music', fr: 'Chansons', en: 'Songs' },
        { id: 'screen', fr: 'Films et séries', en: 'Films and series' },
      ],
      [{ name: 'small', title: 'Pack', author: 'A', licence: '0BSD', questions: { fr: questions } }],
    ),
    rules: {
      phases: { ...stillPhases, resume: 1 },
      network: { trackWait: 3 },
      kinds: { music: { questions: 2, limit: 40, excerpt }, truefalse: { questions: 1, limit: 40 } },
    },
  })
const offline = server(statements)
const brief = server(statements, 2)
const test = server([...statements, ...online])

interface Spied {
  player?: HTMLAudioElement
  tones: number
}
/** Keeps what plays the music, and counts what the application plays by itself. */
function spy() {
  const spied: Spied = { tones: 0 }
  Object.assign(window, { spied })
  const { play } = HTMLMediaElement.prototype
  HTMLMediaElement.prototype.play = function () {
    spied.player = this as HTMLAudioElement
    return play.call(this)
  }
  const { start } = AudioScheduledSourceNode.prototype
  AudioScheduledSourceNode.prototype.start = function (...args) {
    spied.tones++
    return start.apply(this, args)
  }
}
const music = (host: Page) =>
  host.evaluate(() => {
    const { player } = (window as unknown as { spied: Spied }).spied
    if (!player) return { on: false, at: 0, src: '' }
    return { on: !player.paused, at: player.currentTime, src: player.src }
  })
const heard = (host: Page) => expect.poll(async () => (await music(host)).on).toBe(true)
const silent = (host: Page) => expect.poll(async () => (await music(host)).on).toBe(false)
const tones = (host: Page) =>
  host.evaluate(() => {
    const { spied } = window as unknown as { spied: Spied }
    return spied.tones - (spied.tones = 0)
  })

/** What the browser is told instead of Deezer: `null` when it does not answer. */
async function deezer(page: Page, sound: Buffer | null, before = async (_track: string) => true) {
  const asked: string[] = []
  await page.context().route('https://api.deezer.com/**', async (route) => {
    const url = new URL(route.request().url())
    asked.push(url.pathname)
    const track = url.pathname.split('/').at(-1)!
    if (!sound || !(await before(track))) return route.abort()
    const preview = `https://cdnt-preview.dzcdn.net/api/1/1/${track}.mp3?hdnea=exp=1`
    const body = `${url.searchParams.get('callback')}(${JSON.stringify({ id: 1, preview })})`
    await route.fulfill({ contentType: 'application/javascript', body })
  })
  // In parts, like the real one: without them, the browser cannot move inside the excerpt.
  await page.context().route('https://*.dzcdn.net/**', (route) => {
    const from = Number(/^bytes=(\d+)-/.exec(route.request().headers()['range'] ?? '')?.[1] ?? 0)
    const { length } = sound!
    return route.fulfill({
      status: 206,
      contentType: 'audio/wav',
      headers: {
        'accept-ranges': 'bytes',
        'access-control-allow-origin': '*',
        'content-range': `bytes ${from}-${length - 1}/${length}`,
      },
      body: sound!.subarray(from),
    })
  })
  return asked
}

async function open(browser: Browser, kinds: Kind[], themes: string[], rounds = 1, own = false) {
  const without = ['Chansons', 'Films et séries'].filter((theme) => !themes.includes(theme))
  const { host, code } = own
    ? await openOwn(browser, kinds, without)
    : await openGame(browser, 'fr', rounds, ['Jouer en équipes', ...without], kinds)
  await host.context().addInitScript(spy)
  await host.reload()
  const ana = await join(browser, 'fr', code, 'Ana')
  return { host, ana, code }
}
async function openOwn(browser: Browser, kinds: Kind[], without: string[]) {
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1280, height: 720 } })
  const host = await context.newPage()
  await host.goto('/new')
  await choose(host, 'fr', kinds)
  // Without the folder of the admin, nothing can be played.
  await expect(button(host, w.create)).toBeDisabled()
  await host.getByLabel('Ma musique est sur cet ordinateur').check()
  await host.getByLabel('Jouer en équipes').uncheck()
  for (const theme of without) await host.getByLabel(theme).uncheck()
  for (let n = 8; n > 1; n--) await button(host, w.rounds).click()
  await button(host, w.create).click()
  await host.waitForURL(/\/host\/[A-Z]{4}$/)
  return { host, code: host.url().slice(-4) }
}
const picker = (host: Page) => host.getByLabel('Choisir le dossier de musique')
const answering = (phone: Page) => expect(button(phone, w.pass)).toBeEnabled()
const timer = (host: Page) => expect(host.getByRole('timer')).toBeVisible()

brief('[MUSIC-14] the music of the folder chosen by the admin', async ({ browser }) => {
  const { host, ana, code } = await open(browser, ['music'], ['Films et séries'], 1, true)
  const sent: string[] = []
  host.on('request', (request) => {
    if (request.method() === 'POST') sent.push(`${new URL(request.url()).pathname} ${request.postData()}`)
    if (request.url().includes('/track/')) sent.push(request.url())
  })
  await expect(button(host, w.start)).toBeDisabled()
  await whole(host, 'music-host-lobby')
  await picker(host).setInputFiles(folderOf({ 'Lisez-moi.txt': 'x', 'seul.wav': wave(1) }))
  await expect(host.getByText('Aucune musique utilisable')).toBeVisible()
  await expect(button(host, w.start)).toBeDisabled()
  await picker(host).setInputFiles(cinema())
  await expect(host.getByText('Musiques trouvées : Films et séries (6).')).toBeVisible()
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toHaveText('Blind test')
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  expect(await music(host)).toMatchObject({ on: false, at: 0 })
  await next(host)
  await answering(ana)
  await heard(host)
  await whole(host, 'music-host-question')
  // Two seconds in this test, although the question goes on.
  await silent(host)
  await timer(host)
  const { at } = await music(host)
  expect(at).toBeGreaterThan(1.5)
  expect(at).toBeLessThan(3)
  // Only the names are sent, never the sound.
  expect(sent).toHaveLength(2)
  for (const text of sent) expect(text).toMatch(new RegExp(`^/api/games/${code}/tracks \\{"paths":\\[`))
  expect(sent.join().length).toBeLessThan(1000)
})

offline('[UI-18] a real browser accepts to vibrate for a blind test', async ({ browser }) => {
  const { host, code } = await open(browser, ['music'], ['Films et séries'], 1, true)
  const bob = await join(browser, 'fr', code, 'Bob', acceptance)
  await picker(host).setInputFiles(cinema())
  await button(host, w.start).click()
  for (const _ of [1, 2]) {
    await next(host)
    await expect(host.getByText('Écoute…')).toBeVisible()
    await next(host)
    await answering(bob)
    await heard(host)
    expect(await accepted(bob)).toEqual([true])
    await next(host)
    await expect(bob.locator('.solution')).toBeVisible()
  }
})

offline('[MUSIC-15] the folder is chosen again after a reload', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'], 1, true)
  const folder = cinema()
  await picker(host).setInputFiles(folder)
  await button(host, w.start).click()
  await next(host)
  await next(host)
  await answering(ana)
  await heard(host)
  await host.reload()
  await expect(host.getByText('choisis son dossier').first()).toBeVisible()
  await expect(ana.getByText('L’écran principal n’a pas la musique.')).toBeVisible()
  await whole(host, 'music-host-folder')
  // The browser wants a click before it plays anything again: here, that on the button.
  await host.locator('h1').first().click()
  await picker(host).first().setInputFiles(folder)
  await expect(ana.getByText('L’écran principal n’a pas la musique.')).toBeHidden()
  // The same question goes on, then the next one.
  await expect(host.getByText('Question 1/2')).toBeVisible()
  await answering(ana)
  await heard(host)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
})

test('[MUSIC-16] neither tune nor beat while the music plays', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music', 'truefalse'], ['Films et séries'], 2)
  await deezer(host, wave(30))
  await button(host, w.start).click()
  // Either kind may come first.
  const seen: string[] = []
  for (let round = 0; round < 2; round++) {
    const kind = (await host.locator('.big h1').textContent())!
    seen.push(kind)
    await next(host)
    for (let question = 0; question < (kind === 'Blind test' ? 2 : 1); question++) {
      if (question > 0) await next(host)
      await expect(host.locator('h1.question')).toBeVisible()
      await expect(host.getByText('Question ' + (question + 1))).toBeVisible()
      if (kind === 'Blind test') await expect(host.getByText('Écoute…')).toBeVisible()
      await tones(host)
      await next(host)
      await answering(ana)
      await host.waitForTimeout(2500)
      const during = await tones(host)
      if (kind === 'Blind test') expect(during).toBe(0)
      else expect(during).toBeGreaterThan(1)
      await next(host)
      await expect(host.locator('.solution')).toBeVisible()
      await silent(host)
      await host.waitForTimeout(1500)
      expect(await tones(host)).toBeGreaterThan(0)
    }
    if (round === 0) {
      await next(host)
      await expect(host.getByText('Prochaine manche')).toBeVisible()
      await next(host)
      await expect(host.getByText('Manche 2/2')).toBeVisible()
      await expect(host.locator('.big h1')).not.toHaveText(kind)
    }
  }
  expect(seen.toSorted()).toEqual(['Blind test', 'Vrai ou faux'])
})

test('[MUSIC-17] the music follows the pause and the end of the question', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  await deezer(host, wave(30))
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await expect.poll(async () => (await music(host)).at).toBeGreaterThan(1)
  await button(host, w.pause).click()
  await silent(host)
  const { at: stopped } = await music(host)
  await host.waitForTimeout(1500)
  expect(await music(host)).toMatchObject({ on: false, at: stopped })
  await button(host, w.resume).click()
  await heard(host)
  const { at } = await music(host)
  expect(at).toBeGreaterThan(stopped - 0.6)
  expect(at).toBeLessThan(stopped + 1)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await silent(host)
})

test('[SOUND-05] the volume of a song', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  await deezer(host, wave(30))
  const volume = host.getByRole('slider', { name: 'Volume' })
  await volume.fill('0.25')
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
  const level = () => host.evaluate(() => (window as unknown as { spied: Spied }).spied.player!.volume)
  expect(await level()).toBe(0.25)
  await volume.fill('0.6')
  await expect.poll(level).toBe(0.6)
})

test('[MUSIC-18] the excerpts of Deezer, asked by the main screen alone', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Chansons'])
  const asked = await deezer(host, wave(30))
  const phone: string[] = []
  ana.on('request', (request) => phone.push(new URL(request.url()).origin))
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  expect(asked).toHaveLength(1)
  expect(asked[0]).toMatch(/^\/track\/10\d$/)
  await next(host)
  await answering(ana)
  await heard(host)
  expect(phone.filter((origin) => origin !== new URL(ana.url()).origin)).toEqual([])
})

test('[MUSIC-18] a Deezer that does not answer', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music', 'truefalse'], ['Films et séries'], 2)
  const asked = await deezer(host, null)
  await button(host, w.start).click()
  const first = await host.locator('.big h1').textContent()
  await next(host)
  if (first !== 'Blind test') {
    await next(host)
    await answering(ana)
    await next(host)
    await next(host)
    await expect(host.getByText('Prochaine manche')).toBeVisible()
    await next(host)
    await expect(host.getByText('Manche 2/2')).toBeVisible()
    await next(host)
    // The last round gives way to the podium.
    await expect(host.locator('.podium')).toBeVisible({ timeout: 25_000 })
  } else {
    await expect(host.getByText('Prochaine manche')).toBeVisible({ timeout: 25_000 })
    await next(host)
    await expect(host.getByText('Manche 2/2')).toBeVisible()
    await next(host)
    await next(host)
    await answering(ana)
  }
  // Three different tracks, then no more.
  expect(new Set(asked).size).toBe(3)
})

test('[MUSIC-19] a song answered on a phone', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Chansons'])
  const asked = await deezer(host, wave(30))
  const label = () => {
    const i = Number(asked.at(-1)!.at(-1))
    return { artist: bands[i]!, title: `Air ${films[i]}` }
  }
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await whole(ana, 'music-phone-choice')
  await ana.getByRole('button', { name: /^4 choix/ }).click()
  const first = label()
  await whole(ana, 'music-phone-four')
  await ana.getByRole('button', { name: `${first.artist} – ${first.title}` }).click()
  await expect(ana.getByRole('heading', { name: 'Bonne réponse' })).toBeVisible()
  await expect(ana.locator('.solution')).toContainText(`${first.artist} – ${first.title}`)
  await expect(ana.locator('.verdict')).toContainText('+150')
  await expect(ana.getByRole('button', { name: 'Signaler' })).toBeVisible()

  await next(host)
  await expect(host.getByText('Question 2')).toBeVisible()
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await ana.getByRole('button', { name: /^Réponse libre/ }).click()
  await expect(ana.getByRole('button', { name: /^Envoyer/ })).toBeDisabled()
  const second = label()
  await ana.getByLabel('Artiste').fill('Mozart')
  await ana.getByLabel('Titre', { exact: true }).fill(second.title)
  await whole(ana, 'music-phone-song')
  await ana.getByRole('button', { name: /^Envoyer/ }).click()
  await expect(ana.locator('.solution')).toContainText(`${second.artist} – ${second.title}`)
  await expect(ana.locator('.verdict')).toContainText('+113')
  await whole(ana, 'music-phone-reveal')
  await whole(host, 'music-host-reveal')
  await ana.getByRole('button', { name: 'Signaler' }).click()
  await expect(ana.getByText('Merci, c’est noté')).toBeVisible()
  await expect(host.getByText(`Mozart – ${second.title}`)).toBeVisible()
})

test('[MUSIC-20] the game waits for the sound', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  await deezer(host, wave(30))
  const sound = host.getByRole('button', { name: /^Son / })
  // The page has just been loaded again: the first click only gives the sound.
  await sound.click()
  await expect(sound).toHaveText('Son activé')
  await sound.click()
  await expect(sound).toHaveText('Son coupé')
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Le son est coupé : rétablis-le pour continuer.')).toBeVisible()
  await expect(ana.getByText('L’écran principal n’a pas la musique.')).toBeVisible()
  await sound.click()
  await expect(host.getByText('Le son est coupé')).toBeHidden()
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
})

offline('[MUSIC-28] a whole song does not start at its beginning', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'], 1, true)
  await picker(host).setInputFiles(
    folderOf(Object.fromEntries(films.map((name) => [`films/${name}.wav`, wave(70)]))),
  )
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
  const { at } = await music(host)
  expect(at).toBeGreaterThanOrEqual(30)
  expect(at).toBeLessThan(33)
})

const later = server(online.map((question) => ({ ...question, start: 5 }) as Question))
later('[MUSIC-28] a track with its own start', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  await deezer(host, wave(30))
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
  const { at } = await music(host)
  expect(at).toBeGreaterThanOrEqual(5)
  expect(at).toBeLessThan(8)
})

offline('[MUSIC-29] a part of a big library', async ({ browser }) => {
  const { host } = await open(browser, ['music'], ['Films et séries'], 1, true)
  const names = Array.from({ length: 510 }, (_, i) => [`films/Film ${i}.wav`, ''])
  await picker(host).setInputFiles(folderOf(Object.fromEntries(names)))
  await expect(host.getByText('Musiques trouvées : Films et séries (500).')).toBeVisible()
  await expect(button(host, w.start)).toBeEnabled()
})

test('[MUSIC-31] Deezer answers after the next track was asked for', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let first = ''
  const asked = await deezer(host, wave(30), async (track) => {
    first ||= track
    if (track === first) await held
    // The answer to the first one comes while the second one is waited for.
    else {
      release()
      await new Promise((resolve) => setTimeout(resolve, 700))
    }
    return true
  })
  await button(host, w.start).click()
  await next(host)
  await expect.poll(() => asked.length).toBe(1)
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
  expect(asked).toHaveLength(2)
  expect((await music(host)).src).toContain(`/${asked[1]!.split('/').at(-1)}.mp3`)
})

test('[MUSIC-31] the page of Deezer does not open the first time', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  await deezer(host, wave(30))
  let opened = 0
  await host.context().route('**/deezer', (route) => (opened++ ? route.continue() : route.abort()))
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible({ timeout: 20_000 })
  await next(host)
  await answering(ana)
  await heard(host)
})

test('[MUSIC-32] the sound goes away between two questions, then during one', async ({ browser }) => {
  const { host, ana } = await open(browser, ['music'], ['Films et séries'])
  await deezer(host, wave(30))
  const sound = host.getByRole('button', { name: /^Son / })
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await next(host)
  await answering(ana)
  await heard(host)
  // The browser wants a click before it plays anything again.
  await host.reload()
  await expect(host.getByText('Clique n’importe où pour lancer la musique.')).toBeVisible()
  await expect(ana.getByText('L’écran principal n’a pas la musique.')).toBeVisible()
  await host.locator('h1').first().click()
  await expect(ana.getByText('L’écran principal n’a pas la musique.')).toBeHidden()
  await heard(host)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await host.waitForTimeout(1000)
  await sound.click()
  await expect(sound).toHaveText('Son coupé')
  await next(host)
  await expect(host.getByText('Le son est coupé : rétablis-le pour continuer.')).toBeVisible()
  await sound.click()
  await expect(host.getByText('Écoute…')).toBeVisible()
})
