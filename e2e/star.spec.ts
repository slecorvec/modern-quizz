import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import { expect, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Question } from '../shared/types.ts'
import { join, openGame, smallLibrary, stillPhases, whole, withServer, words } from './helpers.ts'

/** A picture of 12 plain tiles, 4 by 3 or 3 by 4: the colour of each one says which it is. */
const wide = { width: 480, height: 360 }
const tall = { width: 360, height: 480 }
const colour = (tile: number) => [20 + tile * 20, 255 - tile * 20, tile % 2 ? 200 : 40]
function tiled({ width, height }: typeof wide) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    size.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.alloc(height * (1 + width * 3))
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      rows.set(colour(Math.floor(y / 120) * (width / 120) + Math.floor(x / 120)), y * (1 + width * 3) + 1 + x * 3)
    }
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([signature, chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
function library(langs: string[], size = wide) {
  const media = mkdtempSync(path(tmpdir(), 'quiz-star-'))
  writeFileSync(path(media, 'secret.png'), tiled(size))
  const known = smallLibrary(langs)
  const star: Question = {
    ...{ key: 'stars/curie', type: 'picture', theme: 'people', difficulty: 1, text: 'Qui est cette personne ?' },
    ...{ answer: 'Marie Curie', accept: ['Curie'], file: 'secret.png', credit: 'Ada, CC BY 4.0' },
  }
  const pack = { name: 'stars', title: 'Étoiles', author: 'A', licence: 'CC0', media }
  const questions = Object.fromEntries(langs.map((lang) => [lang, [star]]))
  return new Library(known.themes, [...known.packs, { ...pack, questions }])
}
const rules = { phases: stillPhases, kinds: { truefalse: { questions: 1 } } }
const test = withServer({ library: library(['fr', 'en']), rules })
const portrait = withServer({ library: library(['fr'], tall), rules })
const without = withServer({ library: smallLibrary(['fr']), rules })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })

/** Which tiles let the picture through, and whether each one shows what it should. */
const seen = (host: Page, columns = 4) =>
  host.locator('.star canvas').evaluate((node, across) => {
    const canvas = node as HTMLCanvasElement
    const pen = canvas.getContext('2d')!
    return Array.from({ length: 12 }, (_, tile) => {
      const [x, y] = [((tile % across) + 0.5) * (canvas.width / across), (Math.floor(tile / across) + 0.5) * (canvas.height / (12 / across))]
      return [...pen.getImageData(x, y, 1, 1).data]
    })
  }, columns)
const uncovered = async (host: Page) => (await seen(host)).flatMap((pixel, tile) => (pixel[3] === 0 ? [] : tile))

test('[STAR-16] a star found at the second ranking, in French', async ({ browser }) => {
  test.setTimeout(120_000)
  const { host, code } = await openGame(browser, 'fr', 4, [], ['truefalse'], undefined, true, false, false, ['star'])
  await host.emulateMedia({ reducedMotion: 'reduce' })
  await host.setViewportSize({ width: 1920, height: 1080 })
  const nicks = ['Anastasia-Louise', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal']
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, 'fr', code, nick))
  const [ana, bob] = phones as [Page, Page]
  await ana.setViewportSize({ width: 320, height: 568 })
  const next = () => button(host, words.fr.next).click()
  const toRanking = async () => {
    for (const _ of [1, 2, 3, 4]) await next()
    await expect(host.locator('.star')).toBeVisible()
  }
  await button(host, words.fr.start).click()
  await toRanking()
  // Ten of the twelve tiles in three rankings: four, then seven.
  await expect.poll(async () => (await uncovered(host)).length).toBe(4)
  const first = await uncovered(host)
  const pixels = await seen(host)
  for (const tile of first) expect(pixels[tile]).toEqual([...colour(tile), 255])
  await expect(host.locator('.star i.gone')).toHaveCount(4)
  await expect(host.getByText('400 points pour qui trouve maintenant.')).toBeVisible()
  await expect(host.getByText('Donnez un nom sur vos téléphones')).toBeVisible()
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  expect(await host.locator('main').evaluate((main) => main.scrollHeight - main.clientHeight)).toBeLessThan(2)
  const page = await host.content()
  expect(page).not.toMatch(/Curie|secret|blob:|\/star\//)

  await expect(ana.getByRole('heading', { name: 'Étoile mystérieuse' })).toBeVisible()
  await expect(ana.getByText('Une erreur ne coûte rien.')).toBeVisible()
  await whole(ana, 'star-offer-phone')
  await ana.getByLabel('Ton idée').fill('Simone Veil')
  await button(ana, 'Envoyer').click()
  await expect(ana.getByText('Tu as proposé « Simone Veil ».')).toBeVisible()
  await expect(ana.getByLabel('Ton idée')).toHaveCount(0)
  await expect(host.getByText('1 nom proposé')).toBeVisible()
  await whole(host, 'star-ranking-host')
  await whole(ana, 'star-named-phone')
  await next()
  await expect(ana.getByText('« Simone Veil », ce n’est pas ça.')).toBeVisible()
  await whole(ana, 'star-wrong-phone')

  await toRanking()
  await expect.poll(async () => (await uncovered(host)).length).toBe(7)
  expect(await uncovered(host)).toEqual(expect.arrayContaining(first))
  for (const phone of [ana, bob]) {
    await phone.getByLabel('Ton idée').fill('marie curi')
    await button(phone, 'Envoyer').click()
    await expect(phone.getByText('Tu as proposé')).toBeVisible()
  }
  await next()
  await expect(host.getByRole('heading', { name: 'Marie Curie' })).toBeVisible()
  await expect(host.getByText('Trouvée par Anastasia-Louise et Bob : +250')).toBeVisible()
  await expect(host.getByText('Image : Ada, CC BY 4.0')).toBeVisible()
  await expect.poll(async () => (await uncovered(host)).length).toBe(12)
  await expect(host.locator('.star i:not(.gone)')).toHaveCount(0)
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  expect(await host.locator('main').evaluate((main) => main.scrollHeight - main.clientHeight)).toBeLessThan(2)
  await expect(ana.getByRole('heading', { name: 'Marie Curie' })).toBeVisible()
  await expect(ana.getByText('+250')).toBeVisible()
  await expect(phones[2]!.getByText('Trouvée par Anastasia-Louise et Bob : +250')).toBeVisible()
  await button(host, 'Pause').click()
  await expect(host.getByRole('heading', { name: 'Pause' })).toBeVisible()
  for (const page of [host, ana]) await expect(page.getByRole('heading', { name: 'Marie Curie' })).toBeVisible()
  await button(host, 'Reprendre').click()
  await expect(button(host, 'Pause')).toBeVisible()
  await whole(host, 'star-found-host')
  await whole(ana, 'star-found-phone')
  await next()
  await expect(ana.getByRole('paragraph').filter({ hasText: 'Manche 3/4' })).toBeVisible()
})

test('[STAR-17] the setting, the rules, and a star that nobody finds, in English', async ({ browser }) => {
  test.setTimeout(120_000)
  const page = await browser.newPage({ locale: 'en-GB', viewport: { width: 1600, height: 760 } })
  await page.goto('/new')
  const box = page.getByLabel(words.en.star, { exact: true })
  const chip = page.locator('label', { has: box })
  const minutes = async () => Number(/\d+/.exec(await page.getByText(/About \d+ min/).innerText())![0])
  await expect(box).toBeChecked()
  await expect(chip).toHaveAttribute('data-tip', /uncovered at each ranking/)
  const longer = await minutes()
  await box.uncheck()
  expect(await minutes()).toBeLessThan(longer)
  await box.check()
  await page.locator('footer summary').click()
  const pack = page.getByLabel('Étoiles')
  await pack.uncheck()
  await expect(box).toBeDisabled()
  await expect(box).not.toBeChecked()
  await expect(chip).toHaveAttribute('data-tip', /at least 3 rounds, and a pack with pictures/)
  await pack.check()
  await expect(box).toBeChecked()
  for (let n = 8; n > 2; n--) await button(page, words.en.rounds).click()
  await expect(box).toBeDisabled()

  for (const on of [true, false]) {
    const kinds = ['truefalse' as const]
    const { host, code } = await openGame(browser, 'en', 3, [], kinds, undefined, true, false, false, on ? ['star'] : [])
    const visitor = await browser.newPage({ locale: 'en-GB', viewport: { width: 320, height: 568 } })
    await visitor.goto(`/${code}`)
    const rulesShown = visitor.locator('.rules')
    await expect(rulesShown).toContainText('A wrong answer')
    if (!on) {
      await expect(rulesShown).not.toContainText('Mystery star')
      continue
    }
    await expect(rulesShown).toContainText('Mystery star: a picture is uncovered at each ranking. One name each time')
    const ana = await join(browser, 'en', code, 'Ana')
    await button(host, words.en.start).click()
    await button(host, words.en.next).click()
    await button(host, words.en.next).click()
    // Without any answer, there is no summary.
    await button(ana, 'True').click()
    for (let i = 0; i < 40 && (await host.getByText('Nobody found it.').count()) === 0; i++) {
      await button(host, words.en.next).click()
      await host.waitForTimeout(50)
    }
    for (const screen of [host, ana]) await expect(screen.getByRole('heading', { name: 'Marie Curie' })).toBeVisible()
    await expect.poll(async () => (await uncovered(host)).length).toBe(12)
    await button(host, words.en.next).click()
    await expect(host.locator('.podium')).toBeVisible()
    await expect(ana.locator('li', { hasText: 'Mystery star' })).toContainText('Marie Curie')
    await whole(ana, 'star-summary-phone')
  }
})

portrait('[STAR-19] a tall picture and thirty players', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 3, [], ['truefalse'], undefined, false, false, false, ['star'])
  await host.setViewportSize({ width: 1920, height: 1080 })
  // Not from a page: a browser delays the connections opened in a burst.
  const sockets = Array.from({ length: 30 }, (_, i) => {
    const socket = new WebSocket(`${new URL(host.url()).origin.replace('http', 'ws')}/ws`)
    const say = (message: object) => socket.send(JSON.stringify(message))
    socket.onopen = () => {
      say({ type: 'hello', role: 'player', code })
      say({ type: 'join', nick: `Mademoiselle M${i}`.slice(0, 16) })
    }
    return socket
  })
  await expect(host.getByText('30 joueurs')).toBeVisible()
  await button(host, words.fr.start).click()
  // These phones never say that they are ready: the questions wait for the admin.
  await expect(async () => {
    if ((await host.locator('.star').count()) === 0) await button(host, words.fr.next).click()
    await expect(host.locator('.star')).toBeVisible({ timeout: 300 })
  }).toPass()
  await expect(host.locator('.star i.gone')).toHaveCount(5)
  await expect(host.locator('main .theme')).toHaveCount(3)
  await expect.poll(async () => (await seen(host, 3)).filter((pixel) => pixel[3] !== 0).length).toBe(5)
  for (const [tile, pixel] of (await seen(host, 3)).entries()) {
    if (pixel[3] !== 0) expect(pixel).toEqual([...colour(tile), 255])
  }
  const last = host.locator('main ol li').last()
  for (const shown of [last, host.locator('.star'), host.getByText('350 points pour qui trouve maintenant.')]) {
    await expect(shown).toBeInViewport({ ratio: 1 })
  }
  await expect(host.locator('main ol:not(.trail) li')).toHaveCount(30)
  expect(await host.evaluate(() => document.documentElement.scrollHeight)).toBe(1080)
  expect(await host.locator('main').evaluate((main) => main.scrollHeight - main.clientHeight)).toBeLessThan(2)
  if (process.env['SHOTS']) await host.screenshot({ path: `${process.env['SHOTS']}/star-crowd.png` })
  for (const socket of sockets) socket.close()
})

without('[STAR-17] nothing about the star on a server without any picture', async ({ browser }) => {
  const page = await browser.newPage({ locale: 'fr-FR' })
  await page.goto('/new')
  await expect(page.getByLabel(words.fr.pot)).toBeVisible()
  await expect(page.getByLabel(words.fr.star)).toHaveCount(0)
})
