import { expect, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Clue, GameQuestion } from '../shared/types.ts'
import { join, openGame, stillPhases, whole, withServer, words } from './helpers.ts'

const w = words.fr
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()
const steam = 'https://shared.akamai.steamstatic.com/'
const names = ['Portal', 'Rust', 'Limbo', 'Celeste']

/** One round of four questions on the same clue. */
const server = (shows: Clue) => {
  const questions = names.map(
    (answer, i): GameQuestion => ({
      ...{ type: 'game', key: `small/g-${i}`, theme: 'play', difficulty: 1, text: 'Quel jeu vidéo ?', answer, shows },
      ...(shows === 'music' ? { deezer: 100 + i } : { url: `${steam}secret-${i}.svg` }),
    }),
  )
  return withServer({
    library: new Library(
      [{ id: 'play', fr: 'Jeux vidéo', en: 'Video games' }],
      [{ name: 'small', title: 'Pack', author: 'A', licence: '0BSD', questions: { fr: questions } }],
    ),
    rules: {
      phases: { ...stillPhases, resume: 1 },
      network: { trackWait: 3 },
      kinds: { videogame: { questions: 2, limit: 30, excerpt: 3, look: 20 } },
    },
  })
}
const screenshot = server('screenshot')
const logo = server('logo')
const sound = server('music')

/** What the browser is told instead of Steam. */
const drawn = (page: Page) =>
  page.context().route(`${steam}**`, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><path d="M100 100h1000v200H100z" fill="#fff"/></svg>',
    }),
  )
/** The blur in hundredths of the width of the frame. */
const blurOf = (host: Page) =>
  host.locator('main canvas').evaluate((canvas) => {
    const blur = Number(/blur\(([\d.]+)px\)/.exec(getComputedStyle(canvas).filter)?.[1] ?? 0)
    return (100 * blur) / canvas.getBoundingClientRect().width
  })
const secrets = /steamstatic|secret|small\/g/

screenshot('[GAME-07] a screenshot, clear from the first second', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['videogame'])
  await drawn(host)
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByRole('heading', { name: 'Quel jeu vidéo ?' })).toBeVisible()
  await expect(host.locator('main canvas')).toHaveCount(0)
  await next(host)
  await expect(host.locator('main canvas')).toBeVisible()
  expect(await blurOf(host)).toBe(0)
  await expect(host.locator('.items li')).toHaveCount(0)
  expect(await host.content()).not.toMatch(secrets)
  await expect(ana.getByText('Regarde l’écran')).toBeVisible()
  await expect(ana.getByRole('button', { name: /^(4 choix|Réponse libre)/ })).toHaveCount(0)
  await whole(host, 'host-game')
  await whole(ana, 'phone-game')

  await button(ana, 'J’ai trouvé !').click()
  await ana.getByRole('button', { name: /^4 choix/ }).click()
  await expect(ana.locator('.choice')).toHaveCount(4)
  await whole(ana, 'phone-game-choices')
  await ana.locator('.choice').first().click()
  await expect(host.locator('.solution')).toContainText(new RegExp(names.join('|')))
  await expect(host.locator('main canvas')).toBeVisible()
  // On a television, all of it is there without scrolling.
  for (const [width, height] of [[1280, 720], [1920, 1080]] as const) {
    await host.setViewportSize({ width, height })
    await expect.poll(() => host.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height)
  }
  await whole(host, 'host-game-reveal')
})

logo('[GAME-07] a logo, never clear before the reveal', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['videogame'])
  await drawn(host)
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  await next(host)
  await next(host)
  await expect(host.locator('main canvas')).toBeVisible()
  const blurs = [await blurOf(host)]
  await whole(host, 'host-logo')
  for (let i = 0; i < 3; i++) {
    await host.waitForTimeout(1500)
    blurs.push(await blurOf(host))
  }
  expect(blurs[0]).toBeGreaterThan(8)
  expect(blurs.toSorted((a, b) => b - a)).toEqual(blurs)
  expect(new Set(blurs).size).toBe(4)
  expect(blurs.at(-1)).toBeGreaterThanOrEqual(4)
  expect(await host.content()).not.toMatch(secrets)
  await button(ana, 'J’ai trouvé !').click()
  await ana.getByRole('button', { name: /^Réponse libre/ }).click()
  await ana.getByLabel('Ta réponse').fill('portal')
  await ana.getByRole('button', { name: /^Envoyer/ }).click()
  await expect(host.locator('.solution')).toBeVisible()
  expect(await blurOf(host)).toBe(0)
  await whole(host, 'host-logo-reveal')
})

/** Silence, as Deezer would send it. */
function silence(seconds: number) {
  const rate = 8000
  const wave = Buffer.alloc(44 + seconds * rate, 128)
  wave.write('RIFF', 0)
  wave.writeUInt32LE(36 + seconds * rate, 4)
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20)
  wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(rate, 24)
  wave.writeUInt32LE(rate, 28)
  wave.writeUInt16LE(1, 32)
  wave.writeUInt16LE(8, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(seconds * rate, 40)
  return wave
}

sound('[GAME-08] a music, without a picture', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['videogame'])
  await host.context().route('https://api.deezer.com/**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('callback')
    const preview = 'https://cdnt-preview.dzcdn.net/a.mp3'
    return route.fulfill({ contentType: 'application/javascript', body: `${name}(${JSON.stringify({ id: 1, preview })})` })
  })
  const body = silence(30)
  await host.context().route('https://*.dzcdn.net/**', (route) =>
    route.fulfill({ contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body }),
  )
  await host.context().addInitScript(() => {
    const { play } = HTMLMediaElement.prototype
    HTMLMediaElement.prototype.play = function () {
      Object.assign(window, { heard: this })
      return play.call(this)
    }
  })
  await host.reload()
  const playing = () => host.evaluate(() => (window as { heard?: HTMLMediaElement }).heard?.paused === false)
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  await next(host)
  await expect(host.getByRole('heading', { name: 'Quel jeu vidéo ?' })).toBeVisible()
  await next(host)
  // Nothing to watch: the answers are there at once.
  await expect(ana.getByRole('button', { name: /^4 choix/ })).toBeVisible()
  await expect(button(ana, 'J’ai trouvé !')).toHaveCount(0)
  await expect.poll(playing).toBe(true)
  await expect(host.getByText('Écoute…')).toBeVisible()
  await expect(host.locator('main canvas')).toHaveCount(0)
  await whole(host, 'host-game-music')
  await expect.poll(playing, { timeout: 8000 }).toBe(false)
  await expect(host.getByRole('timer')).toBeVisible()
  await expect(host.locator('.solution')).toHaveCount(0)
})
