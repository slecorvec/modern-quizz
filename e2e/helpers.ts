import { expect, type Browser, type Page } from '@playwright/test'

export type Lang = 'fr' | 'en'
export const words = {
  fr: {
    password: 'Mot de passe du serveur',
    enter: 'Entrer',
    create: 'Créer la partie',
    nickname: 'Ton pseudo',
    play: 'Jouer',
    start: 'Lancer la partie',
    next: 'Suivant',
    flag: 'Signaler la question précédente',
    flagged: 'Signalée',
    four: '4 choix',
    pass: 'Passer',
    sent: 'Réponse envoyée',
    passed: 'Tu passes',
    answer: 'La bonne réponse',
    pause: 'Pause',
    resume: 'Reprendre',
    rounds: '−1',
  },
  en: {
    password: 'Server password',
    enter: 'Enter',
    create: 'Create the game',
    nickname: 'Your nickname',
    play: 'Play',
    start: 'Start the game',
    next: 'Next',
    flag: 'Flag the previous question',
    flagged: 'Flagged',
    four: '4 choices',
    pass: 'Pass',
    sent: 'Answer sent',
    passed: 'You passed',
    answer: 'The right answer',
    pause: 'Pause',
    resume: 'Resume',
    rounds: '−1',
  },
}
const locale = { fr: 'fr-FR', en: 'en-GB' }
const shots = process.env['SHOTS']
const sizes = [
  { width: 320, height: 568 },
  { width: 768, height: 1024 },
  { width: 1920, height: 1080 },
]

export async function shoot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

/** Nothing may stick out sideways, whatever the width. */
export async function fits(page: Page, name: string) {
  const before = page.viewportSize()!
  for (const size of sizes) {
    await page.setViewportSize(size)
    const extra = await page.evaluate(() => {
      const width = document.documentElement.clientWidth
      const out = [...document.querySelectorAll('#app *')].filter(
        (e) => e.getBoundingClientRect().right > width + 1 && e.checkVisibility(),
      )
      return { scroll: document.documentElement.scrollWidth - width, out: out.map((e) => e.className) }
    })
    expect(extra, `${name} at ${size.width}`).toEqual({ scroll: 0, out: [] })
    await shoot(page, `${name}-${size.width}`)
  }
  await page.setViewportSize(before)
  if (name.includes('host')) await expect(page.locator('nav')).toBeInViewport({ ratio: 1 })
}

export async function openGame(browser: Browser, lang: Lang, rounds: number, without: string[] = []) {
  const w = words[lang]
  const host = await (
    await browser.newContext({ locale: locale[lang], viewport: { width: 1280, height: 720 } })
  ).newPage()
  await host.goto('/admin')
  await host.getByLabel(w.password).fill('e2e secret')
  await host.getByRole('button', { name: w.enter }).click()
  await expect(host.getByRole('button', { name: w.create })).toBeEnabled()
  for (let n = 8; n > rounds; n--) await host.getByRole('button', { name: w.rounds }).click()
  for (const kind of without) await host.getByLabel(kind).uncheck()
  if (rounds === 3) await fits(host, `setup-${lang}`)
  await host.getByRole('button', { name: w.create }).click()
  await host.waitForURL(/\/host\/[A-Z]{4}$/)
  return { host, code: host.url().slice(-4) }
}

export async function join(browser: Browser, lang: Lang, code: string, nick: string) {
  const phone = await (
    await browser.newContext({
      locale: locale[lang],
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
  ).newPage()
  await phone.goto(`/${code}`)
  await phone.getByLabel(words[lang].nickname).fill(nick)
  await phone.getByRole('button', { name: words[lang].play }).click()
  await expect(phone.getByRole('heading', { name: nick })).toBeVisible()
  return phone
}
