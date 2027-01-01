import { expect, type Browser, type Page } from '@playwright/test'
import { stories } from '../server/flags.ts'
import { Library } from '../server/library.ts'
import type { PictureQuestion } from '../shared/types.ts'
import { join, openGame, stillPhases, whole, withServer, words } from './helpers.ts'

const w = words.fr
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()
const credit = 'Ada Lovelace, CC BY 4.0, Wikimedia Commons'
const site = 'https://upload.wikimedia.org/'

const server = (effect: 'blur' | 'silhouette' | 'brand', limit = 30) => {
  const questions = [0, 1, 2, 3].map(
    (i): PictureQuestion => ({
      ...{ type: 'picture', key: `small/p-${i}`, theme: 'zoo', difficulty: 1, text: 'Quel est cet animal ?' },
      ...{ answer: 'Panda', url: `${site}Panda-${i}.svg`, credit, effect },
    }),
  )
  return withServer({
    library: new Library(
      [{ id: 'zoo', fr: 'Animaux', en: 'Animals' }],
      [{ name: 'small', title: 'Pack', author: 'A', licence: '0BSD', questions: { fr: questions } }],
    ),
    rules: {
      phases: { ...stillPhases, resume: 1 },
      network: { trackWait: 3 },
      kinds: { picture: { questions: 2, limit }, flags: { limit: 60 } },
    },
  })
}
const blurred = server('blur')
const quick = server('blur', 8)
const brands = server('brand', 8)
const shapes = server('silhouette', 8)

const drawings = {
  blur: '<rect width="1200" height="800" fill="#fff"/><path d="M0 0h600v400H0zM600 400h600v400H600z"/>',
  silhouette: '<circle cx="600" cy="400" r="300" fill="#e01020"/>',
}
/** What the browser is told instead of the site of the pictures; null when it does not answer. */
async function commons(page: Page, drawing: string | null) {
  const asked: string[] = []
  await page.context().route(`${site}**`, (route) => {
    asked.push(route.request().url())
    if (!drawing) return route.abort()
    const body = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800">${drawing}</svg>`
    return route.fulfill({ contentType: 'image/svg+xml', body })
  })
  return asked
}

async function table(browser: Browser, drawing: string | null) {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['picture'])
  const asked = await commons(host, drawing)
  const ana = await join(browser, 'fr', code, 'Ana')
  const elsewhere: string[] = []
  ana.context().on('request', (request) => {
    if (new URL(request.url()).host !== new URL(host.url()).host) elsewhere.push(request.url())
  })
  await button(host, w.start).click()
  return { host, ana, asked, elsewhere }
}

const canvas = (host: Page) => host.locator('main canvas')
/** The blur in hundredths of the width of the picture, and the light of its colours. */
const look = (host: Page) =>
  canvas(host).evaluate((element) => {
    const { filter } = getComputedStyle(element)
    const [blur, light] = [/blur\(([\d.]+)px\)/, /brightness\(([\d.]+)\)/].map((part) => Number(part.exec(filter)![1]))
    return { blur: (100 * blur!) / element.getBoundingClientRect().width, light: light! }
  })
/** Keeps every look the picture has, from its first instant in the page. */
const watch = (host: Page) =>
  host.evaluate(() => {
    const seen: { blur: number; light: number; reveal: boolean }[] = []
    Object.assign(window, { seen })
    const note = () => {
      const element = document.querySelector('main canvas')
      if (element) {
        const { filter } = getComputedStyle(element)
        const blur = Number(/blur\(([\d.]+)px\)/.exec(filter)?.[1] ?? 0)
        const light = Number(/brightness\(([\d.]+)\)/.exec(filter)?.[1] ?? 1)
        const { width } = element.getBoundingClientRect()
        seen.push({ blur: (100 * blur) / width, light, reveal: !!document.querySelector('.solution') })
      }
      requestAnimationFrame(note)
    }
    note()
  })
const seen = async (host: Page) => {
  const all = await host.evaluate(
    () => (window as unknown as { seen: { blur: number; light: number; reveal: boolean }[] }).seen,
  )
  return all.filter(({ reveal }) => !reveal)
}

blurred.describe('blurred', () => {
  blurred('[PICT-11] on two main screens, and nothing on the phones', async ({ browser }) => {
    const { host, ana, asked, elsewhere } = await table(browser, drawings.blur)
    await expect(host.getByText('Une image floue')).toBeVisible()
    await expect.poll(() => asked.length).toBeGreaterThan(0)
    await next(host)
    await expect(host.getByRole('heading', { name: 'Quel est cet animal ?' })).toBeVisible()
    await expect(canvas(host)).toHaveCount(0)
    await expect(ana.getByText('Regarde l’écran')).toBeVisible()
    await watch(host)
    await next(host)
    await expect(canvas(host)).toBeVisible()
    const shares: number[] = []
    for (const [width, height] of [[1920, 1080], [768, 1024]] as const) {
      await host.setViewportSize({ width, height })
      shares.push((await look(host)).blur)
    }
    expect(shares[1]! / shares[0]!).toBeGreaterThan(0.8)
    expect(shares[1]! / shares[0]!).toBeLessThanOrEqual(1.01)
    await expect(ana.getByText('Regarde l’écran')).toHaveCount(0)
    await expect(ana.getByLabel('Ta réponse')).toBeVisible()
    await expect(button(ana, w.pass)).toBeVisible()
    await expect(ana.locator('canvas, main img')).toHaveCount(0)
    await expect(host.locator('main')).not.toContainText('Ada')
    expect(await host.content()).not.toMatch(/wikimedia|Panda|small\/p/)
    await whole(host, 'host-picture')
    await whole(ana, 'phone-picture')

    await ana.getByLabel('Ta réponse').fill('panda')
    await ana.getByRole('button', { name: /^Envoyer/ }).click()
    await expect(host.locator('.solution')).toContainText('Panda')
    await expect(host.locator('.solution')).toContainText(credit)
    const all = (await seen(host)).map(({ blur }) => blur)
    expect(all[0]).toBeGreaterThanOrEqual(5)
    // The size of the screen changed meanwhile: the rounding of a pixel is not a step back.
    expect(all.filter((blur, i) => i > 0 && blur > all[i - 1]! + 0.05)).toEqual([])
    expect(new Set(all.map((blur) => blur.toFixed(2))).size).toBeGreaterThan(5)
    expect(await look(host)).toEqual({ blur: 0, light: 1 })
    expect(await host.content()).not.toMatch(/upload\.wikimedia|Panda-|small\/p/)
    await whole(host, 'host-picture-reveal')
    await whole(ana, 'phone-picture-reveal')
    expect(elsewhere).toEqual([])
  })
})

quick.describe('blurred, in a short time', () => {
  quick('[PICT-12] four steps for a screen that asks for less motion', async ({ browser }) => {
    const { host } = await table(browser, drawings.blur)
    await host.emulateMedia({ reducedMotion: 'reduce' })
    await next(host)
    await watch(host)
    await next(host)
    await expect(host.locator('.solution')).toBeVisible({ timeout: 15_000 })
    const steps = [...new Set((await seen(host)).map(({ blur }) => blur.toFixed(2)))].map(Number)
    expect(steps).toHaveLength(4)
    expect(steps[0]).toBeGreaterThanOrEqual(5)
    expect(steps.toSorted((a, b) => b - a)).toEqual(steps)
  })

  quick('[PICT-14] the site does not answer', async ({ browser }) => {
    const { host, ana, asked } = await table(browser, null)
    await next(host)
    // Three failures in a row, and the round is over: the last one of this game.
    await expect(host.locator('.podium')).toBeVisible({ timeout: 15_000 })
    expect(new Set(asked).size).toBe(3)
    await expect(ana.getByText('0 point')).toBeVisible()
  })
})

brands('[PICT-22] the logo of a brand, never clear before the reveal', async ({ browser }) => {
  const { host } = await table(browser, drawings.blur)
  await next(host)
  await watch(host)
  await next(host)
  await expect(host.locator('.solution')).toBeVisible({ timeout: 15_000 })
  const blurs = (await seen(host)).map(({ blur }) => blur)
  expect(blurs[0]).toBeGreaterThan(12)
  expect(Math.min(...blurs)).toBeLessThan(7)
  expect(Math.min(...blurs)).toBeGreaterThan(5.95)
  expect(blurs.toSorted((a, b) => b - a)).toEqual(blurs)
  expect((await look(host)).blur).toBe(0)
  await whole(host, 'host-brand-reveal')
})

blurred.describe('interrupted', () => {
  blurred('[PICT-14] a pause, then a reload in the middle and at the reveal', async ({ browser }) => {
    const { host, ana } = await table(browser, drawings.blur)
    await next(host)
    await next(host)
    await expect.poll(async () => (await look(host)).blur).toBeLessThan(5.5)
    await button(host, w.pause).click()
    await expect(canvas(host)).toHaveCount(0)
    // What is tested is that this time does not count.
    await host.waitForTimeout(3000)
    await watch(host)
    await button(host, w.resume).click()
    await expect(canvas(host)).toBeVisible()
    // Three seconds more would have taken it under 4.
    expect((await seen(host))[0]!.blur).toBeGreaterThan(4)

    await host.reload()
    await expect(canvas(host)).toBeVisible()
    const { blur } = await look(host)
    expect(blur).toBeGreaterThan(0)
    expect(blur).toBeLessThan(5.5)
    await expect(button(host, w.pause)).toBeVisible()
    await expect(button(ana, w.pass)).toBeEnabled()
    await button(ana, w.pass).click()
    await expect(host.locator('.solution')).toBeVisible()
    await host.reload()
    await expect(canvas(host)).toBeVisible()
    expect(await look(host)).toEqual({ blur: 0, light: 1 })
    await next(host)
    await expect(host.getByRole('heading', { name: 'Quel est cet animal ?' })).toBeVisible()
  })
})

shapes('[PICT-13] a black shape, then its colours', async ({ browser }) => {
  const { host } = await table(browser, drawings.silhouette)
  await next(host)
  await watch(host)
  await next(host)
  await expect(canvas(host)).toBeVisible()
  expect(await look(host)).toEqual({ blur: 0, light: 0 })
  await whole(host, 'host-silhouette')
  await expect(host.locator('.solution')).toBeVisible({ timeout: 15_000 })
  const lights = (await seen(host)).map(({ light }) => light)
  expect(lights[0]).toBe(0)
  expect(lights.toSorted((a, b) => a - b)).toEqual(lights)
  expect(lights.at(-1)).toBeGreaterThan(0.8)
  expect(await look(host)).toEqual({ blur: 0, light: 1 })
})

const sentence = 'This product uses the TMDB API but is not endorsed or certified by TMDB.'
for (const tmdbKey of ['some-key', undefined]) {
  const test = withServer({ ...(tmdbKey && { tmdbKey }) })
  test(`[PICT-15] the setup ${tmdbKey ? 'with' : 'without'} a key of TMDB`, async ({ page }) => {
    await page.goto('/new')
    await expect(page.locator('footer')).toContainText('Wikidata')
    await expect(page.getByText(sentence)).toHaveCount(tmdbKey ? 1 : 0)
    expect(await page.content()).not.toContain('some-key')
  })
}

const formOf = (title: string) => {
  if (stories.some(({ fr }) => fr.text === title)) return 'story'
  if (title === 'De quel pays est ce drapeau ?') return 'name'
  if (title === 'De quel pays est ce drapeau, sans ses couleurs ?') return 'grey'
  if (/^Quel est le drapeau d.+ \?$/.test(title)) return 'pick'
  return 'detail'
}
blurred('[FLAG-13] every form, on small phones and a large screen', async ({ browser }) => {
  blurred.setTimeout(120_000)
  const { host, code } = await openGame(browser, 'fr', 3, [], ['flags'])
  await host.setViewportSize({ width: 1920, height: 1080 })
  const ana = await join(browser, 'fr', code, 'Ana')
  await ana.setViewportSize({ width: 320, height: 568 })
  await button(host, w.start).click()
  /** The flags of a page that are not drawn, or out of the screen. */
  const missing = (page: Page) =>
    page.locator('main img').evaluateAll((images) =>
      (images as HTMLImageElement[]).filter((image) => {
        const { top, bottom, width } = image.getBoundingClientRect()
        return !image.complete || !image.naturalWidth || width < 20 || top < 0 || bottom > innerHeight
      }).length,
    )
  const forms = new Set<string>()
  while (forms.size < 5) {
    // Whatever the phase: an intro, a reading, a reveal or a ranking.
    await expect(async () => {
      const open = ana.locator('.choice:enabled').first()
      if (!(await open.isVisible())) await next(host)
      await expect(open).toBeVisible({ timeout: 1000 })
    }).toPass()
    const title = await ana.locator('.question h1').innerText()
    const form = formOf(title)
    if (form === 'pick') await expect(ana.locator('.choice img')).toHaveCount(4)
    if (form === 'name' || form === 'grey') await expect(ana.locator('.question > .flag img')).toHaveCount(1)
    const first = !forms.has(form)
    forms.add(form)
    if (first) {
      expect(await missing(ana)).toBe(0)
      await expect.poll(() => missing(host)).toBe(0)
      for (const choice of await ana.locator('.choice').all()) await expect(choice).toBeInViewport({ ratio: 1 })
      await expect(host.locator('main .items li')).toHaveCount(4)
      await whole(host, `host-flags-${form}`)
      await whole(ana, `phone-flags-${form}`)
    }
    await ana.locator('.choice').first().click()
    await expect(host.locator('.solution')).toBeVisible()
    if (first) {
      const named = form === 'story' ? 0 : 4
      await expect(host.locator('.spread img')).toHaveCount(named)
      await expect(ana.locator('.names img')).toHaveCount(named)
      await expect.poll(() => missing(host)).toBe(0)
      await whole(host, `host-flags-${form}-reveal`)
      await whole(ana, `phone-flags-${form}-reveal`)
    }
    await next(host)
  }
})
