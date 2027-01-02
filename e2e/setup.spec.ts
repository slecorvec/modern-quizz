import { expect, test, type Locator, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import { offeredKinds, questionless } from '../shared/types.ts'
import {
  choose,
  join,
  kindNames,
  offeredNames,
  openGame,
  realLibrary,
  sends,
  smallLibrary,
  whole,
  withServer,
  words,
} from './helpers.ts'

test.use({ locale: 'fr-FR' })

const w = words.fr
const kinds = offeredNames('fr')

async function openSetup(page: Page) {
  await page.goto('/new')
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
}

/** The game cannot start, and the screen says why; once the choice is undone, it can. */
async function refused(page: Page) {
  await expect(page.getByRole('button', { name: w.create })).toBeDisabled()
  await expect(page.getByText(/Pas assez de questions/)).toBeVisible()
  await expect(page.getByText(/Environ \d+ min/)).toBeHidden()
}

test('[SETUP-09] a newcomer has two modes, and a code to join', async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'fr-FR' })).newPage()
  await page.goto('/')
  const modes = page.locator('main nav a')
  await expect(modes.locator('b')).toHaveText(['Quiz', 'Tier list'])
  const boxes = await modes.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()))
  expect(boxes[0]).toMatchObject({ width: boxes[1]!.width, height: boxes[1]!.height })
  await expect(page.getByRole('textbox')).toHaveCount(1)
  await expect(page.getByLabel('Code de la partie')).toBeVisible()
  // The third button changes the language of the page.
  await expect(page.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
  await expect(page.locator('main form button, main a:not(footer a)')).toHaveCount(3)
  for (const [i, address] of [/\/new$/, /\/tier-list$/].entries()) {
    await modes.nth(i).click()
    await expect(page).toHaveURL(address)
    await page.goto('/')
  }
})

test('[SETUP-01] the browser that created a game stays its admin', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1)
  const start = host.getByRole('button', { name: w.start })
  await expect(start).toBeVisible()
  await host.reload()
  await expect(start).toBeVisible()

  const context = host.context()
  await host.close()
  const back = await context.newPage()
  await back.goto('/')
  await expect(back.locator('input[type=password]')).toHaveCount(0)
  await back.getByRole('link', { name: `Revenir à ma partie ${code}` }).click()
  await join(browser, 'fr', code, 'Ana')
  await back.getByRole('button', { name: w.start }).click()
  await expect(back.getByRole('button', { name: w.pause })).toBeVisible()

  // Once the game is over, there is nothing left to go back to.
  await back.getByRole('button', { name: 'Arrêter' }).click()
  await back.getByRole('button', { name: 'Oui' }).click()
  await back.getByRole('button', { name: 'Fermer la partie' }).click()
  await back.getByRole('button', { name: 'Oui' }).click()
  await back.getByRole('link', { name: 'Nouvelle partie' }).click()
  await expect(back.getByRole('button', { name: w.create })).toBeEnabled()
  await back.goto('/')
  await expect(back.locator('main nav a')).toHaveCount(2)
  await expect(back.locator('main > a')).toHaveCount(0)
})

/** Not "Gastronomie" for "Astronomie". */
const starts = (name: string) => new RegExp(`^\\s*${RegExp.escape(name)}`)
/** A pack can have the name of a kind or of a theme. */
const kindBox = (page: Page, name: string) => page.getByRole('group', { name: 'Types de manches' }).getByLabel(name)
const packBox = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Packs de questions', includeHidden: true }).getByLabel(name)

test('[SETUP-02] the settings offered, and their first values', async ({ page }) => {
  await openSetup(page)
  const options: [name: string, on: boolean][] = [
    ['Jouer en équipes', true],
    ['Actions entre joueurs', true],
    [w.games, true],
    [w.duels, true],
    [w.tokens, false],
    [w.pot, true],
    [w.star, true],
    ['Dernière manche doublée', true],
    ['Musique et sons', true],
    ['Images', true],
    ['Vidéos', true],
    [w.guests, true],
  ]
  await expect(page.getByLabel('Nombre de manches')).toHaveText('8')
  await expect(page.getByRole('radio', { name: 'Normale' })).toBeChecked()
  for (const [name, checked] of options) await expect(page.getByLabel(name, { exact: true })).toBeChecked({ checked })

  const { themes, packs } = realLibrary()
  const line = page.getByText(`Packs de questions : ${packs.length} sur ${packs.length}`)
  await expect(packBox(page, packs[0]!.title)).toBeHidden()
  await line.click()
  const offered = {
    'Types de manches': kinds,
    // The adverts only come from a folder: [AD-05].
    Thèmes: themes.flatMap(({ id, fr }) => (id === 'adverts' ? [] : fr)),
    'Packs de questions': packs.map(({ title }) => title),
  }
  for (const kind of kinds) {
    await expect(kindBox(page, kind)).toBeChecked({ checked: kind !== kindNames.fr.ladder })
  }
  const boxes = Object.entries(offered).flatMap(([title, names]) =>
    names.map((name) => page.getByRole('group', { name: title }).getByLabel(starts(name))),
  )
  boxes.push(...options.map(([name]) => page.getByLabel(name, { exact: true })))
  await expect(page.getByRole('group', { name: 'Types de manches' }).getByRole('checkbox')).toHaveCount(
    kinds.length,
  )
  await expect(kindBox(page, kindNames.fr.sudoku)).toHaveCount(0)
  for (const kind of offeredKinds.filter(questionless)) {
    await expect(page.locator('label', { hasText: kindNames.fr[kind] })).toContainText('sans thème')
  }
  for (const box of boxes) {
    const before = await box.isChecked()
    await box.setChecked(!before)
    await box.setChecked(before)
  }

  await packBox(page, packs[0]!.title).uncheck()
  await expect(page.locator('summary')).toHaveText(
    `Packs de questions : ${packs.length - 1} sur ${packs.length}, sources et licences`,
  )
  const shown = page.getByRole('group', { name: 'Packs de questions' })
  for (const { title, licence, attribution } of packs) {
    await expect(shown.locator('label', { hasText: title })).toContainText(licence)
    if (attribution) await expect(page.getByText(attribution).first()).toBeVisible()
  }
  expect(packs.filter(({ attribution }) => attribution).length).toBeGreaterThanOrEqual(3)
})

for (const [locale, create] of [
  ['fr-FR', words.fr.create],
  ['en-GB', words.en.create],
] as const) {
  test(`[SETUP-14] the whole setup at once on a laptop, in ${locale}`, async ({ browser }) => {
    const page = await browser.newPage({ locale, viewport: { width: 1600, height: 760 } })
    await page.goto('/new')
    await expect(page.getByRole('button', { name: create })).toBeInViewport({ ratio: 1 })
    await expect(page.locator('footer')).toBeInViewport({ ratio: 1 })
    const { packs } = realLibrary()
    const count = locale === 'fr-FR' ? `${packs.length} sur ${packs.length}` : `${packs.length} of ${packs.length}`
    await expect(page.locator('footer summary')).toContainText(count)
    await expect(page.locator('footer input, footer details p').filter({ visible: true })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(760)
  })
}

const months =
  'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ')
test('[SETUP-15] the duration at the top, the sources at the bottom', async ({ page }) => {
  await openSetup(page)
  await page.locator('footer summary').click()
  const sourced = realLibrary().packs.filter(({ attribution }) => attribution)
  const footer = page.locator('footer details p')
  // Whole lines: two packs of the same source begin with the same words.
  await expect(footer).toHaveText(
    sourced.map(({ attribution, extracted }) => {
      const [year, month, day] = extracted!.split('-').map(Number)
      return `${attribution} Questions extraites le ${day} ${months[month! - 1]} ${year}.`
    }),
  )
  for (const width of [1600, 390]) {
    await page.setViewportSize({ width, height: 800 })
    const line = page.locator('.line', { has: page.getByLabel('Nombre de manches') })
    await expect(line).toContainText(/Environ \d+ min/)
    const top = async (target: Locator) => (await target.boundingBox())!
    const first = page.locator('section fieldset').first()
    expect((await top(line)).y).toBeLessThan((await top(first)).y)
    const { y, height } = await top(page.locator('section'))
    expect((await top(page.locator('footer'))).y).toBeGreaterThanOrEqual(y + height)
  }
})

test('[SETUP-07] no kind, then no theme: the game cannot start', async ({ page }) => {
  await openSetup(page)
  for (const kind of kinds) await kindBox(page, kind).uncheck()
  await refused(page)
  for (const kind of kinds) await kindBox(page, kind).check()
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
  const themes = page.getByRole('group', { name: 'Thèmes' })
  for (const { id, fr } of realLibrary().themes) {
    // The adverts only come from a folder: [AD-05].
    if (id !== 'adverts') await themes.getByLabel(starts(fr)).uncheck()
  }
  await refused(page)
})

for (const refusal of ['any access', 'writing'] as const) {
  test(`[SETUP-11] a browser that refuses to keep data: ${refusal}`, async ({ page }) => {
    await page.addInitScript((refusal) => {
      const refuse = () => {
        throw new DOMException('Refused by the test', 'SecurityError')
      }
      if (refusal === 'writing') Storage.prototype.setItem = refuse
      else Object.defineProperty(window, 'localStorage', { get: refuse })
    }, refusal)
    const sent: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST') sent.push(request.url())
    })
    await openSetup(page)
    await page.getByRole('button', { name: w.create }).click()
    await expect(page.getByRole('alert')).toContainText('Ce navigateur refuse de garder des données')
    await expect(page).toHaveURL(/\/new$/)
    expect(sent).toEqual([])
  })
}

for (const [lang, locale] of [
  ['fr', 'fr-FR'],
  ['en', 'en-GB'],
] as const) {
  test(`[UI-01] the screens before the lobby, in ${lang}`, async ({ browser }) => {
    const { code } = await openGame(browser, lang, 1)
    const page = await browser.newPage({ locale })
    const screens = { home: '/', join: `/${code}` }
    for (const [name, address] of Object.entries(screens)) {
      await page.goto(address)
      await expect(page.locator('main input')).toBeVisible()
      await whole(page, `${name}-${lang}`)
    }
    await page.goto('/new')
    await expect(page.getByRole('button', { name: words[lang].create })).toBeEnabled()
    await whole(page, `setup-${lang}`)
  })
}

const twoPacks = withServer({ library: smallLibrary(['fr', 'en']) })
twoPacks('[SETUP-02] the language of the questions can be set', async ({ page }) => {
  await openSetup(page)
  const group = page.getByRole('group', { name: 'Langue des questions' })
  await expect(group.getByRole('radio', { name: 'Français' })).toBeChecked()
  await expect(group.getByRole('radio', { name: 'Anglais' })).toBeEnabled()
})

twoPacks('[SETUP-07] English once its only pack is switched off', async ({ page }) => {
  await openSetup(page)
  await page.getByRole('radio', { name: 'Anglais' }).check()
  await expect(page.getByRole('button', { name: w.create })).toBeEnabled()
  await page.locator('footer summary').click()
  await page.getByLabel('Pack en').uncheck()
  await refused(page)
})

test('[SETUP-13] sudoku alone, from an older setup page', async ({ page, browser }) => {
  await openSetup(page)
  const { sudoku } = kindNames.fr
  await sends(page, ({ games: _, ...older }) => ({ ...older, kinds: ['sudoku'], themes: [], packs: [] }))
  await page.getByRole('button', { name: w.create }).click()
  await page.waitForURL(/\/host\/[A-Z]{4}$/)
  await join(browser, 'fr', page.url().slice(-4), 'Ana')
  await page.getByRole('button', { name: w.start }).click()
  await expect(page.locator('.big h1')).toHaveText(sudoku)
})

const usual = withServer({ rules: { phases: { plan: 0 } } })
usual('[SETUP-04] the duration follows the number of rounds', async ({ page }) => {
  await openSetup(page)
  for (const kind of kinds) if (kind !== kindNames.fr.truefalse) await kindBox(page, kind).uncheck()
  await page.getByLabel(w.games).uncheck()
  await page.getByLabel(w.star).uncheck()
  const minutes = async () =>
    Number(/Environ (\d+) min/.exec(await page.getByText(/Environ/).innerText())![1])
  expect(Math.abs((await minutes()) - 111)).toBeLessThanOrEqual(1)
  for (let n = 8; n > 4; n--) await page.getByRole('button', { name: w.rounds }).click()
  expect(Math.abs((await minutes()) - 56)).toBeLessThanOrEqual(1)
})

const time = (page: Page, name: string) => page.locator('.break', { hasText: name })
usual('[SETUP-02] the breaks, a minute then two', async ({ page }) => {
  await openSetup(page)
  await expect(time(page, 'Après chaque question').locator('output')).toHaveText('1 min')
  await expect(time(page, 'Entre deux jeux').locator('output')).toHaveText('2 min')
})

withServer({ rules: { phases: { plan: 0 }, kinds: { truefalse: { questions: 2 } } } })(
  '[SETUP-25] the breaks follow what is chosen',
  async ({ page, browser }) => {
    await openSetup(page)
    await choose(page, 'fr', ['truefalse'])
    const minutes = async () =>
      Number(/Environ (\d+) min/.exec(await page.getByText(/Environ/).innerText())![1])
    const question = time(page, 'Après chaque question')
    const round = time(page, 'Entre deux jeux')
    const shorter = question.getByRole('button', { name: 'Plus court' })
    const longer = round.getByRole('button', { name: 'Plus long' })
    let before = await minutes()
    for (const said of ['45 s', '30 s', '20 s', '15 s', '10 s', '5 s']) {
      await shorter.click()
      await expect(question.locator('output')).toHaveText(said)
    }
    await expect(shorter).toBeDisabled()
    expect(await minutes()).toBeLessThan(before)
    before = await minutes()
    for (const said of ['3 min', '4 min', '5 min']) {
      await longer.click()
      await expect(round.locator('output')).toHaveText(said)
    }
    await expect(longer).toBeDisabled()
    expect(await minutes()).toBeGreaterThan(before)

    await page.getByRole('button', { name: w.create }).click()
    await page.waitForURL(/\/host\/[A-Z]{4}$/)
    const ana = await join(browser, 'fr', page.url().slice(-4), 'Ana')
    const next = page.getByRole('button', { name: w.next, exact: true })
    await page.getByRole('button', { name: w.start }).click()
    await expect(page.locator('.big h1')).toBeVisible()
    await next.click()
    await expect(page.locator('h1.question')).toBeVisible()
    await next.click()
    await ana.getByRole('button', { name: w.pass, exact: true }).click()
    await expect(page.locator('.solution')).toBeVisible()
    const start = Date.now()
    await expect(page.getByText('Question 2/2')).toBeVisible({ timeout: 15_000 })
    const lasted = (Date.now() - start) / 1000
    expect(lasted).toBeGreaterThan(3.5)
    expect(lasted).toBeLessThan(8)
  },
)

test('[UI-20] the source code can be found from the first pages', async ({ page, browser }) => {
  const link = (page: Page) => page.getByRole('link', { name: 'Code source sur GitHub' })
  const { code } = await openGame(browser, 'fr', 1)
  for (const address of ['/', '/new', `/${code}`]) {
    await page.goto(address)
    await expect(link(page)).toHaveAttribute('href', 'https://github.com/slecorvec/modern-quizz')
    await expect(link(page)).toHaveAttribute('rel', /noopener/)
    await expect(link(page)).toHaveAttribute('target', '_blank')
    await expect(link(page).locator('..')).toHaveText(/^\s*source :\s*$/)
    await expect(link(page).locator('svg')).toBeVisible()
    const { width, height } = (await link(page).boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(48)
    // At the bottom of the page: nothing below it.
    const under = await link(page).evaluate((a) => {
      const { bottom } = a.getBoundingClientRect()
      return [...document.querySelectorAll('button, input, h1, h2')].filter((e) => e.checkVisibility({ contentVisibilityAuto: true }) && e.getBoundingClientRect().top > bottom).length
    })
    expect(under, address).toBe(0)
  }
})

usual('[SETUP-16] the number of questions of each kind', async ({ page, browser }) => {
  await openSetup(page)
  await expect(page.getByLabel(w.oneTheme)).not.toBeChecked()
  await expect(page.getByLabel('Difficulté qui s’adapte')).toBeChecked()
  const line = (name: string) => page.locator('.kind', { has: page.getByLabel(name) })
  const count = (name: string) => line(name).locator('output')
  const { truefalse, ladder, chain } = kindNames.fr
  await kindBox(page, ladder).check()
  for (const kind of kinds) await expect(count(kind)).toHaveCount([ladder, chain].includes(kind) ? 0 : 1)
  await expect(count(truefalse)).toHaveText('10')
  const minutes = async () =>
    Number(/Environ (\d+) min/.exec(await page.getByText(/Environ/).innerText())![1])

  for (const kind of kinds) if (kind !== truefalse) await kindBox(page, kind).uncheck()
  const usual = await minutes()
  await line(truefalse).getByRole('button', { name: 'Une question de plus' }).click()
  await expect(count(truefalse)).toHaveText('11')
  expect(await minutes()).toBeGreaterThan(usual)
  for (const left of ['10', '9']) {
    await line(truefalse).getByRole('button', { name: 'Une question de moins' }).click()
    await expect(count(truefalse)).toHaveText(left)
  }
  expect(await minutes()).toBeLessThan(usual)
  await kindBox(page, truefalse).uncheck()
  await expect(count(truefalse)).toHaveCount(0)
  await kindBox(page, truefalse).check()
  await expect(count(truefalse)).toHaveText('9')

  for (const [name, wanted] of [['Court', '5'], ['Long', '15'], ['Moyen', '10']] as const) {
    const button = page.getByRole('button', { name: new RegExp(`^${name} `) })
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(count(truefalse)).toHaveText(wanted)
  }
  for (let n = 10; n > 3; n--) {
    await line(truefalse).getByRole('button', { name: 'Une question de moins' }).click()
  }
  await page.getByRole('button', { name: w.create }).click()
  await page.waitForURL(/\/host\/[A-Z]{4}$/)
  await join(browser, 'fr', page.url().slice(-4), 'Ana')
  await page.getByRole('button', { name: w.start }).click()
  await expect(page.getByText('Question 1/3')).toBeVisible()
})

test('[SETUP-17] each element explains itself', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 760 })
  await openSetup(page)
  await page.locator('footer summary').click()
  const tip = page.getByRole('tooltip')
  await expect(tip).toHaveCount(0)
  const group = (name: string) => page.getByRole('group', { name })
  const cases: [Locator, RegExp][] = [
    [page.getByLabel(w.oneTheme), /un seul thème/],
    [page.getByRole('radio', { name: 'Difficile' }), /niveau 3-5 sur 5/],
    [kindBox(page, kindNames.fr.hints), /Quatre indices, un seul essai/],
    [group('Thèmes').getByLabel('Géographie'), /questions avec ces réglages.*Vrai ou faux/],
    [group('Packs').getByLabel('OpenQuizzDB'), /questions dans la langue choisie/],
  ]
  for (const [control, text] of cases) {
    // Once the box of the element before is there, the next one can still be reached.
    await control.hover()
    await expect(tip).toHaveText(text)
    await expect(control).toHaveAccessibleDescription(text)
    await expect(tip).toBeInViewport({ ratio: 1 })
  }
  // Every control of the page is explained.
  const silent = await page
    .locator('section, footer')
    .locator('input, button')
    .evaluateAll((all) => all.filter((one) => !one.closest('[data-tip]')).length)
  expect(silent).toBe(0)
  await page.mouse.move(0, 0)
  await expect(tip).toHaveCount(0)

  await page.getByRole('button', { name: w.rounds }).focus()
  await page.keyboard.press('Tab')
  await expect(tip).toHaveText(/série de questions/)
  const difficult = page.getByRole('radio', { name: 'Normale' })
  for (let i = 0; i < 10 && !(await difficult.evaluate((one) => one === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(difficult).toHaveAccessibleDescription(/niveau 1-3/)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(difficult).toHaveAccessibleDescription('')
  // The number of questions says of which kind it is, before what it does.
  const more = page.locator('.kind').first().getByRole('button', { name: 'Une question de plus' })
  await more.hover()
  await expect(tip).toHaveText(/nombre de questions/)
})

test('[SETUP-17] a box never leaves a small screen, and a finger opens none', async ({ browser }) => {
  // One box after the other, each with its delay.
  test.setTimeout(180_000)
  const small = { width: 320, height: 568 }
  const page = await browser.newPage({ locale: 'fr-FR', viewport: small })
  await openSetup(page)
  await page.locator('footer summary').click()
  for (const label of await page.locator('[data-tip]').all()) {
    await label.hover()
    const tip = page.getByRole('tooltip')
    await expect(tip).toHaveText((await label.getAttribute('data-tip'))!)
    const { x, y, width, height } = (await tip.boundingBox())!
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(0)
    expect(x + width).toBeLessThanOrEqual(small.width)
    expect(y + height).toBeLessThanOrEqual(small.height)
  }
  // The box stays with the element that has the focus, which the page may take away.
  await page.mouse.move(0, 0)
  await page.getByRole('group', { name: 'Packs' }).getByRole('checkbox').last().focus()
  await page.keyboard.press('Shift+Tab')
  const tip = page.getByRole('tooltip')
  await expect(tip).toBeVisible()
  for (const top of [0, 100_000]) {
    await page.evaluate((top) => scrollTo(0, top), top)
    await expect(tip).toBeInViewport({ ratio: 1 })
  }
  const context = await browser.newContext({
    locale: 'fr-FR',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const phone = await context.newPage()
  await openSetup(phone)
  const option = phone.getByLabel(w.oneTheme)
  await option.tap()
  await expect(option).toBeChecked()
  await phone.waitForTimeout(800)
  await expect(phone.getByRole('tooltip')).toHaveCount(0)
})

const nowhere = { MUSIC_DIR: '/nowhere', VIDEOS_DIR: '/nowhere' }
const serverMedia = (page: Page) => page.getByLabel('Mes médias sont sur le serveur')

withServer({ library: smallLibrary(), folders: nowhere })(
  '[OWN-10] folders of the server that cannot be read: a warning, and nothing to tick',
  async ({ page }) => {
    await openSetup(page)
    await expect(serverMedia(page)).toBeDisabled()
    await expect(serverMedia(page)).not.toBeChecked()
    await expect(page.getByText(/inaccessibles/)).toContainText('inaccessibles : musiques et vidéos.')
    // The music of this computer does not depend on them.
    await expect(page.getByLabel('Ma musique est sur cet ordinateur')).toBeEnabled()
    await whole(page, 'setup-no-access')
    await page.getByRole('button', { name: w.create }).click()
    await expect(page.getByRole('button', { name: w.start })).toBeVisible()
  },
)

const small = smallLibrary()
const ownPack = { ...small.packs[0]!, name: 'my-videos', title: 'My videos' }
withServer({ library: new Library(small.themes, [...small.packs, ownPack]), folders: { VIDEOS_DIR: import.meta.dirname } })(
  '[OWN-10] the media of the server, all at once',
  async ({ page }) => {
    await openSetup(page)
    await expect(serverMedia(page)).toBeChecked()
    await expect(page.getByText(/inaccessibles/)).toHaveCount(0)
    await page.locator('footer summary').click()
    await serverMedia(page).uncheck()
    await expect(page.getByLabel('My videos')).not.toBeChecked()
    await serverMedia(page).check()
    await expect(page.getByLabel('My videos')).toBeChecked()
  },
)

test('[OWN-10] nothing about the folders of a server that has none', async ({ page }) => {
  await openSetup(page)
  await expect(serverMedia(page)).toHaveCount(0)
})
