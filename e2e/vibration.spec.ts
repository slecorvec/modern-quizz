import { expect, type Browser, type Page } from '@playwright/test'
import { accepted, acceptance, join, openGame, smallLibrary, stillPhases, whole, withServer, words } from './helpers.ts'

const w = words.fr
const test = withServer({
  library: smallLibrary(),
  rules: {
    phases: { ...stillPhases, resume: 1 },
    kinds: { truefalse: { questions: 2, limit: 60 }, risk: { questions: 1, limit: 15 } },
  },
})
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const next = (host: Page) => button(host, w.next).click()
const revealed = (page: Page) => expect(page.locator('.solution')).toBeVisible()
const turn = (page: Page) => page.getByRole('switch', { name: 'Vibrations' })

/** What the page asks the phone for: each time, pulses and silences in milliseconds. */
const spy = (page: Page) =>
  page.addInitScript(() => {
    const felt: number[][] = []
    Object.assign(window, { felt })
    navigator.vibrate = (pattern) => felt.push([pattern].flat() as number[]) > 0
  })
const felt = (page: Page) =>
  page.evaluate(() => (window as unknown as { felt: number[][] }).felt.splice(0))
const counts = async (page: Page) => (await felt(page)).map(({ length }) => (length + 1) / 2)

/** From the intro or a reveal to answers that can be given. */
async function opened(host: Page, phones: Page[]) {
  await next(host)
  await expect(host.locator('h1.question:not(.small)')).toBeVisible()
  await next(host)
  for (const phone of phones) await expect(button(phone, w.pass)).toBeEnabled()
}

test('[UI-16] an attack is felt by the side attacked, and by nobody else', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const phones: Page[] = []
  for (const nick of ['Ana', 'Alex', 'Lou', 'Max']) phones.push(await join(browser, 'fr', code, nick, spy))
  const [ana, alex, lou, max] = phones as [Page, Page, Page, Page]
  await ana.getByLabel('Nom de l’équipe').fill('Rouges')
  await button(ana, 'Créer l’équipe').click()
  await alex.getByRole('button', { name: 'Rejoindre Rouges' }).click()
  await expect(alex.getByRole('heading', { name: 'Rouges' })).toBeVisible()
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await button(host, 'Joueurs').click()
  const names = host.getByRole('dialog', { name: 'Joueurs' }).getByRole('textbox')
  await expect(names.first()).toBeVisible()
  const add = async (name: string, times: number) => {
    const values = await names.evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value))
    const field = (await names.nth(values.indexOf(name)).elementHandle())!
    const item = (await field.evaluateHandle((e) => e.closest('li')!)).asElement()!
    for (let n = 0; n < times; n++) await (await item.$('button:text-is("+25")'))!.click()
  }
  await add('Rouges', 8)
  await add('Lou', 4)
  await button(host, 'Fermer').click()
  const pass = () => Promise.all(phones.map((phone) => button(phone, w.pass).click()))
  await opened(host, phones)
  await pass()
  for (const phone of phones) await revealed(phone)
  for (const phone of phones) expect(await counts(phone)).toEqual([2])

  const act = lou.locator('.action:not([role=status])')
  await act.getByRole('button', { name: 'Voler' }).click()
  await act.getByRole('button', { name: 'Rouges' }).click()
  await expect(lou.locator('.action[role=status]')).toBeVisible()
  // Nobody is told beforehand, not even like this.
  for (const phone of phones) expect(await counts(phone)).toEqual([])
  await opened(host, phones)
  for (const phone of phones) expect(await counts(phone)).toEqual([2])
  await pass()
  for (const phone of phones) await revealed(phone)
  for (const phone of [ana, alex]) expect(await counts(phone)).toEqual([3])
  for (const phone of [lou, max]) expect(await counts(phone)).toEqual([])
})

/** Firefox on Android, on the page to join a game. */
async function onFirefox(browser: Browser, code: string) {
  const page = await (await browser.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 844 } })).newPage()
  await page.addInitScript(() => {
    const value = 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'
    Object.defineProperty(navigator, 'userAgent', { value })
  })
  await page.goto(`/${code}`)
  return page
}

test('[UI-17] the switch of the vibrations', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const ana = await join(browser, 'fr', code, 'Ana', spy)
  await expect(turn(ana)).toBeChecked()
  await expect(ana.getByRole('main').getByText('Tu ne sens rien ?')).toBeVisible()
  await whole(ana, 'vibrations-lobby')
  await turn(ana).click()
  await expect(turn(ana)).not.toBeChecked()
  expect(await felt(ana)).toEqual([])
  await ana.reload()
  await expect(turn(ana)).not.toBeChecked()

  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await opened(host, [ana])
  await button(ana, w.pass).click()
  await revealed(ana)
  expect(await felt(ana)).toEqual([])
  await button(ana, 'Menu').click()
  await turn(ana).click()
  expect(await counts(ana)).toEqual([2])
  await whole(ana, 'vibrations-menu')
  await button(ana, 'Fermer').click()
  await opened(host, [ana])
  expect(await counts(ana)).toEqual([2])

  // An iPhone, then Firefox on Android, whose old versions say yes and never vibrate.
  const { code: other } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const iphone = await join(browser, 'fr', other, 'Bob', (page) =>
    page.addInitScript(() => Object.defineProperty(navigator, 'vibrate', { value: undefined })),
  )
  const firefox = await onFirefox(browser, other)
  await button(firefox, 'Rester sur Firefox').click()
  await firefox.getByLabel(w.nickname).fill('Cleo')
  await button(firefox, w.play).click()
  for (const phone of [iphone, firefox]) {
    await expect(phone.getByRole('main').getByText('Garde ce code')).toBeVisible()
    await expect(turn(phone)).toHaveCount(0)
  }
  const chrome = (phone: Page) => phone.getByRole('main').getByText('Ouvre la partie dans Chrome')
  await expect(chrome(firefox)).toBeVisible()
  await expect(chrome(iphone)).toHaveCount(0)
})

test('[UI-24] Firefox on Android is sent to Chrome before a place is taken', async ({ browser }) => {
  const { code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const phone = await onFirefox(browser, code)
  const popup = phone.getByRole('dialog', { name: 'Firefox ne fait pas vibrer' })
  await expect(popup).toBeVisible()
  const link = popup.getByRole('link', { name: 'Ouvrir dans Chrome' })
  const { host } = new URL(phone.url())
  const target = `intent://${host}/${code}#Intent;scheme=http;package=com.android.chrome;end`
  await expect(link).toHaveAttribute('href', target)
  await whole(phone, 'firefox-popup')
  await button(phone, 'Rester sur Firefox').click()
  await expect(popup).toBeHidden()
  // The message stays on the page, with its link.
  await expect(phone.getByRole('main').getByText('mais pas avec Firefox')).toBeVisible()
  await expect(phone.getByRole('link', { name: 'Ouvrir dans Chrome' })).toHaveAttribute('href', target)
  await whole(phone, 'firefox-join')

  await phone.reload()
  await expect(phone.getByLabel(w.nickname)).toBeVisible()
  await expect(popup).toBeHidden()
  const { code: second } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  await phone.goto(`/${second}`)
  await expect(popup).toBeVisible()
  // Another browser is told nothing.
  const ana = await join(browser, 'fr', second, 'Ana', spy)
  await expect(ana.getByRole('link', { name: 'Ouvrir dans Chrome' })).toHaveCount(0)
})

test('[UI-18] a real browser accepts to vibrate', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['truefalse'])
  const ana = await join(browser, 'fr', code, 'Ana', acceptance)
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  for (const _ of [1, 2]) {
    await opened(host, [ana])
    expect(await accepted(ana)).toEqual([true])
    await button(ana, w.pass).click()
    await revealed(ana)
  }
  expect(await accepted(ana)).toEqual([])
})

test('[UI-19] a reminder near the end for who has not answered', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['risk'])
  const ana = await join(browser, 'fr', code, 'Ana', spy)
  const bob = await join(browser, 'fr', code, 'Bob', spy)
  await button(host, w.start).click()
  await expect(host.locator('.big h1')).toBeVisible()
  await opened(host, [ana, bob])
  await button(bob, w.pass).click()
  // The time runs out by itself.
  await expect(ana.locator('.solution')).toBeVisible({ timeout: 30_000 })
  const [open, hurry, ...more] = await felt(ana)
  expect(open).toHaveLength(3)
  expect(hurry).toHaveLength(1)
  expect(hurry![0]).toBeGreaterThan(open![0]!)
  expect(more).toEqual([])
  expect(await counts(bob)).toEqual([2])
})
