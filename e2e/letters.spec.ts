import { expect, type Browser, type Page } from '@playwright/test'
import { letterWeights } from '../shared/letters.ts'
import type { ServerMessage } from '../shared/messages.ts'
import { join, kindNames, openGame, smallLibrary, stillPhases, whole, withServer, words, type Lang } from './helpers.ts'

const server = (limit: number) =>
  withServer({
    library: smallLibrary(['fr', 'en']),
    rules: {
      phases: { ...stillPhases, reading: 0.5 },
      kinds: { letters: { questions: 1, limit }, truefalse: { questions: 1 } },
    },
  })
const test = server(60)
const short = server(12)

/** The widest letter that can be drawn: with any other, the words leave more room. */
const widest = { fr: 'M', en: 'W' }
const drawable = { ...letterWeights }
test.afterEach(() => void Object.assign(letterWeights, drawable))

const texts = {
  fr: {
    title: 'Ces mots sont-ils valables ?',
    noted: 'C’est noté. On attend les autres.',
    valid: 'Valable : ',
    not: 'Pas valable : ',
    refused: 'refusé',
    misfit: 'Il faut un mot en ',
    own: 'Tes mots, jugés par les autres',
    voted: /\/3 ont fini de voter/,
    partly: 'En partie',
    done: 'J’ai fini',
    awaited: 'On attend ',
  },
  en: {
    title: 'Are these words valid?',
    noted: 'Noted. Waiting for the others.',
    valid: 'Valid: ',
    not: 'Not valid: ',
    refused: 'refused',
    misfit: 'The word must start with ',
    own: 'Your words, judged by the others',
    voted: /\/3 have finished voting/,
    partly: 'Partly',
    done: 'I have finished',
    awaited: 'Waiting for ',
  },
}

const fields = (phone: Page) => phone.getByRole('textbox')
const send = (phone: Page) => phone.getByRole('button', { name: /^(Envoyer|Send)/ })
/** The words to judge, and those of one's own side. */
const toJudge = (phone: Page) => phone.locator('li:has(button) b')
const own = (phone: Page) => phone.locator('li.own b')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function begin(browser: Browser, lang: Lang, nicks: string[]) {
  const { host, code } = await openGame(browser, lang, 1, [], ['letters'])
  const phones: Page[] = []
  for (const nick of nicks) phones.push(await join(browser, lang, code, nick))
  await button(host, words[lang].start).click()
  await expect(host.locator('.big h1')).toHaveText(kindNames[lang].letters)
  return { host, code, phones }
}
async function open(host: Page, phones: Page[], lang: Lang = 'fr') {
  await button(host, words[lang].next).click()
  for (const phone of phones) await expect(button(phone, words[lang].pass)).toBeEnabled()
  return host.locator('.letter').innerText()
}

short('[BAC-19] a word that does not fit, a reload, and what is sent at the limit', async ({ browser }) => {
  const { host, phones } = await begin(browser, 'fr', ['Ana', 'Bob'])
  const [ana, bob] = phones as [Page, Page]
  const letter = await open(host, phones)
  const other = letter === 'B' ? 'C' : 'B'
  const wrong = ana.getByRole('alert')
  await expect(fields(ana)).toHaveCount(5)
  await expect(send(ana)).toBeDisabled()

  await fields(ana).nth(0).fill(`${other}ooooo`)
  await expect(wrong).toHaveText(`Il faut un mot en ${letter}.`)
  await expect(send(ana)).toBeDisabled()
  await fields(ana).nth(0).fill(`${letter}ooooo`)
  await expect(wrong).toHaveCount(0)
  await expect(send(ana)).toHaveText(/1\/5/)
  await expect(send(ana)).toBeEnabled()
  // The key of the keyboard goes to the next field, and sends nothing.
  await fields(ana).nth(0).press('Enter')
  await expect(fields(ana).nth(1)).toBeFocused()
  await fields(ana).nth(1).fill("l'")
  await expect(wrong).toHaveCount(0)
  await fields(ana).nth(1).fill(`${letter}iiiii`)
  await fields(ana).nth(2).fill(`${other}aaaaa`)
  await expect(wrong).toHaveCount(1)

  for (let i = 0; i < 5; i++) await fields(bob).nth(i).fill(`${letter}uuu${'vwxyz'[i]!.repeat(3)}`)
  await send(bob).click()
  await expect(bob.getByText(words.fr.sent)).toBeVisible()

  await ana.reload()
  for (const [i, word] of [`${letter}ooooo`, `${letter}iiiii`, `${other}aaaaa`, '', ''].entries()) {
    await expect(fields(ana).nth(i)).toHaveValue(word)
  }
  // At the limit, without the word that does not fit.
  await expect(bob.getByText(texts.fr.title)).toBeVisible({ timeout: 15_000 })
  await expect(toJudge(bob)).toHaveText([`${letter}ooooo`, `${letter}iiiii`])
  await expect(own(ana)).toHaveText([`${letter}ooooo`, `${letter}iiiii`])
  await expect(toJudge(ana)).toHaveCount(5)
  await button(host, words.fr.next).click()
  await expect(ana.locator('.solution li')).toHaveCount(5)
  await expect(ana.locator('.solution b.number')).toHaveText(['+20', '+20'])
})

for (const lang of ['fr', 'en'] as const) {
  test(`[BAC-20] the words judged by the others, in ${lang}`, async ({ browser }) => {
    const says = texts[lang]
    const { host, phones } = await begin(browser, lang, ['Ana', 'Bob', 'Cleo'])
    const [ana, bob, cleo] = phones as [Page, Page, Page]
    const letter = await open(host, phones, lang)
    await expect(host.locator('.names li')).toHaveCount(5)
    const word = (end: string) => `${letter}oo${end}`
    const [refused, accepted] = [word('vvv'), word('xxx')]
    await fields(ana).nth(0).fill(refused)
    await fields(ana).nth(1).fill(word('same'))
    await fields(bob).nth(0).fill(accepted)
    await fields(bob).nth(1).fill(word('same'))
    await fields(cleo).nth(2).fill(word('zzz'))
    for (const phone of phones) await send(phone).click()

    await expect(ana.getByText(says.title)).toBeVisible()
    // Cleo alone judges what both others wrote.
    const seen = { ana: [accepted, word('zzz')], bob: [refused, word('zzz')] }
    await expect(toJudge(ana)).toHaveText(seen.ana)
    await expect(toJudge(bob)).toHaveText(seen.bob)
    await expect(toJudge(cleo)).toHaveCount(3)
    await expect(ana.getByText(says.own)).toBeVisible()
    await expect(own(ana)).toHaveText([refused, word('same')])
    await expect(host.locator('dd li')).toHaveCount(4)
    // Who is waited for, never who wrote what. No time runs, on any screen.
    await expect(host.locator('dl')).not.toContainText(/Ana|Bob|Cleo/)
    await expect(host.getByText(says.voted)).toHaveText(/^0/)
    for (const nick of ['Ana', 'Bob', 'Cleo']) await expect(host.getByText(says.awaited)).toContainText(nick)
    for (const page of [host, ...phones]) await expect(page.getByRole('timer')).toHaveCount(0)

    await button(bob, `${says.not}${refused}`).click()
    await expect(button(bob, `${says.not}${refused}`)).toHaveAttribute('aria-pressed', 'true')
    await bob.reload()
    await expect(button(bob, `${says.not}${refused}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(button(bob, `${says.valid}${word('zzz')}`)).toHaveAttribute('aria-pressed', 'false')
    await button(bob, `${says.valid}${word('zzz')}`).click()
    await expect(bob.getByText(says.noted)).toBeVisible()
    await expect(host.getByText(says.voted)).toHaveText(/^1/)
    await expect(host.getByText(says.awaited)).not.toContainText('Bob')
    await expect(button(bob, says.done)).toHaveCount(0)
    for (const text of seen.ana) await button(ana, `${says.valid}${text}`).click()
    await button(cleo, `${says.not}${refused}`).click()
    await button(cleo, `${says.valid}${accepted}`).click()
    // One word is left to the others.
    await button(cleo, says.done).click()

    // The last vote ends it.
    const results = host.locator('.found dd')
    await expect(results.nth(0)).toContainText(new RegExp(`${accepted}\\s*Bob\\s*\\+20`))
    await expect(results.nth(0).locator('.refused')).toContainText(refused)
    await expect(results.nth(0)).not.toContainText('Ana')
    await expect(results.nth(1)).toContainText(/Ana, Bob\s*\+10|Bob, Ana\s*\+10/)
    await expect(results.nth(2)).toContainText(/Cleo\s*\+20/)
    await expect(ana.locator('.verdict')).toContainText('+10')
    await expect(ana.locator('.solution li').nth(0)).toContainText(says.refused)
    await expect(ana.locator('.solution li').nth(1)).toContainText('+10')
    await expect(bob.locator('.verdict')).toContainText('+30')
  })

  test(`[BAC-21] eight players and long words, in ${lang}`, async ({ browser }) => {
    test.setTimeout(120_000)
    letterWeights[lang] = { [widest[lang]]: 1 }
    const { host, code } = await openGame(browser, lang, 1, [], ['letters'])
    // Another machine may draw the same text a little wider.
    await host.addStyleTag({ content: 'body { letter-spacing: 0.1px }' })
    const ana = await join(browser, lang, code, 'Ana')
    // The other seven: not from a page, and with names as long as they may be.
    const sockets = Array.from({ length: 7 }, (_, i) => {
      const socket = new WebSocket(`${new URL(host.url()).origin.replace('http', 'ws')}/ws`)
      const say = (message: object) => socket.send(JSON.stringify(message))
      let answered = 0
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(String(data)) as ServerMessage
        if (message.type !== 'view' || message.view.role !== 'player') return
        const { phase, question } = message.view
        if (phase !== 'question' || !question?.letter || answered === question.id) return
        answered = question.id
        const list = [0, 1, 2, 3, 4].map((n) => `${question.letter}${long(i, n)}`)
        say({ type: 'answer', question: question.id, answer: { mode: 'words', words: list }, seconds: 1 })
      }
      socket.onopen = () => {
        say({ type: 'hello', role: 'player', code })
        say({ type: 'join', nick: `Joueuse numéro ${i + 1}` })
      }
      return socket
    })
    await expect(host.locator('header .right')).toContainText('8')
    await button(host, words[lang].start).click()
    await whole(host, `letters-intro-${lang}-host`)
    await whole(ana, `letters-intro-${lang}`)
    const letter = await open(host, [ana], lang)
    expect(letter).toBe(widest[lang])
    const look = async (name: string) => {
      await whole(host, `letters-${name}-${lang}-host`)
      await whole(ana, `letters-${name}-${lang}`)
      await host.setViewportSize({ width: 1920, height: 1080 })
      expect(await host.evaluate(() => document.documentElement.scrollHeight), name).toBe(1080)
      await ana.setViewportSize({ width: 320, height: 568 })
      const small = await ana.locator('section :is(button, input)').evaluateAll((targets) =>
        targets.flatMap((target) => {
          const { width, height } = target.getBoundingClientRect()
          return width < 48 || height < 48 ? [`${target.textContent}: ${width} x ${height}`] : []
        }),
      )
      expect(small, name).toEqual([])
    }
    await look('empty')
    for (let i = 0; i < 4; i++) await fields(ana).nth(i).fill(`${letter}${long(7, i)}`)
    await fields(ana).nth(4).fill(letter === 'B' ? 'Cxxxx' : 'Bxxxx')
    await look('written')
    await fields(ana).nth(4).fill('')
    await send(ana).click()
    await expect(ana.getByText(texts[lang].title)).toBeVisible()
    await expect(toJudge(ana)).toHaveCount(35)
    await expect(own(ana)).not.toHaveCount(0)
    await look('vote')
    const votes = ana.locator('li:has(button)')
    await votes.nth(0).getByRole('button').first().click()
    await votes.nth(1).getByRole('button').last().click()
    await expect(votes.locator('[aria-pressed=true]')).toHaveCount(2)
    await look('voting')
    await button(host, words[lang].next).click()
    await expect(host.locator('.found')).toBeVisible()
    await look('reveal')
    for (const socket of sockets) socket.close()
    await expect(host.locator('aside .away')).toHaveCount(5)
    await look('away')
  })
}
/** Up to 25 letters, without a space in one of them; no two are alike. */
const long = (player: number, category: number) =>
  category === 0
    ? `o${'abcdefgh'[player]!.repeat(3)}ndrolophosaurien`
    : `${'aeiouyhl'[player]!.repeat(2)}${'bcdfg'[category]!.repeat(3)} des montagnes${category === 1 ? ' bleues' : ''}`

test('[BAC-22] the rules of the categories', async ({ browser }) => {
  const rules = async (without: string[], kinds: ('letters' | 'truefalse')[]) => {
    const { host, code } = await openGame(browser, 'fr', 1, without, kinds)
    const visitor = await browser.newPage({ locale: 'fr-FR' })
    await visitor.goto(`/${code}`)
    await expect(visitor.locator('.rules')).toBeVisible()
    const text = (await visitor.locator('.rules').innerText()).replace(/\s+/g, ' ')
    await visitor.close()
    await host.close()
    return text
  }
  const scoring =
    /« Petit bac » : 20 points par mot que personne d’autre n’a, 10 sinon, sans bonus de vitesse\. Les autres votent sur les mots inconnus du jeu\./
  const together = /« Petit bac » : le meilleur mot de l’équipe compte, dans chaque catégorie\./
  const both = await rules([], ['letters', 'truefalse'])
  expect(both).toMatch(scoring)
  expect(both).toMatch(together)
  expect(both).toContain('La vitesse compte')
  const alone = await rules(['Jouer en équipes'], ['letters'])
  expect(alone).toMatch(scoring)
  expect(alone).not.toMatch(/équipe|La vitesse compte|Se tromper coûte/)
  expect(await rules([], ['truefalse'])).not.toMatch(/Petit bac|votent/)
})
