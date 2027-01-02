import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, type Browser, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import { miniGames } from '../shared/minigames.ts'
import type { Kind, Question } from '../shared/types.ts'
import { join, kindNames, openGame, shoot, stillPhases, whole, withServer, words, type Extra } from './helpers.ts'
import { video } from './video.ts'

const w = words.fr
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()

const films = ['Rocky', 'Alien', 'Vertigo', 'Gladiator', 'Titanic', 'Amadeus']
const asked = 'De quel film vient cet extrait ?'
const start = 40
const clips = films.flatMap((answer, i): Question[] => {
  const common = { theme: 'screen', difficulty: 1 }
  return [
    { ...common, key: `small/f-${i}`, type: 'clip', text: asked, answer, youtube: `film-00000${i}`, start },
    // A clip that fails never gives way to one of these.
    { ...common, key: `small/s-${i}`, type: 'audio', text: 'Une chanson', answer, deezer: 100 + i },
    {
      ...common,
      key: `small/y-${i}`,
      type: 'year',
      text: `En quelle année est sortie la chanson « Le plus long des titres, en deux lignes ${i} » de The Fakes ?`,
      answer: 1985,
      youtube: `year-00000${i}`,
      start,
    },
    {
      ...common,
      key: `small/w-${i}`,
      type: 'witness',
      text: 'Que fait le chat devant la porte ?',
      answer: 'Il sonne',
      wrong: ['Il dort', 'Il miaule', 'Il repart'],
      youtube: `seen-00000${i}`,
      start,
      cut: start + 12,
      end: start + 18,
    },
    // For a duel.
    {
      ...common,
      key: `small/c-${i}`,
      type: 'choice',
      text: `Question de duel ${i}`,
      answer: 'Danube',
      wrong: ['Rhin', 'Elbe', 'Oder'],
    },
  ]
})
const server = (excerpt: number, { clipWait = 45, questions = clips } = {}) =>
  withServer({
    library: new Library(
      [{ id: 'screen', fr: 'Films et séries', en: 'Films and series' }],
      [{ name: 'small', title: 'Pack', author: 'A', licence: '0BSD', questions: { fr: questions } }],
    ),
    rules: {
      phases: { ...stillPhases, resume: 1 },
      network: { clipWait },
      kinds: Object.fromEntries(
        ['film', 'year', 'witness'].map((kind) => [kind, { questions: 2, limit: excerpt + 25, excerpt }]),
      ),
      // A single one can be drawn: between the two questions of a round.
      minigames: { limits: Object.fromEntries(miniGames.map((game) => [game, game === 'sums' ? 600 : 0])) },
    },
  })
const usual = server(15)
/** The time to look at the screens. */
const long = server(90)
const brief = server(12)
const short = server(5)
const hurried = server(15, { clipWait: 4 })
const unplaced = server(15, {
  questions: clips.filter(({ type }) => type === 'clip').map((one) => ({ ...one, start: undefined }) as Question),
})

/** What the page has instead of the player of YouTube, and what it says of it. */
interface Fake {
  /** What the next videos do; they play once the list is empty. `deaf`: ignores the first seek. */
  next: ('error' | 'silent' | 'deaf')[]
  /** The video says that it plays, and its time stands still. */
  frozen: boolean
  /** Of the videos, in seconds. */
  duration: number
  players: { video: string; time: number; playing: boolean; muted: boolean; volume: number; calls: { do: string; time: number }[] }[]
  tones: number
}
type Win = Window & { fake: Fake }

/** Before the page: what the test drives, and a count of what the application plays by itself. */
function prepare() {
  const fake: Fake = { next: [], frozen: false, duration: 200, players: [], tones: 0 }
  Object.assign(window, { fake })
  const { start } = AudioScheduledSourceNode.prototype
  AudioScheduledSourceNode.prototype.start = function (...args) {
    fake.tones++
    return start.apply(this, args)
  }
}
/** In the place of the script of YouTube. Like the real one, it only has its methods once it is ready. */
function iframeApi() {
  const { fake } = window as unknown as Win
  class Player {
    private frame = document.createElement('iframe')
    constructor(
      place: HTMLElement,
      { host, videoId, playerVars, events }: { host: string; videoId: string; playerVars: Record<string, string>; events: Record<string, (event: object) => void> },
    ) {
      const { frame } = this
      frame.src = `${host}/embed/${videoId}?${new URLSearchParams(playerVars)}`
      frame.allow = 'autoplay'
      frame.title = 'THE TITLE'
      place.replaceWith(frame)
      let does = fake.next.shift()
      let state = -1
      // Wherever it was asked to start.
      const it = { video: videoId, time: 0.9, playing: false, muted: false, volume: 50, calls: [] as { do: string; time: number }[] }
      fake.players.push(it)
      let read = performance.now()
      setInterval(() => {
        const now = performance.now()
        if (state === 1 && !fake.frozen) it.time += (now - read) / 1000
        if (state === 1 && it.time >= fake.duration) state = 0
        read = now
        it.playing = state === 1
      }, 10)
      const call = (name: string, then: () => void) => () => {
        it.calls.push({ do: name, time: it.time })
        then()
      }
      const go = (to: number) => () => void setTimeout(() => (state = to), 60)
      const methods = {
        playVideo: call('play', go(1)),
        pauseVideo: call('pause', () => (state = 2)),
        mute: call('mute', () => (it.muted = true)),
        unMute: call('unMute', () => (it.muted = false)),
        setVolume: (volume: number) => void (it.volume = volume),
        seekTo(time: number) {
          it.calls.push({ do: 'seek', time })
          if (does === 'deaf') does = undefined
          else it.time = time
        },
        // Since the last message of the player, the real one guesses the time, up to one second.
        getCurrentTime: () => it.time + (state === 1 && fake.frozen ? (performance.now() % 1000) / 1000 : 0),
        getDuration: () => fake.duration,
        getPlayerState: () => state,
      }
      if (does === 'silent') return
      setTimeout(() => {
        Object.assign(this, methods)
        events['onReady']!({ target: this })
        if (does === 'error') setTimeout(() => events['onError']!({ data: 101 }), 60)
      }, 100)
    }
    destroy() {
      this.frame.remove()
    }
  }
  const page = window as unknown as { YT: object; onYouTubeIframeAPIReady: () => void }
  Object.assign(page.YT, { Player })
  page.onYouTubeIframeAPIReady()
}
/** What the page asks for: like the real one, it asks for the rest, once per `YT`. */
const loader = `if (!window.YT) var YT = { loading: 0 }
if (!YT.loading) {
  YT.loading = 1
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://www.youtube.com/widget.js' }))
}`
/** The title and the logo are where YouTube has them: in the black bands when the player is cropped. */
const embedded = `<!doctype html><style>
  body { margin: 0; height: 100vh; display: grid; align-items: center; background: #000; color: #fff; font: 18px sans-serif }
  i { aspect-ratio: 16 / 9; background: conic-gradient(#264653, #2a9d8f, #e9c46a, #e76f51, #264653) }
  b { position: fixed; left: 12px; top: 18px } p { position: fixed; right: 12px; bottom: 0 }
</style><i></i><b>THE TITLE</b><p>YouTube</p>`

async function youtube(page: Page) {
  const requests: { url: string; referer: string | undefined }[] = []
  await page.context().route('https://www.youtube.com/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    const { referer } = route.request().headers()
    requests.push({ url: pathname, referer })
    const script = { '/iframe_api': loader, '/widget.js': `(${iframeApi})()` }[pathname]
    if (script) return route.fulfill({ contentType: 'text/javascript', body: script })
    return route.fulfill({ contentType: 'text/html', body: embedded })
  })
  return requests
}

interface More {
  rounds?: number
  /** Boxes to uncheck. */
  without?: string[]
  games?: boolean
  duels?: boolean
  tokens?: boolean
  /** In the rounds of the other kinds. */
  guests?: boolean
}
async function open(
  browser: Browser,
  kind: Kind,
  { rounds = 1, without = ['Jouer en équipes'], games, duels, tokens, guests }: More = {},
) {
  const wanted: Extra[] = [...(tokens ? ['tokens' as const] : []), ...(guests ? ['guests' as const] : [])]
  const { host, code } = await openGame(browser, 'fr', rounds, without, [kind], undefined, false, games, duels, wanted)
  const requests = await youtube(host)
  await host.context().addInitScript(prepare)
  await host.reload()
  const ana = await join(browser, 'fr', code, 'Ana', (page) =>
    page.addInitScript(() => {
      const felt: unknown[] = []
      Object.assign(window, { felt })
      navigator.vibrate = (pattern) => felt.push(pattern) > 0
    }),
  )
  return { host, ana, code, requests }
}
/** To the first question: its text, or its excerpt for *what happens next*. */
async function begin(host: Page) {
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await next(host)
}
const fake = (page: Page, change: Partial<Fake>) =>
  page.evaluate((change) => void Object.assign((window as unknown as Win).fake, change), change)
/** The last player; the others must be gone. */
const player = (page: Page) =>
  page.evaluate(() => {
    const { players } = (window as unknown as Win).fake
    const { calls, ...now } = players.at(-1)!
    return { ...now, count: players.length, frames: document.querySelectorAll('iframe').length, calls }
  })
const tones = (page: Page) =>
  page.evaluate(() => {
    const { fake } = window as unknown as Win
    return fake.tones - (fake.tones = 0)
  })
/** What the phone has made felt since it was last asked: pulses and silences, in milliseconds. */
const felt = (page: Page) => page.evaluate(() => (window as unknown as { felt: number[][] }).felt.splice(0))
const opens = [300, 150, 300]
const mood = (page: Page) => page.evaluate(() => document.documentElement.dataset['mood'])
/** The player may not be there yet. */
const plays = (page: Page) =>
  expect.poll(() => page.evaluate(() => (window as unknown as Win).fake.players.at(-1)?.playing)).toBe(true)
const stops = (page: Page) => expect.poll(async () => (await player(page)).playing).toBe(false)
/** On a television, all of it is there without scrolling. */
async function fills(host: Page) {
  for (const [width, height] of [[1280, 720], [1920, 1080]] as const) {
    await host.setViewportSize({ width, height })
    await expect
      .poll(() => host.evaluate(() => document.documentElement.scrollHeight), `at ${width}`)
      .toBeLessThanOrEqual(height)
  }
}
/** Once the excerpt is over: the jingle, then nothing until the time is nearly up. */
async function quiet(host: Page) {
  await expect.poll(() => tones(host)).toBeGreaterThan(0)
  await host.waitForTimeout(700)
  await tones(host)
  await expect(host.getByRole('timer', { name: /^[12] s$/ })).toBeVisible({ timeout: 40_000 })
  expect(await tones(host)).toBe(0)
}
const frame = (page: Page) => page.locator('main iframe')
const answering = (phone: Page) => expect(button(phone, w.pass)).toBeEnabled()
const heading = (host: Page) => host.locator('h1.question')
const noVideo = 'L’écran principal n’a pas la vidéo.'

/** Where the player is in its frame, in pixels: what is outside, and which share is seen. */
async function measure(host: Page) {
  // Both at once: after a change of size, the layout may still move between two calls.
  const [seen, all] = await host
    .locator('.clip')
    .evaluate((clip) => [clip, clip.querySelector('iframe')!].map((one) => one.getBoundingClientRect().toJSON() as DOMRect))
  const { width } = host.viewportSize()!
  expect(seen!.x).toBeGreaterThanOrEqual(0)
  expect(seen!.x + seen!.width).toBeLessThanOrEqual(width)
  // The picture is as wide as the player, and centred.
  const picture = (all!.width * 9) / 16
  const middle = all!.y + all!.height / 2
  return {
    above: seen!.y - all!.y,
    under: all!.y + all!.height - seen!.y - seen!.height,
    share: seen!.height / all!.height,
    picture: middle - picture / 2 > seen!.y - 1 && middle + picture / 2 < seen!.y + seen!.height + 1,
    width: seen!.width,
  }
}

usual('[MEDIA-22] film clips in choose your risk', async ({ browser }) => {
  const { host, ana } = await open(browser, 'risk', { without: ['Jouer en équipes', 'Musique et sons'], guests: true })
  await begin(host)
  let clips = 0
  for (let n = 1; n <= 8 && clips < 2; n++) {
    await expect(host.getByText(`Question ${n}/8`)).toBeVisible()
    await expect(heading(host)).toBeVisible()
    const filmed = (await heading(host).innerText()) === asked
    await next(host)
    await answering(ana)
    if (filmed) {
      clips++
      await expect(host.locator('header')).toContainText(kindNames.fr.film)
      await plays(host)
      await expect(frame(host)).toBeVisible()
      expect(await player(host)).toMatchObject({ muted: false, frames: 1 })
      await expect(ana.locator('section button')).toHaveText([/^4 choix/, /^Réponse libre/, w.pass])
    } else {
      await expect(frame(host)).toHaveCount(0)
      await expect(ana.getByRole('button', { name: /^2 choix/ })).toBeVisible()
    }
    await button(ana, w.pass).click()
    await expect(host.getByText(w.answer)).toBeVisible()
    if (filmed) await stops(host)
    await next(host)
  }
  expect(clips).toBe(2)
})

usual('[CLIP-03] a film question, from its excerpt to the phones', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toHaveText(asked)
  // Ready, at the right place, and with its sound.
  await expect(frame(host)).toBeVisible()
  expect(await player(host)).toMatchObject({ time: start, playing: false, muted: false, count: 1 })
  await expect(host.getByText('Les choix sont sur vos téléphones')).toBeVisible()
  await tones(host)
  await next(host)
  await answering(ana)
  await plays(host)
  await ana.waitForTimeout(12_000)
  expect((await player(host)).playing).toBe(true)
  expect(await tones(host)).toBe(0)
  // The phone already has all its buttons, without one to tap first.
  expect([await mood(host), await mood(ana), await felt(ana)]).toEqual(['between', 'question', [opens]])
  await expect(ana.locator('section button')).toHaveText([/^4 choix/, /^Réponse libre/, w.pass])

  await stops(host)
  const { time, calls } = await player(host)
  expect(time).toBeGreaterThan(start + 14.5)
  expect(time).toBeLessThan(start + 15.5)
  // Played once, from the start.
  expect(calls.filter((call) => call.do === 'play').map((call) => call.time)).toEqual([0.9, start])
  await expect(frame(host)).toBeHidden()
  await expect.poll(() => mood(host)).toBe('question')
  // Nothing changes on the phone.
  expect([await mood(ana), await felt(ana)]).toEqual(['question', []])
  // The jingle alone, once.
  await host.waitForTimeout(700)
  expect(await tones(host)).toBeGreaterThan(0)
  await host.waitForTimeout(3000)
  expect(await tones(host)).toBe(0)
  await expect(host.getByRole('timer')).toBeVisible()

  const right = films[Number((await player(host)).video.at(-1))]!
  await ana.getByRole('button', { name: /^4 choix/ }).click()
  await expect(ana.locator('.choice')).toHaveCount(4)
  await button(ana, right).click()
  await expect(ana.getByRole('heading', { name: 'Bonne réponse' })).toBeVisible()
  await expect(host.locator('.solution')).toContainText(right)
  expect((await player(host)).playing).toBe(false)
})

usual('[SOUND-05] the volume of a clip', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  const volume = host.getByRole('slider', { name: 'Volume' })
  await volume.fill('0.25')
  await begin(host)
  await expect(heading(host)).toHaveText(asked)
  await expect(frame(host)).toBeVisible()
  await next(host)
  await answering(ana)
  await plays(host)
  expect((await player(host)).volume).toBe(25)
  await volume.fill('0.6')
  await expect.poll(async () => (await player(host)).volume).toBe(60)
})

long('[CLIP-04] the title is out of the frame until the reveal', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await whole(host, 'film-reading-host')
  await next(host)
  await answering(ana)
  await plays(host)
  for (const [width, height, large] of [[768, 1024, 450], [1920, 1080, 900], [320, 568, 200]] as const) {
    await host.setViewportSize({ width, height })
    const { above, under, share, picture, ...size } = await measure(host)
    expect(Math.min(above, under)).toBeGreaterThanOrEqual(60)
    expect(share).toBeGreaterThan(0.5)
    expect(picture).toBe(true)
    expect(size.width).toBeGreaterThan(large)
    await expect(heading(host)).toBeInViewport({ ratio: 1 })
    await expect(host.locator('.clip')).toBeInViewport({ ratio: 1 })
  }
  await fills(host)
  await whole(host, 'film-question-host')
  await whole(ana, 'film-question')
  await ana.getByRole('button', { name: /^Réponse libre/ }).click()
  await ana.getByLabel('Ta réponse').fill('Batman')
  await ana.getByRole('button', { name: /^Envoyer/ }).click()
  await expect(host.locator('.solution')).toBeVisible()
  await stops(host)
  for (const [width, height] of [[768, 1024], [1920, 1080]] as const) {
    await host.setViewportSize({ width, height })
    const { above, under } = await measure(host)
    expect(Math.abs(above) + Math.abs(under)).toBeLessThan(1)
    await expect(host.locator('.clip')).toBeInViewport({ ratio: 1 })
    await expect(host.locator('.solution')).toBeInViewport({ ratio: 1 })
  }
  await whole(host, 'film-reveal-host')
  await whole(ana, 'film-reveal')
})

usual('[CLIP-05] videos that cannot be played', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await fake(host, { next: ['error'] })
  await begin(host)
  await expect(heading(host)).toHaveText(asked)
  const { video, count, frames } = await player(host)
  expect({ count, frames }).toEqual({ count: 2, frames: 1 })
  expect(video).toMatch(/^film-/)
  await expect(host.getByText('Question 1/2')).toBeVisible()
  await next(host)
  await answering(ana)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()

  // This one never says anything.
  await fake(host, { next: ['silent'] })
  await next(host)
  await expect(heading(host)).toBeHidden()
  await expect(heading(host)).toBeVisible({ timeout: 15_000 })
  expect((await player(host)).count).toBe(4)
  await expect(ana.getByText('0 pts')).toBeVisible()
})

usual('[CLIP-05] the round ends after three videos in a row', async ({ browser }) => {
  const { host } = await open(browser, 'film')
  await fake(host, { next: ['error', 'error', 'error'] })
  await begin(host)
  await expect(host.locator('.podium')).toBeVisible()
  const videos = await host.evaluate(() => (window as unknown as Win).fake.players.map(({ video }) => video))
  expect(new Set(videos).size).toBe(3)
})

usual('[CLIP-05] the script of YouTube is blocked', async ({ browser }) => {
  const { host } = await open(browser, 'film')
  let tries = 0
  await host.context().route('**/iframe_api', (route) => (tries++ ? route.fallback() : route.abort()))
  await begin(host)
  await expect(heading(host)).toBeVisible()
  expect(tries).toBe(2)
  await expect(frame(host)).toBeVisible()
})

hurried('[CLIP-06] an advertisement before the excerpt', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  const cropped = async () => {
    const { above, under } = await measure(host)
    expect(Math.min(above, under)).toBeGreaterThanOrEqual(60)
  }
  await fake(host, { frozen: true })
  await begin(host)
  await expect(host.getByText('La vidéo se prépare…')).toBeVisible()
  await expect(frame(host)).toBeVisible()
  await cropped()
  // It says that it is at the right place, and that its time moves by up to one second.
  await host.waitForTimeout(2500)
  await expect(heading(host)).toBeHidden()
  await whole(host, 'film-loading-host')
  await fake(host, { frozen: false })
  await expect(heading(host)).toBeVisible()
  expect(await player(host)).toMatchObject({ time: start, muted: false, playing: false })
  await next(host)
  await answering(ana)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()

  await fake(host, { frozen: true })
  await next(host)
  await expect(host.getByText('La vidéo se fait attendre')).toBeVisible({ timeout: 10_000 })
  await expect(ana.getByText(noVideo)).toBeVisible()
  await expect(frame(host)).toBeVisible()
  await cropped()
  await fills(host)
  await whole(host, 'film-late-host')
  await fake(host, { frozen: false })
  await expect(heading(host)).toBeVisible()
  await expect(ana.getByText(noVideo)).toBeHidden()
  expect((await player(host)).count).toBe(2)
})

hurried('[CLIP-06] "Resume" tries again a video that does not come', async ({ browser }) => {
  const { host } = await open(browser, 'film')
  await fake(host, { frozen: true })
  await begin(host)
  await expect(host.getByText('La vidéo se fait attendre')).toBeVisible({ timeout: 10_000 })
  const { video } = await player(host)
  await button(host, w.resume).click()
  await expect.poll(async () => (await player(host)).count).toBe(2)
  await fake(host, { frozen: false })
  await expect(heading(host)).toBeVisible()
  expect(await player(host)).toMatchObject({ video, count: 2, frames: 1 })
})

usual('[CLIP-07] the video stops in the middle, twice', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await answering(ana)
  await expect.poll(async () => (await player(host)).time).toBeGreaterThan(start + 2)
  await fake(host, { frozen: true })
  const { time: stopped } = await player(host)
  await expect(ana.getByText(noVideo)).toBeVisible({ timeout: 7000 })
  await expect.poll(async () => (await player(host)).count).toBe(2)
  await fake(host, { frozen: false })
  await expect(ana.getByText(noVideo)).toBeHidden()
  await answering(ana)
  await plays(host)
  const { time, muted } = await player(host)
  // The time that it took to notice is lost, no more.
  expect(time).toBeGreaterThan(stopped + 1.5)
  expect(time).toBeLessThan(stopped + 5.5)
  expect(muted).toBe(false)
  await expect(frame(host)).toBeVisible()

  await fake(host, { frozen: true })
  await expect(frame(host)).toBeHidden({ timeout: 7000 })
  await host.waitForTimeout(1500)
  await expect(host.getByRole('heading', { name: 'Pause' })).toBeHidden()
  await expect(heading(host)).toBeVisible()
  await answering(ana)
  expect((await player(host)).count).toBe(2)
  // The next one is not concerned.
  await fake(host, { frozen: false })
  await next(host)
  await next(host)
  await expect(host.getByText('Question 2/2')).toBeVisible()
  await expect(heading(host)).toBeVisible()
  await expect(frame(host)).toBeVisible()
})

usual('[CLIP-08] pause, resume and next during an excerpt', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await answering(ana)
  await expect.poll(async () => (await player(host)).time).toBeGreaterThan(start + 1)
  await button(host, w.pause).click()
  await stops(host)
  await expect(frame(host)).toBeHidden()
  const { time: stopped } = await player(host)
  await host.waitForTimeout(1500)
  expect((await player(host)).time).toBe(stopped)
  await button(host, w.resume).click()
  await plays(host)
  await expect(frame(host)).toBeVisible()
  const { time } = await player(host)
  expect(time).toBeGreaterThan(stopped - 0.6)
  expect(time).toBeLessThan(stopped + 1)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await stops(host)
  await expect(frame(host)).toBeVisible()

  // While the next one loads: another one, which does not count as a failure.
  await fake(host, { frozen: true })
  await next(host)
  await expect(host.getByText('La vidéo se prépare…')).toBeVisible()
  await button(host, w.pause).click()
  await expect(frame(host)).toBeHidden()
  await stops(host)
  await button(host, w.resume).click()
  await plays(host)
  const { video } = await player(host)
  await next(host)
  await expect.poll(async () => (await player(host)).video).not.toBe(video)
  await fake(host, { frozen: false })
  await expect(heading(host)).toBeVisible()
  await expect(host.getByText('Question 2/2')).toBeVisible()
})

usual('[CLIP-08] the main screen is opened again, then its sound is off', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await answering(ana)
  await expect.poll(async () => (await player(host)).time).toBeGreaterThan(start + 3)
  // The browser wants a click before it plays anything again.
  await host.reload()
  await expect(host.getByText('Clique n’importe où pour lancer la vidéo.')).toBeVisible()
  await expect(ana.getByText(noVideo)).toBeVisible()
  await host.locator('h1').first().click()
  await expect(ana.getByText(noVideo)).toBeHidden()
  await plays(host)
  expect((await player(host)).time).toBeGreaterThan(start + 3)
  await expect(frame(host)).toBeVisible()
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()

  const sound = host.getByRole('button', { name: /^Son / })
  await sound.click()
  await expect(sound).toHaveText('Son coupé')
  await next(host)
  await expect(host.getByText('Le son est coupé : rétablis-le pour continuer.')).toBeVisible()
  await expect(frame(host)).toBeHidden()
  await sound.click()
  await expect(heading(host)).toBeVisible()
  await next(host)
  await plays(host)
  // In the middle of the excerpt, the picture goes on.
  const muted = async () => (await player(host)).muted
  expect(await muted()).toBe(false)
  await sound.click()
  await expect.poll(muted).toBe(true)
  await host.waitForTimeout(1500)
  expect((await player(host)).playing).toBe(true)
  await sound.click()
  await expect.poll(muted).toBe(false)
  expect((await player(host)).playing).toBe(true)
})

usual('[CLIP-09] a player that ignores where to start', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  // Once more than usual: not even the first move is heard.
  await fake(host, { next: ['deaf'] })
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await answering(ana)
  await plays(host)
  const { calls } = await player(host)
  expect(calls.filter((call) => call.do === 'play').map((call) => call.time)).toEqual([0.9, start])
})

unplaced('[CLIP-09] without a start, 30 % of the video', async ({ browser }) => {
  const { host } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toBeVisible()
  expect(await player(host)).toMatchObject({ time: 60, playing: false })
})

usual('[CLIP-10] only the main screen contacts YouTube', async ({ browser }) => {
  const { host, ana, code, requests } = await open(browser, 'film')
  const phone: string[] = []
  ana.on('request', (request) => phone.push(new URL(request.url()).origin))
  const { origin } = new URL(host.url())
  const headers = async (path: string) => (await host.request.get(origin + path)).headers()
  const main = await headers(`/host/${code}`)
  for (const directive of ['script-src', 'frame-src']) {
    expect(main['content-security-policy']).toMatch(new RegExp(`${directive} [^;]*https://www\\.youtube\\.com`))
  }
  expect(main['referrer-policy']).toBe('strict-origin-when-cross-origin')
  for (const path of ['/', `/${code}`, '/new']) {
    const other = await headers(path)
    expect(other['content-security-policy']).not.toContain('youtube')
    expect(other['referrer-policy']).toBe('no-referrer')
  }
  // Nothing before the round.
  expect(requests).toEqual([])
  await begin(host)
  await expect(heading(host)).toBeVisible()
  expect(requests.map(({ url }) => url)).toEqual(['/iframe_api', '/widget.js', expect.stringMatching(/^\/embed\/film-/)])
  for (const { referer } of requests) expect(referer).toBe(`${origin}/`)
  await next(host)
  await answering(ana)
  expect(phone.filter((one) => one !== origin)).toEqual([])
})

usual('[CLIP-10] the setup says that YouTube is contacted', async ({ browser }) => {
  const page = await browser.newPage({ locale: 'fr-FR' })
  await page.goto('/new')
  const said = page.getByText('l’écran principal contacte YouTube')
  await expect(said).toBeVisible()
  for (const name of ['Quel film ?', 'Quelle année ?']) await page.getByLabel(name).uncheck()
  await expect(said).toBeVisible()
  await page.getByLabel('Et après ?').uncheck()
  // Their questions still come in the other rounds: [MEDIA-21].
  await expect(said).toBeVisible()
  await page.getByLabel(w.guests).uncheck()
  await expect(said).toBeHidden()
})

for (const [id, kind] of [['CLIP-03', 'film'], ['YEAR-02', 'year']] as const) {
  short(`[${id}] the jingle alone, until the time is up: ${kind}`, async ({ browser }) => {
    short.setTimeout(90_000)
    const { host, ana } = await open(browser, kind)
    await begin(host)
    await expect(heading(host)).toBeVisible()
    await tones(host)
    await next(host)
    await answering(ana)
    await expect.poll(async () => (await player(host)).time).toBeGreaterThan(start + 4)
    expect(await tones(host)).toBe(0)
    expect(await felt(ana)).toEqual([opens])
    await quiet(host)
    // Nothing more at the end of the excerpt, then the reminder of who has not answered.
    expect(await felt(ana)).toEqual([[600]])
  })
}

usual('[CLIP-20] the script asked for by the one of YouTube is blocked once', async ({ browser }) => {
  const { host } = await open(browser, 'film')
  let tries = 0
  await host.context().route('**/widget.js', (route) => (tries++ ? route.fallback() : route.abort()))
  await begin(host)
  await expect(heading(host)).toBeVisible({ timeout: 20_000 })
  expect(tries).toBe(2)
  await expect(frame(host)).toBeVisible()
})

usual('[CLIP-21] a video that ends before its excerpt', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  await fake(host, { duration: start + 5 })
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await answering(ana)
  await plays(host)
  await expect.poll(async () => (await player(host)).playing, { timeout: 10_000 }).toBe(false)
  await host.waitForTimeout(5000)
  await expect(host.getByRole('heading', { name: 'Pause' })).toBeHidden()
  await expect(ana.getByText(noVideo)).toBeHidden()
  expect((await player(host)).count).toBe(1)
  await expect.poll(() => mood(ana), { timeout: 10_000 }).toBe('question')
  await answering(ana)
})

usual('[CLIP-22] the sound is switched off while the video is being prepared', async ({ browser }) => {
  const { host } = await open(browser, 'film')
  await fake(host, { frozen: true })
  await begin(host)
  await expect(frame(host)).toBeVisible()
  const sound = host.getByRole('button', { name: /^Son / })
  await sound.click()
  await expect(host.getByText('Le son est coupé : rétablis-le pour continuer.')).toBeVisible()
  await fake(host, { frozen: false })
  // It is ready, and nobody would hear it.
  await expect.poll(async () => (await player(host)).calls.map((call) => call.do)).toContain('unMute')
  await host.waitForTimeout(1500)
  await expect(heading(host)).toBeHidden()
  await sound.click()
  await expect(heading(host)).toBeVisible()
  expect((await player(host)).count).toBe(1)
})

usual('[CLIP-23] the sound goes to another main screen', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film')
  const sound = (page: Page) => page.getByRole('button', { name: /^Son / })
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await plays(host)
  const other = await host.context().newPage()
  await other.goto(host.url())
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await expect(frame(host)).toBeVisible()

  await sound(host).click()
  await expect(sound(host)).toHaveText('Son coupé')
  await sound(other).click()
  await expect(sound(other)).toHaveText('Son activé')
  await next(other)
  await expect(other.getByText('Question 2/2')).toBeVisible()
  await expect(heading(other)).toBeVisible()
  await next(other)
  await answering(ana)
  await next(other)
  await expect(other.locator('.solution')).toBeVisible()
  await expect(frame(other)).toBeVisible()
  // This one only has the video of the first question.
  await expect(host.locator('.solution')).toBeVisible()
  await expect(host.getByText('Question 2/2')).toBeVisible()
  await expect(frame(host)).toBeHidden()
})

/** Whether the mouse and the keyboard reach the player. */
const reached = (host: Page) =>
  frame(host).evaluate((frame) => {
    const { left, top, width, height } = frame.getBoundingClientRect()
    const mouse = document.elementFromPoint(left + width / 2, top + height / 2) === frame
    frame.focus()
    const keyboard = document.activeElement === frame
    frame.blur()
    return { mouse, keyboard }
  })
for (const kind of ['film', 'year', 'witness'] as const) {
  usual(`[CLIP-24] the player is out of reach: ${kind}`, async ({ browser }) => {
    const { host, ana } = await open(browser, kind)
    const [free, none] = [true, false].map((yes) => ({ mouse: yes, keyboard: yes }))
    await fake(host, { frozen: true })
    await begin(host)
    await expect(frame(host)).toBeVisible()
    // An advertisement can be skipped, unless the player says the title.
    expect(await reached(host)).toEqual(kind === 'year' ? free : none)
    await fake(host, { frozen: false })
    if (kind !== 'witness') {
      await expect(heading(host)).toBeVisible()
      await next(host)
      await answering(ana)
    }
    await expect(host.getByText('La vidéo se prépare…')).toBeHidden()
    await plays(host)
    await expect(frame(host)).toBeVisible()
    expect(await reached(host)).toEqual(none)
    await next(host)
    if (kind === 'witness') {
      await answering(ana)
      await next(host)
      await expect(host.getByText('Et voici la suite…')).toBeVisible()
      await expect(frame(host)).toBeVisible()
      expect(await reached(host)).toEqual(none)
      await next(host)
    }
    await expect(host.locator('.solution')).toBeVisible()
    await expect(frame(host)).toBeVisible()
    expect(await reached(host)).toEqual(none)
  })
}

for (const kind of ['film', 'year'] as const) {
  long(`[CLIP-25] the player on a low screen: ${kind}`, async ({ browser }) => {
    const { host, ana } = await open(browser, kind)
    const large = async (name: string) => {
      for (const [width, height] of [[844, 390], [1024, 500]] as const) {
        await host.setViewportSize({ width, height })
        await expect
          .poll(async () => (await host.locator('.clip').boundingBox())!.height, `at ${width}`)
          .toBeGreaterThan(199)
        await measure(host)
        const extra = await host.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        expect(extra).toBeLessThanOrEqual(0)
        await shoot(host, `${name}-${width}`)
      }
      await fills(host)
    }
    await begin(host)
    await expect(heading(host)).toBeVisible()
    await large(`low-${kind}-reading`)
    await next(host)
    await answering(ana)
    await plays(host)
    await large(`low-${kind}-question`)
    await next(host)
    await expect(host.locator('.solution')).toBeVisible()
    await large(`low-${kind}-reveal`)
  })
}

long('[YEAR-02] the year of a song, with the whole player', async ({ browser }) => {
  const { host, ana } = await open(browser, 'year')
  await begin(host)
  await expect(heading(host)).toContainText('En quelle année')
  await next(host)
  await answering(ana)
  await plays(host)
  for (const [width, height] of [[768, 1024], [1920, 1080]] as const) {
    await host.setViewportSize({ width, height })
    const { above, under } = await measure(host)
    expect(Math.abs(above) + Math.abs(under)).toBeLessThan(1)
    await expect(frame(host)).toBeInViewport({ ratio: 1 })
    await expect(frame(host).contentFrame().getByText('THE TITLE')).toBeInViewport({ ratio: 1 })
  }
  await fills(host)
  await whole(host, 'year-question-host')
  await ana.getByLabel('Ta réponse').fill('1986')
  await whole(ana, 'year-question')
  await button(ana, 'Envoyer').click()
  // One year off is as good as right: all the points, and what speed adds.
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  expect(Number((await ana.locator('.verdict p').innerText()).slice(1))).toBeGreaterThanOrEqual(100)
  await expect(host.locator('.solution')).toContainText('1985')
  await expect(host.locator('.solution')).toHaveCSS('opacity', '1')
  for (const [width, height] of [[768, 1024], [1920, 1080]] as const) {
    await host.setViewportSize({ width, height })
    await expect(frame(host)).toBeInViewport({ ratio: 1 })
    await expect(host.locator('.solution')).toBeInViewport({ ratio: 1 })
  }
  await whole(host, 'year-reveal-host')
  await whole(ana, 'year-reveal')
})

brief('[WITNESS-03] the question comes after the excerpt', async ({ browser }) => {
  brief.setTimeout(120_000)
  const { host, ana } = await open(browser, 'witness')
  await begin(host)
  await plays(host)
  const secrets = /Que fait le chat|Il sonne|Il dort|Il miaule|Il repart/
  for (const page of [host, ana]) {
    await expect(page.getByText('Regarde bien : la scène va s’arrêter.')).toBeVisible()
    expect(await page.content()).not.toMatch(secrets)
    expect(await mood(page)).toBe('between')
  }
  await expect(button(ana, w.pass)).toBeHidden()
  await shoot(ana, 'witness-excerpt')
  for (const width of [768, 1920]) {
    await host.setViewportSize({ width, height: 1080 })
    await expect(host.locator('.clip')).toBeInViewport({ ratio: 1 })
    // The title often tells the end.
    const { above, under } = await measure(host)
    expect(Math.min(above, under)).toBeGreaterThanOrEqual(60)
    await shoot(host, `witness-excerpt-host-${width}`)
  }
  expect(await host.content()).not.toMatch(secrets)

  await expect(heading(host)).toHaveText('Que fait le chat devant la porte ?', { timeout: 15_000 })
  await expect(frame(host)).toBeHidden()
  await stops(host)
  expect((await player(host)).time).toBeGreaterThan(start + 11.5)
  expect((await player(host)).time).toBeLessThan(start + 12.5)
  await answering(ana)
  expect(await felt(ana)).toEqual([opens])
  await expect(ana.getByRole('heading', { name: 'Que fait le chat devant la porte ?' })).toBeVisible()
  await expect(host.locator('.items li')).toHaveCount(4)
  await expect(ana.locator('.choice')).toHaveCount(4)
  for (const page of [host, ana]) expect(await mood(page)).toBe('question')
  await whole(host, 'witness-question-host')
  await whole(ana, 'witness-question')
})

brief('[WITNESS-08] what happens next, before the answer', async ({ browser }) => {
  brief.setTimeout(120_000)
  const { host, ana } = await open(browser, 'witness')
  await ana.setViewportSize({ width: 390, height: 844 })
  await begin(host)
  await expect(ana.getByText('Regarde bien : la scène va s’arrêter.')).toBeVisible()
  await plays(host)
  await next(host)
  await answering(ana)
  await stops(host)
  // One tap: there is no risk to choose.
  await button(ana, 'Il sonne').click()
  for (const page of [host, ana]) {
    await expect(page.getByText('Et voici la suite…')).toBeVisible()
    await expect(page.locator('.solution')).toHaveCount(0)
    await expect(page.getByText('Bonne réponse')).toHaveCount(0)
    expect(await mood(page)).toBe('between')
  }
  await expect(ana.getByText('Ta réponse : Il sonne')).toBeVisible()
  await expect(ana.getByText(/regarde l/i)).toHaveCount(0)
  await expect(host.getByText('Il sonne')).toHaveCount(0)
  await plays(host)
  await expect(frame(host)).toBeVisible()
  const { time, muted } = await player(host)
  expect(time).toBeGreaterThan(start + 9.9)
  expect(time).toBeLessThan(start + 12.5)
  expect(muted).toBe(false)
  const { above, under } = await measure(host)
  expect(Math.abs(above) + Math.abs(under)).toBeLessThan(1)
  await tones(host)
  await shoot(ana, 'witness-sequel')
  await shoot(host, 'witness-sequel-host')
  // No sound of the application over that of the film.
  expect(await tones(host)).toBe(0)
  await expect(ana.getByRole('heading', { name: 'Bonne réponse' })).toBeVisible({ timeout: 12_000 })
  await expect(host.locator('.solution')).toContainText('Il sonne')
  await stops(host)
  expect((await player(host)).time).toBeGreaterThan(start + 17)
  expect((await player(host)).time).toBeLessThan(start + 18.6)
  await expect(frame(host)).toBeVisible()
  await whole(host, 'witness-reveal-host')
})

long('[CLIP-26] a mini-game between two clips', async ({ browser }) => {
  const { host, ana } = await open(browser, 'film', { rounds: 2, games: true })
  const gone = async () => {
    await expect(host.locator('header')).toContainText('Mini-jeu')
    await expect(frame(host)).toHaveCount(0)
    await expect(host.locator('.filmed')).toHaveCount(0)
    expect(await player(host)).toMatchObject({ count: 2, playing: false })
  }
  await begin(host)
  await expect(heading(host)).toBeVisible()
  await next(host)
  await plays(host)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await expect(frame(host)).toBeVisible()
  // The second question of the round, then the ranking.
  await next(host)
  await expect(host.getByText('Question 2/2')).toBeVisible()
  await expect(host.locator('.solution')).toHaveCount(0)
  // The phone has the question once the video is loaded: before that, *Next* would give it up for another one.
  await expect(ana.getByRole('button', { name: /^4 choix/ })).toBeVisible()
  await next(host)
  await answering(ana)
  await plays(host)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible()
  await stops(host)
  await next(host)
  await expect(host.getByText('D’abord, un mini-jeu')).toBeVisible()
  await next(host)
  await gone()
  await next(host)
  await expect(host.locator('h1.question')).toBeVisible()
  await gone()
  await next(host)
  await answering(ana)
  await gone()
  await next(host)
  // The next video is already known, and waits.
  await expect(host.getByText('Les bonnes réponses')).toBeVisible()
  await host.waitForTimeout(1000)
  await gone()
  await next(host)
  await next(host)
  await expect(host.getByText('Question 1/2')).toBeVisible()
  await expect(heading(host)).toHaveText(asked)
  await expect(frame(host)).toBeVisible()
  await next(host)
  await plays(host)
  expect((await player(host)).count).toBe(3)
})

long('[CLIP-26] a duel between two rounds of clips', async ({ browser }) => {
  const { host, ana, code } = await open(browser, 'year', { rounds: 2, duels: true })
  const bob = await join(browser, 'fr', code, 'Bob')
  await begin(host)
  for (const n of [1, 2]) {
    await expect(host.getByText(`Question ${n}/2`)).toBeVisible()
    await expect(heading(host)).toBeVisible()
    await next(host)
    await bob.getByLabel('Ta réponse').fill('1985')
    await button(bob, 'Envoyer').click()
    await next(host)
    await expect(host.locator('.solution')).toBeVisible()
    await next(host)
  }
  await button(ana, 'Lancer un duel').click()
  await ana.getByRole('dialog', { name: 'Contre qui ?' }).getByRole('button', { name: 'Bob' }).click()
  await expect(host.getByText('Ana défie Bob en duel')).toBeVisible()
  await expect(frame(host)).toHaveCount(0)
  const header = host.locator('header')
  const { count } = await player(host)
  await next(host)
  await expect(header).toContainText('Duel')
  let phases = 0
  for (; phases < 8 && (await header.innerText()).includes('Duel'); phases++) {
    await expect(frame(host)).toHaveCount(0)
    await expect(host.locator('.filmed')).toHaveCount(0)
    expect(await player(host)).toMatchObject({ count, playing: false })
    await next(host)
    await host.waitForTimeout(500)
  }
  expect(phases).toBeGreaterThanOrEqual(3)
  await expect(header).toContainText('Manche 2/2')
  if (await host.locator('.big h1').isVisible()) await next(host)
  await expect(heading(host)).toBeVisible()
  await expect(frame(host)).toBeVisible()
})

for (const kind of ['film', 'witness'] as const) {
  brief(`[CLIP-27] a clip with a token, a team and actions, on a small phone: ${kind}`, async ({ browser }) => {
    brief.setTimeout(120_000)
    const { host, ana, code } = await open(browser, kind, { without: [], tokens: true })
    const bob = await join(browser, 'fr', code, 'Bob')
    const cleo = await join(browser, 'fr', code, 'Cleo')
    for (const phone of [ana, bob, cleo]) await phone.setViewportSize({ width: 320, height: 568 })
    await ana.getByLabel('Nom de l’équipe').fill('Les Rouges')
    await button(ana, 'Créer l’équipe').click()
    await bob.getByRole('button', { name: 'Rejoindre Les Rouges' }).click()
    await expect(bob.getByRole('heading', { name: 'Les Rouges' })).toBeVisible()
    await button(host, w.start).click()
    await ana.getByRole('button', { name: 'Poser un jeton bonus' }).click()
    await whole(ana, `clip-token-${kind}-phone`)
    await next(host)
    if (kind === 'film') {
      await expect(heading(host)).toBeVisible()
      await next(host)
    }
    await expect(ana.locator('header')).toContainText('×1,5')
    await whole(ana, `clip-watch-${kind}-phone`)
    for (const phone of [ana, bob, cleo]) await expect(button(phone, w.pass)).toBeEnabled({ timeout: 20_000 })
    const right = kind === 'witness' ? 'Il sonne' : films[Number((await player(host)).video.at(-1))]!
    if (kind === 'film') await bob.getByRole('button', { name: /^4 choix/ }).click()
    // The four choices are there without scrolling.
    await expect(bob.locator('.choice')).toHaveCount(4)
    for (const choice of await bob.locator('.choice').all()) await expect(choice).toBeInViewport({ ratio: 1 })
    await whole(bob, `clip-choices-${kind}-phone`)
    await button(bob, right).click()
    await whole(bob, `clip-mates-${kind}-phone`)
    await button(ana, w.pass).click()
    await button(cleo, w.pass).click()
    if (kind === 'witness') {
      await expect(bob.getByText('Et voici la suite…')).toBeVisible()
      await whole(bob, `clip-sequel-${kind}-phone`)
      await next(host)
    }
    await expect(host.locator('.tokens')).toContainText('Les Rouges')
    await expect(frame(host)).toBeVisible()
    await whole(host, `clip-actions-${kind}-host`)
    await expect(cleo.getByRole('button', { name: 'Voler' })).toBeVisible()
    await whole(cleo, `clip-actions-${kind}-phone`)
  })
}

/** The same rounds from files of the server: the real player of the browser, on a video of 24 s. */
const folder = mkdtempSync(path.join(tmpdir(), 'quiz-videos-'))
writeFileSync(path.join(folder, 'own.webm'), video(24))
const filed = withServer({
  library: new Library(
    [{ id: 'screen', fr: 'Films et séries', en: 'Films and series' }],
    [
      {
        ...{ name: 'my-videos', title: 'My videos', author: '', licence: '', media: folder },
        questions: {
          fr: films.flatMap((answer, i): Question[] => {
            const written = { theme: 'screen', difficulty: 1, text: `Question ${i}`, answer: 'Danube', wrong: ['Rhin', 'Elbe', 'Oder'] }
            const one = { theme: 'screen', difficulty: 1, media: 'own.webm', youtube: `film-00000${i}` }
            return [
              { ...written, key: `my-videos/c-${i}`, type: 'choice' },
              { ...one, key: `my-videos/f-${i}`, type: 'clip', text: asked, answer },
              {
                ...{ ...one, key: `my-videos/w-${i}`, type: 'witness', text: 'Et ensuite ?', answer: 'Il sonne' },
                ...{ wrong: ['Il dort', 'Il miaule', 'Il repart'], start: 0, cut: 9, end: 14 },
              },
            ]
          }),
        },
      },
    ],
  ),
  rules: {
    phases: { ...stillPhases, resume: 1 },
    kinds: { film: { questions: 2, limit: 40, excerpt: 10 }, witness: { questions: 2 }, risk: { questions: 3 } },
  },
})
const own = (page: Page) => page.locator('main video')
const state = (page: Page) =>
  own(page).evaluate((video: HTMLVideoElement) => ({ time: video.currentTime, paused: video.paused, muted: video.muted }))

filed('[OWN-07] a film clip from a file of the server, without YouTube', async ({ browser }) => {
  const { host, ana, requests } = await open(browser, 'film')
  await begin(host)
  await expect(heading(host)).toHaveText(asked)
  await expect(own(host)).toBeVisible()
  expect(await state(host)).toEqual({ time: 0, paused: true, muted: false })
  await next(host)
  await answering(ana)
  await expect.poll(async () => (await state(host)).time, { timeout: 15_000 }).toBeGreaterThan(5)
  await expect.poll(async () => (await state(host)).paused, { timeout: 15_000 }).toBe(true)
  const { time } = await state(host)
  expect(time).toBeGreaterThan(9.5)
  expect(time).toBeLessThan(10.6)
  await expect(own(host)).toBeHidden()
  expect(requests).toEqual([])
})

filed('[MEDIA-27] a film from a file of the server, in choose your risk', async ({ browser }) => {
  const { host, ana, requests } = await open(browser, 'risk', { without: ['Jouer en équipes'], guests: true })
  await begin(host)
  let clips = 0
  for (let n = 1; n <= 3; n++) {
    await expect(host.getByText(`Question ${n}/3`)).toBeVisible()
    await expect(heading(host)).toBeVisible()
    const filmed = (await heading(host).innerText()) === asked
    await next(host)
    await answering(ana)
    if (filmed) {
      clips++
      await expect(own(host)).toBeVisible()
      await expect.poll(async () => (await state(host)).time, { timeout: 15_000 }).toBeGreaterThan(2)
    } else await expect(own(host)).toHaveCount(0)
    await button(ana, w.pass).click()
    await expect(host.getByText(w.answer)).toBeVisible()
    if (n < 3) await next(host)
  }
  expect(clips).toBe(1)
  expect(requests).toEqual([])
})

filed('[OWN-07] what happens next from a file of the server: the scene, then its sequel', async ({ browser }) => {
  const { host, ana, requests } = await open(browser, 'witness')
  await begin(host)
  await expect(own(host)).toBeVisible()
  await expect.poll(async () => (await state(host)).time, { timeout: 15_000 }).toBeGreaterThan(4)
  await expect(button(ana, w.pass)).toBeEnabled({ timeout: 15_000 })
  // Each page has its own clock: the phone may be ahead.
  await expect.poll(async () => (await state(host)).paused).toBe(true)
  const { time } = await state(host)
  expect(time).toBeGreaterThan(8.5)
  expect(time).toBeLessThan(9.6)
  await button(ana, 'Il sonne').click()
  await expect.poll(async () => (await state(host)).time, { timeout: 20_000 }).toBeGreaterThan(12)
  await expect(host.locator('.solution')).toContainText('Il sonne', { timeout: 15_000 })
  expect((await state(host)).time).toBeLessThan(14.6)
  expect(requests).toEqual([])
})
