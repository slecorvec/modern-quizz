import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import type { Kind, Question, Settings } from '../shared/types.ts'
import { choose, fits, join, kindNames, openGame, shoot, stillPhases, whole, withServer, words } from './helpers.ts'

const w = words.fr
const names = kindNames.fr
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()

/** A silent sound of 40 seconds: 8 bits, 4,000 samples per second. */
function wave(): Buffer {
  const [rate, length] = [4000, 160_000]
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
const folder = mkdtempSync(path(tmpdir(), 'quiz-media-'))
writeFileSync(path(folder, 'a.wav'), wave())
const site = 'https://upload.wikimedia.org/'
/** What the browser is told instead of the site of the pictures. */
const drawn = (page: Page) =>
  page.context().route(`${site}**`, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#fff"/><path d="M0 0h600v400H0zM600 400h600v400H600z"/></svg>',
    }),
  )

const animals = ['Panda', 'Loutre', 'Girafe', 'Castor', 'Lama']
const songs = ['Air de rien', 'Bleu nuit', 'Cap au sud', 'Dernier métro', 'En route']
const questions = animals.flatMap((answer, i): Question[] => {
  const common = { theme: 'zoo', difficulty: 1 }
  return [
    { ...common, key: `small/c-${i}`, type: 'choice', text: `Question ${i}`, answer: 'Danube', wrong: ['Rhin', 'Elbe', 'Oder'] },
    { ...common, key: `small/h-${i}`, type: 'hints', text: 'Qui suis-je ?', answer: 'Zorro', hints: [`Premier ${i}`, 'b', 'c', 'd'] },
    { ...common, key: `small/p-${i}`, type: 'picture', text: 'Quel est cet animal ?', answer, url: `${site}secret-${i}.svg`, credit: 'Ada, CC0' },
    { ...common, key: `small/m-${i}`, type: 'audio', text: 'Quelle est cette chanson ?', answer: songs[i]!, media: 'a.wav' },
  ]
})
const small = withServer({
  library: new Library(
    [{ id: 'zoo', fr: 'Animaux', en: 'Animals' }],
    [{ name: 'small', title: 'Pack', author: 'A', licence: '0BSD', questions: { fr: questions }, media: folder }],
  ),
  rules: {
    phases: { ...stillPhases, resume: 1 },
    kinds: { risk: { questions: 7, limit: 60 }, hints: { questions: 3, limit: 60 }, music: { limit: 60 }, videogame: { limit: 60 }, picture: { limit: 60 } },
  },
})

const kindSaid = (host: Page) => host.locator('header')
/** Starts the game, and stops before the first question. */
async function table(browser: Parameters<typeof openGame>[0], kind: Kind) {
  const { host, code } = await openGame(browser, 'fr', 1, ['Dernière manche doublée'], [kind], undefined, true, false, false, ['guests'])
  await drawn(host)
  const ana = await join(browser, 'fr', code, 'Ana')
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toHaveText(names[kind])
  return { host, ana }
}

small('[MEDIA-22] a clear picture and a music in choose your risk', async ({ browser }) => {
  test.slow()
  const { host, ana } = await table(browser, 'risk')
  const seen: string[] = []
  for (let n = 1; n <= 7; n++) {
    await next(host)
    await expect(host.getByText(`Question ${n}/7`)).toBeVisible()
    const title = host.locator('h1.question')
    await expect(title).toBeVisible()
    await expect(kindSaid(host)).toContainText(names.risk)
    const text = await title.innerText()
    const kind = text.includes('animal') ? 'Image' : text.includes('chanson') ? names.music : null
    await next(host)
    if (kind === null) {
      seen.push('own')
      for (const other of ['Image', names.music]) {
        await expect(kindSaid(host)).not.toContainText(other)
        await expect(ana.locator('header')).not.toContainText(other)
      }
      await expect(ana.getByRole('button', { name: '2 choix' })).toBeVisible()
      await ana.getByRole('button', { name: w.four }).click()
      await button(ana, 'Danube').click()
    } else {
      seen.push(kind)
      await expect(kindSaid(host)).toContainText(kind)
      await expect(ana.locator('header')).toContainText(kind)
      await expect(ana.getByRole('heading', { name: text })).toBeVisible()
      await expect(ana.getByRole('button', { name: '2 choix' })).toHaveCount(0)
      await expect(ana.getByRole('button', { name: w.four })).toBeVisible()
      await expect(button(ana, w.pass)).toBeVisible()
      const canvas = host.locator('main canvas')
      if (kind === 'Image') {
        await expect(canvas).toBeVisible()
        expect(await canvas.evaluate((one) => getComputedStyle(one).filter)).not.toMatch(/blur\((?!0)|brightness\((?!1\))/)
        const page = await host.content()
        expect(page).not.toMatch(/wikimedia|secret|small\/p|Ada/)
        for (const name of animals) expect(page).not.toContain(name)
        await whole(host, 'media-clear-host')
      } else {
        await expect(host.locator('.listen.playing')).toBeVisible()
        await expect(canvas).toHaveCount(0)
        for (const name of songs) expect(await host.content()).not.toContain(name)
      }
      await whole(ana, `media-${kind === 'Image' ? 'clear' : 'music'}-phone`)
      await ana.getByRole('button', { name: w.four }).click()
      const choices = ana.locator('.choices button')
      await expect(choices).toHaveCount(4)
      await choices.first().click()
    }
    await expect(host.getByText(w.answer)).toBeVisible()
    if (kind) {
      await expect(kindSaid(host)).toContainText(kind)
      await whole(host, `media-${kind === 'Image' ? 'clear' : 'music'}-reveal-host`)
    }
    if (kind === 'Image') await expect(host.locator('main canvas')).toBeVisible()
  }
  expect(seen.toSorted()).toEqual(['Image', names.music, 'own', 'own', 'own', 'own', 'own'].toSorted())
  expect(seen[0]).toBe('own')
})

small('[MEDIA-23] a hidden picture in four hints', async ({ browser }) => {
  const { host, ana } = await table(browser, 'hints')
  let pictures = 0
  for (let n = 1; n <= 3; n++) {
    await next(host)
    await expect(host.getByText(`Question ${n}/3`)).toBeVisible()
    await expect(host.locator('h1.question')).toBeVisible()
    const hidden = (await host.locator('h1.question').innerText()).includes('animal')
    await next(host)
    const canvas = host.locator('main canvas')
    if (hidden) {
      pictures++
      const blur = () =>
        canvas.evaluate((one) => (100 * Number(/blur\(([\d.]+)px\)/.exec(getComputedStyle(one).filter)![1])) / one.getBoundingClientRect().width)
      await expect(kindSaid(host)).toContainText(names.picture)
      await expect(ana.locator('header')).toContainText(names.picture)
      await expect(canvas).toBeVisible()
      const first = await blur()
      expect(first).toBeGreaterThan(4)
      await expect.poll(blur).toBeLessThan(first)
      await expect(host.locator('ol.hints')).toHaveCount(0)
      await shoot(host, 'media-hidden-host')
      await whole(ana, 'media-hidden-phone')
    } else {
      await expect(canvas).toHaveCount(0)
      await expect(kindSaid(host)).not.toContainText(names.picture)
      await expect(host.locator('ol.hints li').first()).toContainText('Premier')
    }
    await ana.getByRole('textbox').fill('Loutre')
    await ana.getByRole('textbox').press('Enter')
    await expect(host.getByText(w.answer)).toBeVisible()
  }
  expect(pictures).toBe(1)
})

small('[MEDIA-24] the rules name the kinds that can come', async ({ browser }) => {
  const read = async (guests: boolean) => {
    const { code } = await openGame(browser, 'fr', 1, [], ['risk'], undefined, true, false, false, guests ? ['guests'] : [])
    const visitor = await browser.newPage({ locale: 'fr-FR' })
    await visitor.goto(`/${code}`)
    const rules = visitor.locator('.rules')
    await expect(rules).toBeVisible()
    return rules.innerText()
  }
  const [welcoming, alone] = [await read(true), await read(false)]
  for (const kind of [names.music, names.film, names.videogame]) {
    expect(welcoming).toContain(`« ${kind} »`)
    expect(alone).not.toContain(`« ${kind} »`)
  }
  for (const said of [welcoming, alone]) expect(said).toContain(`« ${names.risk} »`)
  expect(welcoming).not.toContain(`« ${names.picture} »`)
})

test('[MEDIA-21] the switches of the setup', async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'fr-FR', viewport: { width: 1600, height: 760 } })).newPage()
  await page.goto('/new')
  await expect(button(page, w.create)).toBeEnabled()
  const chip = (kind: Kind) => page.locator('.kind', { has: page.locator(`#kind-${kind}`) })
  const group = page.getByRole('group', { name: 'Questions avec' })
  const alone: Record<string, Kind[]> = { 'Musique et sons': ['music'], Images: ['picture'], Vidéos: ['film', 'year', 'witness'] }
  const youtube = page.getByText('l’écran principal contacte YouTube')
  const own = page.getByLabel('Ma musique est sur cet ordinateur')
  const duration = page.getByText(/Environ \d+ min/)
  const count = async () => Number(await page.locator('.theme', { has: page.locator('#theme-screen') }).locator('small').innerText())
  await expect(group.getByRole('checkbox')).toHaveCount(4)
  await shoot(page, 'media-setup')
  const before = { all: await count(), length: await duration.innerText() }

  for (const [name, kinds] of Object.entries(alone)) {
    const box = group.getByLabel(name)
    await box.hover()
    await expect(page.getByRole('tooltip')).toContainText('dans aucune manche')
    await box.uncheck()
    for (const [other, list] of Object.entries(alone)) {
      for (const kind of list) {
        if (other === name) await expect(chip(kind)).toHaveClass(/empty/)
        else await expect(chip(kind)).not.toHaveClass(/empty/)
      }
    }
    await expect(chip('videogame')).not.toHaveClass(/empty/)
    if (name === 'Vidéos') {
      await expect(youtube).toHaveCount(0)
      expect(await count()).toBeLessThan(before.all)
    } else await expect(youtube).toBeVisible()
    await expect(own).toHaveCount(name === 'Musique et sons' ? 0 : 1)
    expect(kinds.length).toBeGreaterThan(0)
    await box.check()
  }
  expect(await count()).toBe(before.all)
  await expect(duration).toHaveText(before.length)
  await group.getByLabel(w.guests).hover()
  await expect(page.getByRole('tooltip')).toContainText(`« ${names.risk} »`)

  // No round of music nor of video is left, but their questions can come.
  await choose(page, 'fr', ['risk'], false, false, ['guests'])
  await expect(own).toBeVisible()
  await expect(youtube).toBeVisible()
  await group.getByLabel(w.guests).uncheck()
  await expect(own).toHaveCount(0)
  await expect(youtube).toHaveCount(0)
  await group.getByLabel(w.guests).check()
  await group.getByLabel('Images').uncheck()
  await fits(page, 'media-setup')

  const sent = page.waitForRequest('**/api/games')
  await button(page, w.create).click()
  expect((await sent).postDataJSON() as Settings).toMatchObject({ kinds: ['risk'], media: ['sound', 'video'], guests: true })
  await page.waitForURL(/\/host\/[A-Z]{4}$/)
})
