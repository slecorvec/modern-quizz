import { expect, type Browser, type Locator, type Page } from '@playwright/test'
import { Library } from '../server/library.ts'
import { solve } from '../shared/sudoku.ts'
import type { Kind, Question } from '../shared/types.ts'
import {
  join,
  kindNames,
  openGame,
  realLibrary,
  smallAnswers,
  smallFits,
  smallItems,
  smallLibrary,
  stillPhases,
  whole,
  withServer,
  words,
} from './helpers.ts'

const w = words.fr
const next = (host: Page) => host.getByRole('button', { name: w.next, exact: true }).click()
const button = (phone: Page, name: string) => phone.getByRole('button', { name, exact: true })
const send = (phone: Page) => phone.getByRole('button', { name: /^Envoyer/ })

const library = smallLibrary()

/** One question in each round, and phases that wait for the admin. */
const server = (limit: number) =>
  withServer({
    library,
    rules: {
      phases: stillPhases,
      kinds: Object.fromEntries(
        Object.keys(kindNames.fr).map((kind) => [kind, { questions: 1, limit }]),
      ),
    },
  })
const test = server(60)
const short = server(12)

async function begin(browser: Browser, kind: Kind, nicks: string[], difficulty?: string) {
  const { host, code } = await openGame(browser, 'fr', 1, [], [kind], difficulty)
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, 'fr', code, nick))
  await host.getByRole('button', { name: w.start }).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames.fr[kind])
  await next(host)
  await unlock(host, phones)
  return { host, phones }
}
/** From the reading of a question to its answers. */
async function unlock(host: Page, phones: Page[]) {
  await expect(host.locator('h1.question')).toBeVisible()
  await next(host)
  for (const phone of phones) await expect(button(phone, w.pass)).toBeEnabled()
}

test('[UI-21] a locked field does not take the focus, then the keyboard is watched', async ({ browser }) => {
  const { host, code } = await openGame(browser, 'fr', 1, [], ['estimate'])
  const told: boolean[] = []
  const ana = await join(browser, 'fr', code, 'Ana', async (page) => {
    page.on('websocket', (socket) =>
      socket.on('framesent', ({ payload }) => {
        const message = JSON.parse(String(payload)) as { type: string; of?: string; ok: boolean }
        if (message.type === 'notice' && message.of === 'keyboard') told.push(message.ok)
      }),
    )
  })
  await host.getByRole('button', { name: w.start }).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames.fr.estimate)
  await next(host)
  const field = ana.getByRole('textbox')
  await expect(field).toBeDisabled()
  const { x, y, width, height } = (await field.boundingBox())!
  await ana.touchscreen.tap(x + width / 2, y + height / 2)
  await expect(field).not.toBeFocused()
  await unlock(host, [ana])
  await field.tap()
  await expect(field).toBeFocused()
  // This browser has no keyboard to show: the page sees that it is missing.
  await expect.poll(() => told).toEqual([false])

  // A keyboard takes its room: it has come, and what is typed stays.
  await ana.setViewportSize({ width: 390, height: 500 })
  await field.tap()
  await expect.poll(() => told).toEqual([false, true])
  await field.fill('12')
  await field.tap()
  await expect(field).toHaveValue('12')
  await ana.waitForTimeout(1000)
  expect(told).toEqual([false, true])
})

/** How long the answers and *Pass* stay closed once they are on screen, or once `tapped` has been tapped. */
const closed = (phone: Page, tapped = '') =>
  phone.evaluate(
    (tapped) =>
      new Promise<number[]>((resolve) => {
        let came = 0
        const look = () => {
          const pass = document.querySelector<HTMLButtonElement>('button.pass')
          const all = [...document.querySelectorAll<HTMLButtonElement>('.choice, .risks button')]
          // Before the answers open, its room is kept but it is not seen.
          if (pass?.checkVisibility({ visibilityProperty: true }) && all.length > 0) {
            came ||= performance.now()
            // All of them open together: one that is open before the others ends the wait.
            if ([pass, ...all].some((one) => !one.disabled)) {
              const still = [pass, ...all].filter((one) => one.disabled).length
              return resolve([performance.now() - came, still])
            }
          }
          requestAnimationFrame(look)
        }
        if (tapped) document.querySelector<HTMLButtonElement>(tapped)!.click()
        // What the tap has changed is on screen at the next frame.
        requestAnimationFrame(look)
      }),
    tapped,
  )

for (const kind of ['truefalse', 'flags', 'risk'] as const) {
  test(`[UI-23] a tap aimed before the answers open is not an answer: ${kind}`, async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, [], [kind])
    const ana = await join(browser, 'fr', code, 'Ana')
    await host.getByRole('button', { name: w.start }).click()
    await expect(host.locator('.big h1')).toHaveText(kindNames.fr[kind])
    await next(host)
    await expect(ana.locator('.choice, .risks button').first()).toBeDisabled()
    const check = async (waited: Promise<number[]>) => {
      const [time, still] = (await waited) as [number, number]
      expect(time).toBeGreaterThan(250)
      expect(time).toBeLessThan(2000)
      expect(still).toBe(0)
    }
    const opening = closed(ana)
    await next(host)
    await check(opening)

    await ana.waitForTimeout(600)
    await button(host, w.pause).click()
    await expect(ana.locator('button.pass')).toHaveCount(0)
    const resumed = closed(ana)
    await button(host, 'Reprendre').click()
    await check(resumed)
    if (kind === 'risk') await check(closed(ana, '.risks button'))
  })
}

/** Where everything to touch is, *Pass* included, on a usual phone and on the smallest one, both ways up. */
async function places(phone: Page) {
  const found: string[] = []
  for (const [width, height] of [[390, 844], [320, 568], [568, 320]] as const) {
    await phone.setViewportSize({ width, height })
    found.push(
      ...(await phone.evaluate(() => {
        scrollTo(0, 0)
        return [...document.querySelectorAll('section.question :is(button, input)')].map((one) => {
          const { left, top, width, height } = one.getBoundingClientRect()
          const name = one.textContent.trim() || one.getAttribute('aria-label')
          return `${innerWidth}: ${name} ${[left, top, width, height].map(Math.round).join(' ')}`
        })
      })),
    )
  }
  return found
}

for (const kind of ['risk', 'truefalse', 'flags', 'pair', 'list', 'estimate', 'timeline', 'letters'] as const) {
  test(`[UI-25] nothing moves when the answers open: ${kind}`, async ({ browser }) => {
    const { host, code } = await openGame(browser, 'fr', 1, [], [kind])
    const ana = await join(browser, 'fr', code, 'Ana')
    await host.getByRole('button', { name: w.start }).click()
    await expect(host.locator('.big h1')).toHaveText(kindNames.fr[kind])
    await next(host)
    await expect(ana.locator('section.question :is(button, input)').first()).toBeDisabled()
    // Not to be seen before it can be used.
    await expect(ana.locator('button.pass')).toBeHidden()
    await expect(ana.getByRole('timer')).toBeHidden()
    const before = await places(ana)
    expect(before.length).toBeGreaterThan(6)
    await unlock(host, [ana])
    await expect(ana.getByRole('timer')).toBeVisible()
    expect(await places(ana)).toEqual(before)
  })
}

short('[EST-06] a number sent, a number only typed, and nothing', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'estimate', ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  for (const page of [host, ...phones]) {
    await expect(page.getByText('Plus haut que la tour Eiffel')).toBeVisible()
    await expect(page.locator('main')).toContainText('mètres')
    await expect(page.locator('main')).not.toContainText(/1\s?250/)
  }
  await expect(send(ana)).toBeDisabled()
  await ana.getByRole('textbox').fill('beaucoup')
  await expect(ana.getByRole('status')).toHaveText('Tape un nombre')
  await expect(send(ana)).toBeDisabled()
  await ana.getByRole('textbox').fill('1 300')
  await expect(ana.getByRole('status')).toHaveText(/^Compris : 1\s?300 mètres$/)
  await send(ana).click()
  await expect(ana.getByText(w.sent)).toBeVisible()
  await bob.getByRole('textbox').fill('12345,6')
  await expect(bob.getByRole('status')).toHaveText(/^Compris : 12\s345,6 mètres$/)
  await bob.reload()
  await expect(bob.getByRole('status')).toHaveText(/^Compris : 12\s345,6 mètres$/)

  await expect(host.locator('.solution')).toContainText(/1\s?250 mètres/, { timeout: 15_000 })
  await expect(host.locator('.closest li')).toHaveText([/^Ana\s+1\s?300 mètres$/, /^Bob\s+12\s345,6 mètres$/])
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  await expect(bob.locator('.reveal')).toContainText(/Ta réponse : 12\s345,6 mètres/)
  await expect(cleo.locator('.verdict')).toContainText('Pas de réponse')
})

const lines = (phone: Page) => phone.locator('.order li')
const names = (phone: Page) => phone.locator('.order li span').allInnerTexts()
/** Drags a line onto another one, step by step as a finger does. */
async function drag(phone: Page, from: number, to: number) {
  const middle = async (place: number) => {
    const { x, y, width, height } = (await lines(phone).nth(place).boundingBox())!
    return [x + width / 2, y + height / 2] as const
  }
  const [start, end] = [await middle(from), await middle(to)]
  await phone.mouse.move(...start)
  await phone.mouse.down()
  await phone.mouse.move(...end, { steps: 12 })
  await phone.mouse.up()
}

short('[LINE-05] drag, or tap then tap, then send', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'timeline', ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  const dealt = await names(ana)
  expect(dealt.toSorted()).toEqual(smallItems.toSorted())
  expect(dealt).not.toEqual(smallItems)
  expect(await host.locator('.items li').allInnerTexts()).toEqual(dealt)
  await expect(send(ana)).toBeDisabled()

  await drag(ana, 0, 2)
  const [a, b, c, d, e] = dealt as [string, string, string, string, string]
  await expect(lines(ana).locator('span')).toHaveText([b, c, a, d, e])
  // The end of a drag is no tap: nothing waits for its place.
  await expect(ana.locator('.order [aria-pressed=true]')).toHaveCount(0)
  await lines(ana).nth(4).getByRole('button').click()
  await expect(ana.locator('.order [aria-pressed=true]')).toHaveCount(1)
  await lines(ana).nth(0).getByRole('button').click()
  await expect(lines(ana).locator('span')).toHaveText([e, b, c, a, d])
  await send(ana).click()
  await expect(ana.getByText(w.sent)).toBeVisible()

  await lines(bob).nth(0).getByRole('button').click()
  await lines(bob).nth(1).getByRole('button').click()
  await expect(lines(bob).locator('span')).toHaveText([b, a, c, d, e])
  await bob.reload()
  await expect(lines(bob).locator('span')).toHaveText([b, a, c, d, e])

  await expect(host.locator('.solution')).toBeVisible({ timeout: 15_000 })
  // Next to each other, line by line.
  await expect(ana.locator('.solution tbody tr')).toHaveText(
    [e, b, c, a, d].map((name, i) => new RegExp(`^\\s*[✓✗]\\s*${name}\\s*${smallItems[i]}\\s*${i + 1} kg\\s*$`)),
  )
  const placed = (order: string[]) => order.filter((name, i) => name === smallItems[i]).length
  await expect(ana.locator('.solution')).toContainText(`${placed([e, b, c, a, d])}/5 bien placés`)
  await expect(bob.locator('.solution')).toContainText(`${placed([b, a, c, d, e])}/5 bien placés`)
  await expect(cleo.locator('.verdict')).toContainText('Pas de réponse')
  await expect(cleo.locator('.solution')).not.toContainText('bien placés')
})

/** Puts the items in this order, by taps. */
async function arrange(phone: Page, order: string[]) {
  // The order dealt may be this one: it can only be sent once an item has moved.
  if ((await names(phone)).join() === order.join()) await arrange(phone, order.toReversed())
  for (const [place, name] of order.entries()) {
    const at = (await names(phone)).indexOf(name)
    if (at === place) continue
    await lines(phone).nth(at).getByRole('button').click()
    await lines(phone).nth(place).getByRole('button').click()
    await expect(lines(phone).nth(place)).toContainText(name)
  }
}

/** What is written on the axis of a timeline, and where: above the first line, below the last. */
async function ends(page: Page, list: string) {
  const [first, last] = [page.locator('.axis .first'), page.locator('.axis .last')]
  const top = async (line: Locator) => (await line.boundingBox())!.y
  const box = (await page.locator(list).boundingBox())!
  expect(await top(first)).toBeLessThan(box.y)
  expect(await top(last)).toBeGreaterThanOrEqual(box.y + box.height - 1)
  const said = async (line: Locator) => (await line.innerText()).trim().replace(/\s+/, ' ')
  return [await said(first), await said(last)]
}
for (const [direction, expected] of [
  ['Du plus petit au plus grand', ['▲ Le plus petit', '▼ Le plus grand']],
  ['Par taille croissante', null],
] as const) {
  const sized = withServer({
    library: new Library(
      library.themes,
      library.packs.map((pack) => ({
        ...pack,
        questions: {
          fr: pack.questions['fr']!.map((q) => (q.type === 'order' ? { ...q, direction } : q)),
        },
      })),
    ),
    rules: { phases: stillPhases, kinds: { timeline: { questions: 1, limit: 60 } } },
  })
  sized(`[LINE-09] the ends of a timeline: ${direction}`, async ({ browser }) => {
    const { host, phones } = await begin(browser, 'timeline', ['Ana'])
    const ana = phones[0]!
    const look = async (lists: [Page, string][]) => {
      for (const [page, list] of lists) {
        await expect(page.locator(list)).toBeVisible()
        if (expected) {
          expect(await ends(page, list)).toEqual(expected)
          await expect(page.getByText(direction)).toHaveCount(0)
        } else {
          await expect(page.getByText(direction)).toBeVisible()
          await expect(page.locator('.axis')).toHaveCount(0)
        }
      }
    }
    await look([[host, '.items'], [ana, '.order']])
    await button(ana, w.pass).click()
    await look([[host, '.ordered'], [ana, '.ordered']])
  })
}

test('[LINE-06] the reveal of a timeline', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'timeline', ['Ana', 'Bob', 'Cleo'])
  const [ana, bob, cleo] = phones as [Page, Page, Page]
  await button(cleo, w.pass).click()
  await arrange(ana, smallItems)
  await send(ana).click()
  const [one, two, three, four, five] = smallItems as [string, string, string, string, string]
  await arrange(bob, [two, one, three, four, five])
  await send(bob).click()

  await expect(host.locator('.ordered li')).toHaveText(
    smallItems.map((name, i) => new RegExp(`${i + 1} kg\\s*${name}\\s*bien placé par ${i < 2 ? 1 : 2}$`)),
  )
  await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
  await expect(ana.locator('.solution')).toContainText('5/5 bien placés')
  await expect(bob.locator('.verdict')).toContainText('En partie juste')
  await expect(bob.locator('.solution')).toContainText('3/5 bien placés')
  const own = [two, one, three, four, five]
  await expect(bob.locator('.solution tbody tr')).toHaveText(
    smallItems.map((name, i) => new RegExp(`^\\s*${i < 2 ? '✗' : '✓'}\\s*${own[i]}\\s*${name}\\s*${i + 1} kg\\s*$`)),
  )
  await expect(bob.getByRole('img', { name: 'Mal placé' })).toHaveCount(2)
  // Nothing sent: no order to compare the right one with.
  await expect(cleo.locator('.ordered li')).toHaveText(smallItems.map((name) => new RegExp(name)))
  await expect(cleo.locator('.solution table')).toHaveCount(0)
  await whole(cleo, 'timeline-reveal-passed')
  await whole(bob, 'timeline-reveal')
  await whole(host, 'timeline-reveal-host')
})

/** The only grid of digits that respects these givens; 4 × 4. */
function solved(givens: number[]): number[] {
  const at = givens.indexOf(0)
  if (at < 0) return givens
  const near = (i: number) =>
    Math.floor(i / 4) === Math.floor(at / 4) ||
    i % 4 === at % 4 ||
    (Math.floor(i / 8) === Math.floor(at / 8) && Math.floor((i % 4) / 2) === Math.floor((at % 4) / 2))
  for (const digit of [1, 2, 3, 4]) {
    if (givens.some((value, i) => value === digit && near(i))) continue
    const found = solved(givens.with(at, digit))
    if (found.length > 0) return found
  }
  return []
}
const digits = async (page: Page) =>
  (await page.locator('.grid > *').allTextContents()).map((text) => Number(text.trim()))
const put = async (phone: Page, cell: number, digit: number) => {
  await phone.locator('.grid button').nth(cell).click()
  await phone.locator('.pad').getByRole('button', { name: String(digit), exact: true }).click()
}

short('[SUDOKU-05] a grid begun, kept by a reload, and one finished', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'sudoku', ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  const givens = await digits(ana)
  expect(await digits(host)).toEqual(givens)
  const solution = solved(givens)
  const empty = givens.flatMap((value, i) => (value ? [] : [i]))
  expect(empty).toHaveLength(10)
  for (const page of [host, ana]) await expect(page.locator('.theme')).toHaveCount(0)

  await expect(send(ana)).toBeDisabled()
  const [first, second, third] = empty as [number, number, number]
  for (const cell of [first, second, third]) await put(ana, cell, solution[cell]!)
  await button(ana, 'Effacer').click()
  const begun = givens.with(first, solution[first]!).with(second, solution[second]!)
  expect(await digits(ana)).toEqual(begun)
  await ana.reload()
  await expect(ana.locator('.grid')).toBeVisible()
  expect(await digits(ana)).toEqual(begun)

  for (const cell of empty) await put(bob, cell, solution[cell]!)
  await send(bob).click()
  await expect(bob.getByText(w.sent).or(bob.locator('.solution'))).toBeVisible()

  await expect(host.locator('.solved')).toContainText('1 grille terminée', { timeout: 15_000 })
  expect(await digits(host)).toEqual(solution)
  await expect(ana.locator('.solution')).toContainText('2/10 cases justes')
  await expect(ana.locator('.grid .missing')).toHaveCount(8)
  await expect(ana.locator('.grid .mended')).toHaveCount(8)
  await expect(bob.locator('.solution')).toContainText('10/10 cases justes')
  // Nothing to compare.
  await expect(bob.locator('.grid')).toHaveCount(1)
  await expect(bob.locator('.verdict')).toContainText('Bonne réponse')
})

for (const [difficulty, size] of [['Normale', 4], ['Difficile', 6]] as const) {
  test(`[SUDOKU-09] one's own grid beside the solution: ${size} × ${size}`, async ({ browser }) => {
    const { phones } = await begin(browser, 'sudoku', ['Ana'], difficulty)
    const [ana] = phones as [Page]
    const givens = await digits(ana)
    const solution = solve(givens)[0]!
    const empty = [...givens.keys()].filter((i) => givens[i] === 0)
    const wrong = empty[0]!
    const digit = (solution[wrong]! % size) + 1
    for (const cell of empty) await put(ana, cell, cell === wrong ? digit : solution[cell]!)
    await send(ana).click()

    const [own, right] = [ana.getByRole('figure').first(), ana.getByRole('figure').last()]
    await expect(own).toContainText('Ta grille')
    await expect(right).toContainText('La solution')
    const shown = async (grid: Locator) => (await grid.locator('.cell').allTextContents()).map(Number)
    expect(await shown(own)).toEqual(solution.with(wrong, digit))
    expect(await shown(right)).toEqual(solution)
    await expect(own.locator('.wrong')).toHaveText([String(digit)])
    await expect(right.locator('.mended')).toHaveText([String(solution[wrong])])
    const near = (i: number) => {
      const [row, column] = [Math.floor(i / size), i % size]
      const [top, left] = [Math.floor(wrong / size), wrong % size]
      const sameBlock =
        Math.floor(row / 2) === Math.floor(top / 2) &&
        Math.floor(column / (size / 2)) === Math.floor(left / (size / 2))
      return row === top || column === left || sameBlock
    }
    const framed = await own.locator('.cell').evaluateAll((all) =>
      all.flatMap((cell, i) => (cell.classList.contains('twice') ? [i] : [])),
    )
    expect(framed).toEqual(
      [...solution.keys()].filter((i) => i !== wrong && solution[i] === digit && near(i)),
    )
    expect(framed.length).toBeGreaterThan(0)
    await expect(ana.locator('.solution')).toContainText('Encadrés')
    await whole(ana, `sudoku-compared-${size}`)
  })
}

test('[FLOW-18] a full game with the nine kinds', async ({ browser }) => {
  test.setTimeout(180_000)
  // The others have a case of their own.
  const all: Kind[] = [
    ...(['risk', 'truefalse', 'hints', 'estimate', 'timeline'] as const),
    ...(['list', 'pair', 'chain', 'sudoku'] as const),
  ]
  const { host, code } = await openGame(browser, 'fr', 9, ['Jouer en équipes'], all)
  const ana = await join(browser, 'fr', code, 'Ana')
  const bob = await join(browser, 'fr', code, 'Bob')
  await host.getByRole('button', { name: w.start }).click()
  const look = async (name: string) => {
    await whole(host, `nine-${name}-host`)
    await whole(ana, `nine-${name}`)
  }
  const played = new Set<Kind>()
  for (let round = 1; round <= 9; round++) {
    await expect(ana.getByRole('paragraph').filter({ hasText: `Manche ${round}/9` })).toBeVisible()
    const name = await host.locator('.big h1').innerText()
    const kind = all.find((kind) => kindNames.fr[kind] === name)!
    played.add(kind)
    await look(`${kind}-intro`)
    await next(host)
    await expect(host.locator('h1.question')).toBeVisible()
    await look(`${kind}-reading`)
    await unlock(host, [ana, bob])
    await look(kind)
    if (kind === 'risk') {
      await ana.getByRole('button', { name: '4 choix' }).click()
      await button(ana, 'Danube').click()
    }
    if (kind === 'truefalse') await button(ana, 'Vrai').click()
    if (kind === 'hints') {
      await ana.getByRole('textbox').fill('Napoléon')
      await ana.getByRole('textbox').press('Enter')
    }
    if (kind === 'estimate') {
      await ana.getByRole('textbox').fill('1250')
      await look('estimate-typed')
      await ana.getByRole('textbox').press('Enter')
    }
    if (kind === 'timeline') {
      await arrange(ana, smallItems)
      await send(ana).click()
    }
    if (kind === 'list') {
      for (const name of smallFits) await button(ana, name).click()
      await send(ana).click()
    }
    if (kind === 'pair') await button(ana, 'Les deux').click()
    if (kind === 'chain') {
      for (const answer of smallAnswers.slice(0, 6)) {
        await ana.getByRole('textbox').fill(answer)
        await ana.getByRole('textbox').press('Enter')
      }
    }
    if (kind === 'sudoku') {
      const givens = await digits(ana)
      const solution = solved(givens)
      for (const [i, value] of givens.entries()) if (!value) await put(ana, i, solution[i]!)
      await look('sudoku-full')
      await send(ana).click()
    }
    await expect(ana.getByText(w.sent)).toBeVisible()
    await button(bob, w.pass).click()
    await expect(ana.locator('.verdict')).toContainText('Bonne réponse')
    await expect(bob.locator('.solution')).toBeVisible()
    await look(`${kind}-reveal`)
    await next(host)
    if (round === 9) break
    await expect(host.locator('.choice')).toBeVisible()
    await look(`ranking-${round}`)
    await next(host)
  }
  expect([...played].toSorted()).toEqual(all.toSorted())
  await expect(host.locator('.podium li').first()).toContainText('Ana')
  await look('podium')
})

/** The questions of the packs that take the most room, in each language. */
function longest(): Library {
  const { themes, packs } = realLibrary()
  const [first] = packs
  const size = (q: Question) => {
    if (q.type === 'order') return q.items.map(({ label, value }) => label + value).join().length
    if (q.type === 'list') return [q.text, ...q.fits, q.intruder].join().length
    if (q.type === 'pair') return [q.text, ...q.options].join().length
    if (q.type === 'chain') return q.steps.map(({ text, answer }) => text + answer).join().length
    return q.text.length
  }
  const pick = (lang: string) =>
    (['estimate', 'order', 'list', 'pair', 'chain'] as const).map((type) =>
      packs
        .flatMap(({ questions }) => questions[lang] ?? [])
        .filter((q) => q.type === type && q.difficulty <= 3)
        .reduce((a, b) => (size(b) > size(a) ? b : a)),
    )
  return new Library(themes, [{ ...first!, questions: { fr: pick('fr'), en: pick('en') } }])
}
const trios: Kind[][] = [
  ['estimate', 'timeline', 'sudoku'],
  ['list', 'pair', 'chain'],
]
const real = withServer({
  library: longest(),
  rules: {
    phases: stillPhases,
    kinds: Object.fromEntries(
      trios.flat().map((kind) => [
        kind,
        kind === 'chain' ? { limit: 60, each: 60 } : { questions: 1, limit: 60 },
      ]),
    ),
  },
})
for (const [lang, all] of (['fr', 'en'] as const).flatMap((lang) =>
  trios.map((trio) => [lang, trio] as const),
)) {
  real(`[UI-01] the longest texts of ${all.join(', ')}, in ${lang}`, async ({ browser }) => {
    real.setTimeout(90_000)
    const own = words[lang]
    const { host, code } = await openGame(browser, lang, 3, [], all)
    const ana = await join(browser, lang, code, 'Ana')
    const go = () => host.getByRole('button', { name: own.next, exact: true }).click()
    const look = async (name: string) => {
      await whole(host, `long-${name}-${lang}-host`)
      await whole(ana, `long-${name}-${lang}`)
    }
    await host.getByRole('button', { name: own.start }).click()
    const played = new Set<Kind>()
    for (let round = 1; round <= 3; round++) {
      await expect(host.locator('.big h1')).toBeVisible()
      const name = await host.locator('.big h1').innerText()
      const kind = all.find((kind) => kindNames[lang][kind] === name)!
      played.add(kind)
      await look(`${kind}-intro`)
      await go()
      await expect(host.locator('h1.question')).toBeVisible()
      await go()
      await expect(button(ana, own.pass)).toBeEnabled()
      await look(kind)
      await button(ana, own.pass).click()
      await expect(ana.locator('.solution')).toBeVisible()
      await look(`${kind}-reveal`)
      if (round === 3) break
      await go()
      await expect(host.locator('.choice')).toBeVisible()
      await go()
    }
    expect(played.size).toBe(3)
  })
}
