import { expect, test } from '@playwright/test'
import { fits, join, openGame, shoot, words } from './helpers.ts'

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
