import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import { expect } from '@playwright/test'
import { choose, join, smallLibrary, stillPhases, whole, withServer, words } from './helpers.ts'

/** The themes of the repository: a small library with the one that only a folder can fill. */
const library = smallLibrary(['fr'])
library.themes.push({ id: 'adverts', fr: 'Publicités', en: 'Adverts' })
const test = withServer({
  library,
  rules: { phases: stillPhases, kinds: { music: { questions: 2, limit: 60 } } },
})
const w = words.fr
const brands = ['Zorvane', 'Miltrup', 'Quastel', 'Brindol', 'Les Établissements Lorpina et Fils']

/** A second of silence is enough: 8 bits, 4,000 samples. */
function silence() {
  const head = Buffer.from('RIFF    WAVEfmt                     data    ')
  head.writeUInt32LE(4036, 4)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(4000, 24)
  head.writeUInt32LE(4000, 28)
  head.writeUInt16LE(1, 32)
  head.writeUInt16LE(8, 34)
  head.writeUInt32LE(4000, 40)
  return Buffer.concat([head, Buffer.alloc(4000, 128)])
}

test('[AD-05] a round of adverts from the folder of the admin', async ({ browser }) => {
  test.setTimeout(90_000)
  const context = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1600, height: 760 } })
  const host = await context.newPage()
  await host.emulateMedia({ reducedMotion: 'reduce' })
  await host.goto('/new')
  await choose(host, 'fr', ['music'])
  const own = host.getByLabel('Ma musique est sur cet ordinateur')
  const adverts = host.getByLabel('Publicités')
  await expect(host.locator('.theme').first()).toBeVisible()
  await expect(adverts).toHaveCount(0)
  await own.check()
  await expect(adverts).toBeChecked()
  await own.uncheck()
  await expect(adverts).toHaveCount(0)
  await own.check()
  await expect(adverts).toBeChecked()
  await expect(host.locator('label', { has: adverts })).toHaveAttribute('data-tip', /ton dossier de musique/)
  await host.locator('label', { has: own }).hover()
  const box = host.locator('[role=tooltip]')
  await expect(box).toContainText('Un sous-dossier « pubs », avec un fichier par marque')
  await whole(host, 'adverts-setup')
  await host.getByRole('button', { name: 'Aucun', exact: true }).click()
  await adverts.check()
  await expect(host.locator('.theme input:checked')).toHaveCount(1)
  for (let n = 8; n > 1; n--) await host.getByRole('button', { name: w.rounds }).click()
  await host.getByRole('button', { name: w.create }).click()
  await host.waitForURL(/\/host\/[A-Z]{4}$/)
  const ana = await join(browser, 'fr', host.url().slice(-4), 'Ana')
  await ana.setViewportSize({ width: 320, height: 568 })

  const folder = path(mkdtempSync(path(tmpdir(), 'quiz-adverts-')), 'Musique')
  mkdirSync(path(folder, 'pubs'), { recursive: true })
  for (const brand of brands) writeFileSync(path(folder, 'pubs', `${brand} - Le slogan.wav`), silence())
  await host.getByLabel('Choisir le dossier de musique').setInputFiles(folder)
  await expect(host.getByText('Musiques trouvées : Publicités (5).')).toBeVisible()
  await host.setViewportSize({ width: 1920, height: 1080 })
  await host.getByRole('button', { name: w.start }).click()
  const next = () => host.getByRole('button', { name: w.next, exact: true }).click()
  await next()
  await next()
  for (const page of [host, ana]) await expect(page.getByText('Quelle marque ?')).toBeVisible()
  await whole(host, 'adverts-question-host')
  await ana.getByRole('button', { name: w.four }).click()
  await expect(ana.locator('.choice')).toHaveCount(4)
  for (const text of await ana.locator('.choice').allInnerTexts()) {
    expect(brands.some((brand) => text.includes(brand))).toBe(true)
  }
  await whole(ana, 'adverts-choices-phone')
  await ana.locator('.choice').first().click()
  await expect(ana.locator('.verdict')).toBeVisible()
  await whole(host, 'adverts-reveal-host')
})
