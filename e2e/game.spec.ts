import { expect, test, type Browser, type Page } from '@playwright/test'

type Lang = 'fr' | 'en'
const words = {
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

async function shoot(page: Page, name: string) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

/** Nothing may stick out sideways, whatever the width. */
async function fits(page: Page, name: string) {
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

async function openGame(browser: Browser, lang: Lang, rounds: number, without: string[] = []) {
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

async function join(browser: Browser, lang: Lang, code: string, nick: string) {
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

for (const lang of ['fr', 'en'] as const) {
  test(`a full game, in ${lang}`, async ({ browser }) => {
    const w = words[lang]
    const { host, code } = await openGame(browser, lang, 3)
    const ana = await join(browser, lang, code, 'Ana')
    const bob = await join(browser, lang, code, 'Bobby-Long-Name1')
    await expect(host.getByText('Bobby-Long-Name1')).toBeVisible()
    await fits(host, `lobby-${lang}`)
    await fits(ana, `joined-${lang}`)
    await host.getByRole('button', { name: w.start }).click()

    const seen = new Set<string>()
    let questions = 0
    while (!(await host.locator('.podium').isVisible())) {
      const pass = ana.getByRole('button', { name: w.pass, exact: true })
      const ranking = host.locator('.choice')
      const podium = host.locator('.podium')
      await expect(async () => {
        const ready = [pass.isEnabled({ timeout: 100 }).catch(() => false)]
        ready.push(ranking.isVisible(), podium.isVisible())
        expect(await Promise.all(ready)).toContain(true)
      }).toPass({ intervals: [100], timeout: 15_000 })
      if (await podium.isVisible()) break
      if (await ranking.isVisible()) {
        await fits(host, `ranking-${lang}`)
        await fits(ana, `ranked-${lang}`)
        await host.getByRole('button', { name: w.next, exact: true }).click()
        await expect(ranking).toBeHidden()
        continue
      }
      questions++
      await expect(pass).toBeEnabled()
      const kind = (await ana.locator('.risks').isVisible())
        ? 'risk'
        : (await ana.locator('.hints').isVisible())
          ? 'hints'
          : 'truefalse'
      if (!seen.has(kind)) {
        await fits(host, `${kind}-host-${lang}`)
        await fits(ana, `${kind}-${lang}`)
      }
      if (kind === 'risk') {
        await ana.getByRole('button', { name: w.four }).click()
        if (!seen.has(kind)) await fits(ana, `four-${lang}`)
        await ana.locator('.choice').first().click()
      } else if (kind === 'hints') {
        await ana.getByRole('textbox').fill('xyz')
        await ana.getByRole('textbox').press('Enter')
      } else {
        await ana.locator('.choice').first().click()
      }
      await expect(ana.getByText(w.sent)).toBeVisible()
      await bob.getByRole('button', { name: w.pass, exact: true }).click()
      await expect(ana.getByText(w.answer)).toBeVisible()
      if (!seen.has(kind)) {
        await fits(host, `${kind}-reveal-host-${lang}`)
        await fits(ana, `${kind}-reveal-${lang}`)
      }
      seen.add(kind)
      await host.getByRole('button', { name: w.next, exact: true }).click()
      await expect(ana.getByText(w.answer)).toBeHidden()
    }
    expect([...seen].sort()).toEqual(['hints', 'risk', 'truefalse'])
    expect(questions).toBe(5)
    await fits(host, `podium-${lang}`)
    await fits(ana, `end-${lang}`)
  })
}

test('a reloaded phone and a pause', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const ana = await join(browser, 'fr', code, 'Ana')
  await ana.reload()
  await expect(ana.getByRole('heading', { name: 'Ana' })).toBeVisible()

  await host.getByRole('button', { name: 'Lancer la partie' }).click()
  const pass = ana.getByRole('button', { name: 'Passer' })
  await expect(pass).toBeEnabled()
  await host.getByRole('button', { name: 'Pause' }).click()
  await expect(ana.getByRole('heading', { name: 'Pause' })).toBeVisible()
  await expect(pass).toBeHidden()
  await ana.reload()
  await expect(ana.getByRole('heading', { name: 'Pause' })).toBeVisible()
  await host.getByRole('button', { name: 'Reprendre' }).click()
  await pass.click()
  await expect(ana.getByText('La bonne réponse')).toBeVisible()

  const flag = host.getByRole('button', { name: 'Signaler la question précédente' })
  await host.getByRole('button', { name: 'Pause' }).click()
  await expect(host.getByRole('heading', { name: 'Pause' })).toBeVisible()
  await expect(ana.getByText('La bonne réponse')).toBeVisible()
  await flag.click()
  await expect(flag).toContainText('Signalée')
  await host.getByRole('button', { name: 'Ambiguë' }).click()
  await expect(host.getByRole('button', { name: 'Ambiguë' })).toBeHidden()
})

test('the choice of risk survives a reload', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, ['Vrai ou faux', 'Quatre indices'])
  const ana = await join(browser, 'fr', code, 'Ana')
  await host.getByRole('button', { name: 'Lancer la partie' }).click()
  await ana.getByRole('button', { name: '2 choix' }).click()
  await expect(ana.locator('.choice')).toHaveCount(2)
  await ana.reload()
  await expect(ana.locator('.choice')).toHaveCount(2)
  await expect(ana.getByRole('button', { name: '4 choix' })).toBeHidden()
})

test('wrong password, wrong code', async ({ page }) => {
  await page.goto('/admin')
  await page.locator('input').fill('not the secret')
  await page.locator('form button').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.goto('/ZZZZ')
  await expect(page.locator('h1')).toBeVisible()
})
