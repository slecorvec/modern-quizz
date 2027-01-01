import { Ajv } from 'ajv'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Game, type GameState } from '../server/game.ts'
import { drawLetters, readLetters, shareOut, type Word } from '../server/letters.ts'
import { clientMessage } from '../server/protocol.ts'
import { readList, sameWord, WordLists, wordLists } from '../server/words.ts'
import { categories, fitsLetter, letterWeights, misfits, type Category } from '../shared/letters.ts'
import { miniKey } from '../shared/minigames.ts'
import { estimateSeconds, sizesFor } from '../shared/plan.ts'
import { defaultRules as rules, mergeRules } from '../shared/rules.ts'
import { totalOf } from '../shared/total.ts'
import type { Kind, Lang } from '../shared/types.ts'
import { pulseWatch } from '../web/src/lib/pulses.ts'
import {
  ask,
  bool,
  browse,
  four,
  gain,
  give,
  lobby,
  nothing,
  pass,
  phase,
  score,
  setScore,
  started,
  typed,
  until,
  view,
  words,
  type Table,
} from './engine.ts'
import { testLibrary } from './helpers.ts'
import { timeline } from './told.ts'

const four4 = ['Ana', 'Bob', 'Cleo', 'Dan']
const root = join(import.meta.dirname, '..')

/** The next question becomes this one. */
function force(table: Table, letter = 'L', list = 'animal,city,firstname,object,food') {
  const { current, round } = table.state
  const key = `letters/${letter}/${list}`
  round!.keys[round!.keys.indexOf(current!.key)] = key
  current!.key = key
}
function played(options: Parameters<typeof started>[0] = {}, letter?: string, list?: string) {
  const table = started({ nicks: four4, ...options, settings: { kinds: ['letters'], ...options.settings } })
  force(table, letter, list)
  return table
}
/** Each player writes, then the answers are closed. */
function write(table: Table, ...lists: string[][]) {
  until(table, 'question')
  lists.forEach((list, i) => give(table, i, list.length > 0 ? words(...list) : nothing, 0))
}
const judged = (table: Table, i: number) =>
  (view(table, i).vote?.words ?? []).map(({ text }) => text).toSorted()
function vote(table: Table, i: number, text: string, ok: boolean) {
  const one = view(table, i).vote!.words.find((word) => word.text === text)!
  table.game.vote(table.ids[i]!, table.state.current!.id, one.id, ok)
}
/** The words of the last question revealed. */
const states = (table: Table) =>
  Object.fromEntries(table.state.history.at(-1)!.words!.map(({ text, state }) => [text, state]))

function reopen(table: Table, saved: string): Table {
  table.game.dispose()
  const state = JSON.parse(saved) as GameState
  const game = new Game(state, testLibrary(), rules, table.events)
  game.restore()
  return { ...table, state, game }
}

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

describe('letters and words', () => {
  it('[BAC-01] the first letter, without accents, capitals or article', () => {
    const fitting = (letter: string, ...list: string[]) => list.map((word) => fitsLetter(letter, word))
    expect(fitting('E', 'Éléphant', "l'écureuil", 'eau', 'elan')).toEqual([true, true, true, true])
    expect(fitting('E', 'Le Havre', 'e', '', 'un', 'Bear')).toEqual([false, false, false, false, false])
    expect(fitting('H', 'Le Havre')).toEqual([true])
    expect(fitting('T', 'The Tick', 'the')).toEqual([true, false])
    expect(fitting('O', 'œuf', 'The office')).toEqual([true, true])
    // The phone waits for the word before it says anything.
    const said = (...list: string[]) => list.map((word) => misfits('M', word))
    expect(said('', ' ', 'm', 'M', "l'", 'la', 'the', 'un', 'la m', 'la mer')).toEqual(Array(10).fill(false))
    expect(said('b', 'Bear', 'la b', 'lapin', '7')).toEqual(Array(5).fill(true))
  })

  it.each([
    ['fr', 'KQWXYZ'],
    ['en', 'QXYZ'],
  ] as const)('[BAC-02] the draw in %s', { timeout: 20_000 }, (lang, never) => {
    const all: string[] = []
    for (let game = 0; game < 300; game++) {
      const used: string[] = []
      for (let round = 0; round < 10; round++) {
        const keys = drawLetters(lang, 2, used, wordLists)
        expect(keys).toHaveLength(2)
        const asked = keys.map((key) => readLetters(key)!)
        expect(new Set(asked.flatMap((one) => one.categories)).size).toBe(10)
        for (const one of asked) {
          const past = used.flatMap((key) => readLetters(key)!.categories)
          const times = (category: Category) => past.filter((it) => it === category).length
          const possible = categories.filter((it) => wordLists.count(lang, it, one.letter) >= 3)
          expect(one.categories.every((it) => possible.includes(it))).toBe(true)
          // Two rounds see the twenty of them, unless the letter lacks words for those left.
          const most = Math.max(...one.categories.map(times))
          const unseen = possible.filter((it) => times(it) < most && !asked.some((o) => o.categories.includes(it)))
          if (one === asked[0]) expect(unseen).toEqual([])
        }
        used.push(...keys)
        all.push(...asked.map(({ letter }) => letter))
      }
      const letters = used.map((key) => readLetters(key)!.letter)
      expect(new Set(letters).size).toBe(20)
      if (game === 0) expect(letters.some((letter) => never.includes(letter))).toBe(false)
    }
    expect(all.filter((letter) => never.includes(letter))).toEqual([])
    const early = Array.from({ length: 600 }, () => readLetters(drawLetters(lang, 1, [], wordLists)[0]!)!.letter)
    const times = (letter: string) => early.filter((it) => it === letter).length
    expect(times('M')).toBeGreaterThan(times('U'))
  })

  it('[BAC-03] a game that runs out of letters', () => {
    expect(Object.keys(letterWeights.fr)).toHaveLength(20)
    const long = mergeRules({ kinds: { letters: { questions: 19 } } })
    const rounds = (kinds: Kind[]) => {
      const table = lobby({ rules: long, settings: { kinds, rounds: 5 } })
      const seen: [Kind, number][] = []
      browse(table, ({ state }) => {
        if (state.phase === 'intro') seen.push([state.round!.kind as Kind, state.round!.keys.length])
      })
      table.game.dispose()
      return seen
    }
    const mixed = rounds(['letters', 'sudoku'])
    expect(mixed).toHaveLength(5)
    const letters = mixed.filter(([kind]) => kind === 'letters').map(([, size]) => size)
    expect(letters).toEqual([19, 1])
    expect(rounds(['letters'])).toEqual([['letters', 19], ['letters', 1]])
  })

  it('[BAC-04] known words, with a little tolerance', () => {
    const fr = (category: Category, ...list: string[]) =>
      list.map((word) => wordLists.find('fr', category, word) !== null)
    expect(fr('animal', 'Lion', 'lions', 'crocodil', 'chat', 'chien')).toEqual(Array(5).fill(true))
    expect(fr('animal', 'un Lyon')).toEqual([false])
    expect(fr('city', 'chat', 'chien')).toEqual([false, false])
    expect(fr('person', 'Hugo')).toEqual([true])
    expect(wordLists.find('fr', 'animal', 'lions')).toBe(wordLists.find('fr', 'animal', 'Lion'))

    const list = (text: string, category: Category, lang: 'fr' | 'en' = 'fr') => {
      const own = new WordLists('nowhere')
      own['lists'].set(`${lang}/${category}`, readList(text, lang, category))
      return (word: string) => own.find(lang, category, word)
    }
    const film = list('Rocky\nDie Hard : Belle journée pour mourir\n', 'film')
    expect([film('Rocky'), film('Rocky 3'), film('Die Hard')]).toEqual(['rocky', null, expect.any(String)])
    const berry = list('berry\nlion\n', 'fruit', 'en')
    expect([berry('berries'), berry('the lion'), berry('barry')]).toEqual(['berry', 'lion', null])
    const country = list('Pays-Bas|Hollande\n', 'country')
    expect(country('hollande')).toBe(country('les Pays-Bas'))
    // Two people share a surname: neither of them is meant.
    const person = list('Victor Hugo\nMichel Dupond\nJean Dupond\nLouis XIV\n', 'person')
    expect([person('Hugo'), person('Dupond'), person('XIV')]).toEqual([person('Victor Hugo'), 'dupond', null])
    // An error is only forgiven from six letters, and never on a digit.
    expect(sameWord('Lorumpi', 'les Lorumpys', 'fr')).toBe(true)
    expect(sameWord('lorp', 'lort', 'fr')).toBe(false)
    // Six letters in both words.
    expect(sameWord('lorum', 'lorump', 'fr')).toBe(false)
    expect(sameWord('lorump', 'lorumpi', 'fr')).toBe(true)
    expect(sameWord('Lorumpi 2', 'Lorumpi 3', 'fr')).toBe(false)
  })

  it('[BAC-25] the lists of the repository', () => {
    const folder = join(root, 'server/words')
    expect(readFileSync(join(folder, 'README.md'), 'utf8')).toMatch(/CC0/)
    let size = 0
    for (const lang of ['fr', 'en'] as const) {
      expect(readdirSync(join(folder, lang)).toSorted()).toEqual(categories.map((it) => `${it}.txt`).toSorted())
      for (const category of categories) size += statSync(join(folder, lang, `${category}.txt`)).size
      for (const letter of Object.keys(letterWeights[lang])) {
        const rich = categories.filter((category) => wordLists.count(lang, category, letter) >= 3)
        expect(rich.length, `${lang} ${letter}`).toBeGreaterThanOrEqual(10)
      }
    }
    expect(size).toBeLessThan(1.5 * 1024 * 1024)
  })
})

describe('answers and points', () => {
  it('[BAC-05] what is refused, and the first answer is final', () => {
    const table = played({ nicks: ['Ana', 'Bob'] })
    until(table, 'question')
    const sizes = [Array(4).fill('Lion'), Array(6).fill('Lion'), ['', ' ', '', '-', '']]
    for (const list of sizes) {
      give(table, 0, () => ({ mode: 'words', words: list }), 1)
      expect(view(table, 0).answer).toBeNull()
    }
    // Too long, it is not even a message.
    const sent = (size: number) => {
      const answer = { mode: 'words', words: ['L'.repeat(size), '', '', '', ''] }
      return new Ajv().compile(clientMessage)({ type: 'answer', question: 1, seconds: 1, answer })
    }
    expect([sent(40), sent(41)]).toEqual([true, false])
    give(table, 0, words('Lion'), 1)
    give(table, 0, words('Loup'), 2)
    expect(view(table, 0).answer).toEqual({ mode: 'words', words: ['Lion', '', '', '', ''] })
    // The other kinds do not take words.
    const other = started({ settings: { kinds: ['risk'] } })
    until(other, 'question')
    give(other, 0, words('Danube'), 1)
    expect(view(other, 0).answer).toBeNull()
  })

  it('[BAC-06] alone, shared, refused at once', () => {
    const table = played({ nicks: four4.slice(0, 3) })
    ask(table, [0, words('Lion', 'Lyon'), 2], [1, words('lion', 'Paris'), 75], [2, nothing, 3])
    expect([0, 1, 2].map((i) => gain(table, i))).toEqual([30, 10, 0])
    expect(view(table, 0).result).toMatchObject({ verdict: 'partial', bonus: 0 })
    expect(view(table, 1).result!.words!.slice(0, 3)).toEqual([
      { text: 'lion', state: 'accepted', points: 10 },
      { text: 'Paris', state: 'misfit', points: 0 },
      { text: '', state: 'empty', points: 0 },
    ])
    // The word that does not fit has not been put to the vote.
    expect(table.state.history.at(-1)!.words).toHaveLength(3)
    expect(phase(table)).toBe('reveal')
    // Nothing is lost with everything wrong. Five good words are right, four are not yet.
    setScore(table, 0, 100)
    pass(table, 1)
    force(table)
    const all = words('Loup', 'Lille', 'Lucie', 'Lampe', 'Lasagnes')
    ask(table, [0, words('Bear'), 2], [1, all, 2], [2, words('Loup', 'Lille', 'Lucie', 'Lampe'), 3])
    expect([0, 1, 2].map((i) => [view(table, i).result!.verdict, gain(table, i)])).toEqual([
      ['wrong', 0],
      ['right', 60],
      ['partial', 40],
    ])
    expect(score(table, 0)).toBe(100)
  })

  it('[BAC-07] the same unknown word, written in three ways', () => {
    const table = played()
    write(table, ['Lorumpi'], ['les lorumpis'], ['Lorumpy'], [])
    expect(phase(table)).toBe('vote')
    expect([0, 1, 2].map((i) => judged(table, i))).toEqual([[], [], []])
    expect(judged(table, 3)).toHaveLength(1)
    vote(table, 3, judged(table, 3)[0]!, true)
    expect(phase(table)).toBe('reveal')
    expect([0, 1, 2, 3].map((i) => gain(table, i))).toEqual([10, 10, 10, 0])
  })

  it('[BAC-08] a team takes the best word of each category', () => {
    const table = played({ nicks: four4.slice(0, 3), teams: { Reds: [0, 1] } })
    write(table, ['Lion', 'Lyon'], ['lions', '', 'Lucie'], ['', '', '', 'Lampe'])
    until(table, 'reveal')
    expect([0, 1, 2].map((i) => gain(table, i))).toEqual([60, 60, 20])
    expect(score(table, 0)).toBe(60)
    const own = (i: number) => view(table, i).result!.words!.map(({ points }) => points)
    expect([own(0), own(1)]).toEqual([[20, 20, 0, 0, 0], [20, 0, 20, 0, 0]])
  })

  it('[BAC-08] the same word in the team and outside', () => {
    const table = played({ nicks: four4.slice(0, 3), teams: { Reds: [0, 1] } })
    write(table, ['Lion'], ['Loup'], ['Lion'])
    until(table, 'reveal')
    // The best of 10 and 20, not their sum.
    expect([0, 2].map((i) => gain(table, i))).toEqual([20, 10])
  })

  it('[BAC-27] with a block', () => {
    const table = played({ nicks: four4.slice(0, 3), settings: { actions: true, rounds: 2 } })
    write(table, ['Lion'], [], [])
    until(table, 'reveal')
    ;[300, 300, 300].forEach((from, i) => setScore(table, i, from))
    expect(table.game.buy(table.ids[2]!, { do: 'block', price: 1000, target: table.ids[1]! } as never)).toBeNull()
    force(table, 'L', 'animal,city,firstname,object,food')
    ask(table, [0, words('Loup'), 1], [1, words('Lapin', 'Lyon'), 1], [2, words('', '', '', 'Lampe'), 1])
    // Cleo has won 20, and a block costs 25.
    expect([0, 1, 2].map((i) => gain(table, i))).toEqual([20, 0, -5])
  })

  it('[BAC-27] with the actions, and doubled', () => {
    const list = 'animal,city,firstname,object,food'
    const table = played({
      nicks: four4.slice(0, 3),
      settings: { actions: true, lastDouble: true, rounds: 2 },
    })
    write(table, ['Lion'], [], [])
    until(table, 'reveal')
    setScore(table, 0, 300)
    setScore(table, 1, 200)
    setScore(table, 2, 100)
    const buy = (i: number, what: 'double' | 'steal', target?: number) =>
      table.game.buy(table.ids[i]!, { do: what, price: 1000, target: table.ids[target ?? 0]! } as never)
    expect(buy(0, 'double')).toBeNull()
    expect(buy(2, 'steal', 1)).toBeNull()
    const paid = [300, 200, 100].map((from, i) => from - score(table, i))
    expect(paid).toEqual([0, 0, 0])
    force(table, 'L', list)
    ask(table, [0, words('Loup', 'Lille', 'Lucie'), 1], [1, words('Lapin', 'Lyon'), 1], [2, words('', '', '', 'Lampe'), 1])
    const [ana, bob, cleo] = table.game.hostView().actions!.map(({ do: kind, points }) => [kind, points]).concat([[]])
    expect([ana, bob, cleo]).toEqual([['double', 60], ['steal', 20], []])
    const gains = table.state.history.at(-1)!.gains
    expect(table.ids.map((id) => gains[id]!.points)).toEqual([60, 40, 20])
    // The last round: each word is worth twice as much.
    until(table, 'ranking')
    until(table, 'intro')
    force(table, 'M')
    ask(table, [0, words('Mouton'), 1], [1, words('Mouton'), 1], [2, words('', 'Marseille'), 1])
    expect([0, 1, 2].map((i) => gain(table, i))).toEqual([20, 20, 40])
    expect(view(table, 2).result!.words![1]).toMatchObject({ points: 40 })
  })
})

describe('the vote', () => {
  it('[BAC-09] nobody judges their own side, and nothing tells whose a word is', () => {
    const table = played({ teams: { Reds: [0, 1] } })
    write(table, ['Laaaa', 'Lyon'], ['', 'Lbbbb'], ['', '', 'Lcccc', 'Lampe'], ['', '', '', 'Ldddd'])
    expect(phase(table)).toBe('vote')
    expect(table.state.endsAt).toBeNull()
    expect([0, 1, 2, 3].map((i) => judged(table, i))).toEqual([
      ['Lcccc', 'Ldddd'],
      ['Lcccc', 'Ldddd'],
      ['Laaaa', 'Lbbbb', 'Ldddd'],
      ['Laaaa', 'Lbbbb', 'Lcccc'],
    ])
    expect(view(table, 0).vote!.words.map(({ id: _, ...word }) => word)).toEqual([
      { category: 'Prénom', text: 'Lcccc', said: null },
      { category: 'Objet', text: 'Ldddd', said: null },
    ])
    // Those of their own side, apart.
    expect(view(table, 0).vote!.own).toEqual([
      { category: 'Animal', text: 'Laaaa' },
      { category: 'Ville', text: 'Lbbbb' },
    ])
    expect(view(table, 3).vote!.own).toEqual([{ category: 'Objet', text: 'Ldddd' }])
    const host = table.game.hostView()
    expect(host.doubts).toEqual([
      { category: 'Animal', words: ['Laaaa'], more: 0 },
      { category: 'Ville', words: ['Lbbbb'], more: 0 },
      { category: 'Prénom', words: ['Lcccc'], more: 0 },
      { category: 'Objet', words: ['Ldddd'], more: 0 },
    ])
    expect(host).toMatchObject({ answered: 0, expected: 4, found: null })
    // What the phone of Dan receives about the round names nobody but Dan.
    const { me: _, podium: __, ...rest } = view(table, 3)
    expect(JSON.stringify(rest)).not.toMatch(/Ana|Bob|Cleo|Reds/)
    for (const id of table.ids.slice(0, 3)) expect(JSON.stringify(rest)).not.toContain(id)
  })

  it('[BAC-10] the majority, a tie, silence, and a change of mind', () => {
    const table = played({ nicks: [...four4, 'Eve'] })
    // Dan and Eve have written nothing: three voters for the words of Ana and Bob, with one of the two.
    write(table, ['Laaaa', 'Lbbbb'], ['', '', 'Lcccc', 'Ldddd'], [], [], [])
    vote(table, 2, 'Laaaa', true)
    vote(table, 3, 'Laaaa', true)
    vote(table, 4, 'Laaaa', false)
    vote(table, 2, 'Lbbbb', true)
    vote(table, 3, 'Lbbbb', true)
    vote(table, 4, 'Lbbbb', false)
    vote(table, 3, 'Lbbbb', false)
    vote(table, 2, 'Lcccc', true)
    vote(table, 3, 'Lcccc', false)
    expect(view(table, 3).vote!.words.find(({ text }) => text === 'Lbbbb')!.said).toBe(false)
    expect(phase(table)).toBe('vote')
    table.game.admin({ do: 'next' })
    expect(states(table)).toEqual({ Laaaa: 'accepted', Lbbbb: 'refused', Lcccc: 'accepted', Ldddd: 'accepted' })
    expect([0, 1].map((i) => gain(table, i))).toEqual([20, 40])
    expect(table.game.hostView().found!.map(({ words, refused }) => [words, refused]).slice(0, 2)).toEqual([
      [[{ text: 'Laaaa', points: 20, nicks: ['Ana'], more: 0 }], []],
      [[], ['Lbbbb']],
    ])
    expect(view(table, 0).result!.words![1]).toEqual({ text: 'Lbbbb', state: 'refused', points: 0 })
  })

  it('[BAC-11] all the words of the others; in a very large game, 40 each, shared out evenly', () => {
    const { votes } = rules.kinds.letters
    const room = (people: number) => {
      const ids = Array.from({ length: people }, (_, i) => `p${i}`)
      const list = ids.flatMap((id, i) =>
        Array.from({ length: 5 }, (_, category): Word => {
          return { category, text: `w${i}${category}`, by: [id], state: 'doubtful' }
        }),
      )
      const ballots = shareOut(list, ids, (id) => id, votes)
      for (const [id, ballot] of Object.entries(ballots)) {
        expect(new Set(ballot).size).toBe(ballot.length)
        expect(ballot.some((at) => list[at]!.by.includes(id))).toBe(false)
      }
      const judges = new Map(list.map((_, at) => [at, 0]))
      for (const at of Object.values(ballots).flat()) judges.set(at, judges.get(at)! + 1)
      return { each: Object.values(ballots).map(({ length }) => length), judges: [...judges.values()] }
    }
    expect(room(8)).toEqual({ each: Array(8).fill(35), judges: Array(40).fill(7) })
    for (let n = 0; n < 100; n++) {
      const { each, judges } = room(12)
      expect(each).toEqual(Array(12).fill(40))
      expect(Math.max(...judges) - Math.min(...judges)).toBeLessThan(3)
    }
    vi.useRealTimers()
    const from = process.cpuUsage()
    expect(room(300).each).toEqual(Array(300).fill(40))
    expect(process.cpuUsage(from).user).toBeLessThan(2_000_000)
  })

  it('[BAC-33] a phone that wakes up during the vote has the words to judge', () => {
    const table = played({ nicks: ['Ana', 'Bob', 'Cleo'] })
    until(table, 'question')
    give(table, 0, words('Laaaa'), 1)
    give(table, 1, words('', 'Lbbbb'), 1)
    table.away.add(1)
    pass(table, 6)
    give(table, 2, words('', '', 'Lcccc'), 7)
    expect(phase(table)).toBe('vote')
    const waited = () => {
      const { answered, expected, voting } = table.game.hostView()
      return [answered, expected, voting!.toSorted()]
    }
    expect([0, 2].map((i) => judged(table, i))).toEqual([['Lbbbb', 'Lcccc'], ['Laaaa', 'Lbbbb']])
    expect(waited()).toEqual([0, 2, ['Ana', 'Cleo']])
    vote(table, 0, 'Lbbbb', true)
    table.game.endVote(table.ids[0]!, table.state.current!.id)
    expect(waited()).toEqual([1, 2, ['Cleo']])
    table.away.clear()
    pass(table, 1)
    expect(judged(table, 1)).toEqual(['Laaaa', 'Lcccc'])
    expect(waited()).toEqual([1, 3, ['Bob', 'Cleo']])
    table.game.endVote(table.ids[2]!, table.state.current!.id)
    expect(phase(table)).toBe('vote')
    vote(table, 1, 'Laaaa', false)
    vote(table, 1, 'Lcccc', false)
    expect(phase(table)).toBe('reveal')
    expect(states(table)).toEqual({ Laaaa: 'refused', Lbbbb: 'accepted', Lcccc: 'refused' })
  })

  it('[BAC-12] no vote when nobody can judge, or when there is nothing to judge', () => {
    const alone = played({ nicks: ['Ana'] })
    write(alone, ['Laaaa'])
    expect(phase(alone)).toBe('reveal')
    expect(gain(alone, 0)).toBe(20)

    const team = played({ nicks: ['Ana', 'Bob'], teams: { Reds: [0, 1] } })
    write(team, ['Laaaa'], ['', 'Lbbbb'])
    expect(phase(team)).toBe('reveal')
    expect(gain(team, 0)).toBe(40)

    const both = played({ nicks: ['Ana', 'Bob'] })
    write(both, ['Laaaa'], ['laaaa'])
    expect(phase(both)).toBe('reveal')
    expect(gain(both, 0)).toBe(10)

    const known = played({ nicks: ['Ana', 'Bob'] })
    write(known, ['Lion'], ['Loup'])
    expect(phase(known)).toBe('reveal')
    expect(gain(known, 0)).toBe(20)
  })

  it('[BAC-13] votes that do not count', () => {
    const table = played({ nicks: ['Ana', 'Bob', 'Cleo'] })
    write(table, ['Laaaa'], ['', 'Lbbbb'], [])
    const { id, vote: open } = table.state.current!
    const at = (text: string) => open!.words.findIndex((word) => word.text === text)
    const late = table.game.join('Eve') as { id: string }
    table.game.vote(table.ids[0]!, id, at('Laaaa'), false)
    table.game.vote(table.ids[1]!, id + 1, at('Laaaa'), false)
    table.game.vote(table.ids[1]!, id, 99, false)
    table.game.vote(late.id, id, at('Laaaa'), false)
    expect(open!.said).toEqual({})
    expect(table.game.playerView(late.id)).toMatchObject({ vote: { words: [], own: [] } })
    table.game.admin({ do: 'next' })
    expect(phase(table)).toBe('reveal')
    table.game.vote(table.ids[1]!, id, at('Laaaa'), false)
    expect(states(table)).toEqual({ Laaaa: 'accepted', Lbbbb: 'accepted' })
    // An answer that comes during a vote is too late, and is not asked for again.
    pass(table, 1)
    force(table)
    until(table, 'question')
    give(table, 0, words('Laaaa'), 1)
    table.game.admin({ do: 'next' })
    expect(phase(table)).toBe('vote')
    expect(table.game.answer(table.ids[1]!, table.state.current!.id, words('Lion')(table), 1)).toBe(true)
    expect(view(table, 1).answer).toBeNull()
  })

  it('[BAC-14] everybody has voted, then a pause, next and skip', () => {
    const table = played({ nicks: ['Ana', 'Bob'], settings: { rounds: 3 } })
    write(table, ['Laaaa'], ['', 'Lbbbb'])
    vote(table, 0, 'Lbbbb', false)
    expect(table.game.hostView()).toMatchObject({ phase: 'vote', answered: 1, expected: 2 })
    vote(table, 1, 'Laaaa', true)
    expect(phase(table)).toBe('reveal')

    pass(table, 1)
    force(table, 'M')
    write(table, ['Maaaa'], ['', 'Mbbbb'])
    vote(table, 0, 'Mbbbb', false)
    pass(table, 600)
    expect(table.game.hostView()).toMatchObject({ phase: 'vote', endsAt: null, answered: 1, voting: ['Bob'] })
    expect([view(table, 0).vote!.done, view(table, 1).vote!.done]).toEqual([true, false])
    table.game.admin({ do: 'pause' })
    const word = table.state.current!.vote!.ballots[table.ids[1]!]![0]!
    table.game.vote(table.ids[1]!, table.state.current!.id, word, false)
    table.game.endVote(table.ids[1]!, table.state.current!.id)
    expect([view(table, 1).vote, table.game.hostView().doubts]).toEqual([null, null])
    pass(table, 60)
    table.game.admin({ do: 'resume' })
    pass(table, 3)
    expect(view(table, 1).vote!.words).toMatchObject([{ text: 'Maaaa', said: null }])
    expect(table.state.endsAt).toBeNull()
    // Late, or for a question that is over.
    table.game.endVote(table.ids[1]!, table.state.current!.id - 1)
    expect(phase(table)).toBe('vote')
    table.game.endVote(table.ids[1]!, table.state.current!.id)
    expect(phase(table)).toBe('reveal')
    expect(states(table)).toEqual({ Maaaa: 'accepted', Mbbbb: 'refused' })
    expect(timeline(table).told).toMatch(/Bob.*has finished voting/)

    until(table, 'intro')
    force(table, 'P')
    write(table, ['Paaaa'], ['', 'Pbbbb'])
    vote(table, 0, 'Pbbbb', false)
    table.game.admin({ do: 'next' })
    expect(phase(table)).toBe('reveal')
    expect(states(table)).toEqual({ Paaaa: 'accepted', Pbbbb: 'refused' })

    pass(table, 1)
    force(table, 'R')
    const before = [score(table, 0), score(table, 1)]
    const played4 = table.state.history.length
    write(table, ['Raaaa'], ['', 'Rbbbb'])
    table.game.admin({ do: 'skip' })
    expect(phase(table)).toBe('ranking')
    expect(table.state.history).toHaveLength(played4)
    expect([score(table, 0), score(table, 1)]).toEqual(before)
    // Skipped at its reveal, the points are taken back.
    until(table, 'intro')
    force(table, 'S')
    ask(table, [0, words('Souris'), 1], [1, nothing, 1])
    expect(score(table, 0)).toBe(before[0]! + 20)
    table.game.admin({ do: 'skip' })
    expect(score(table, 0)).toBe(before[0])
  })

  it('[BAC-15] a voter who leaves, then one who is removed', () => {
    const table = played({ nicks: ['Ana', 'Bob', 'Cleo'] })
    write(table, ['Laaaa'], ['', 'Lbbbb'], ['', '', 'Lcccc'])
    vote(table, 2, 'Laaaa', false)
    table.away.add(2)
    pass(table, 6)
    for (const [i, text] of [[0, 'Lbbbb'], [0, 'Lcccc'], [1, 'Lcccc'], [1, 'Laaaa']] as const) {
      expect(phase(table)).toBe('vote')
      vote(table, i, text, false)
    }
    expect(phase(table)).toBe('reveal')
    expect(states(table)['Laaaa']).toBe('refused')

    table.away.clear()
    pass(table, 1)
    force(table, 'M')
    write(table, ['Maaaa'], [], ['Mccc', '', 'Marie'])
    vote(table, 2, 'Maaaa', false)
    table.game.admin({ do: 'remove', player: table.ids.pop()! })
    expect(phase(table)).toBe('vote')
    vote(table, 1, 'Maaaa', true)
    expect(phase(table)).toBe('reveal')
    expect(states(table)).toEqual({ Maaaa: 'accepted' })
    expect(table.game.hostView().found![0]!.words).toMatchObject([{ text: 'Maaaa', points: 20 }])
    // Removed at the reveal, an author leaves the word there, without a name.
    table.game.admin({ do: 'remove', player: table.ids.shift()! })
    expect(table.game.hostView().found![0]!.words).toMatchObject([{ text: 'Maaaa', points: 20, nicks: [] }])
  })

  it('[BAC-16] a restart while the players write, then during the vote', () => {
    let table = played({ nicks: ['Ana', 'Bob'] })
    const [first, second] = table.state.round!.keys
    until(table, 'question')
    give(table, 0, words('Lion'), 1)
    table = reopen(table, JSON.stringify(table.state))
    expect(phase(table)).not.toBe('question')
    expect(table.state.current!.key).toBe(second)
    expect(table.state.history).toEqual([])
    expect(first).not.toBe(second)
    table.game.admin({ do: 'resume' })
    force(table, 'M')
    write(table, ['Maaaa'], ['', 'Mbbbb'])
    vote(table, 0, 'Mbbbb', false)
    // Saved after a vote, because somebody has joined for example; by the version that gave it 20 s, and no
    // word to judge to a phone asleep.
    const old = JSON.parse(JSON.stringify(table.state)) as GameState
    old.endsAt = Date.now() + 20_000
    delete old.current!.vote!.ballots[table.ids[1]!]
    table = reopen(table, JSON.stringify(old))
    expect(phase(table)).toBe('vote')
    expect(table.state.paused).not.toBeNull()
    pass(table, 30)
    table.game.admin({ do: 'resume' })
    pass(table, 3)
    expect(view(table, 0).vote!.words).toMatchObject([{ text: 'Mbbbb', said: null }])
    expect(view(table, 1).vote!.words).toMatchObject([{ text: 'Maaaa', said: null }])
    expect(table.state.endsAt).toBeNull()
    pass(table, 30)
    expect(phase(table)).toBe('vote')
    vote(table, 0, 'Mbbbb', true)
    vote(table, 1, 'Maaaa', false)
    expect(phase(table)).toBe('reveal')
    expect([0, 1].map((i) => gain(table, i))).toEqual([0, 20])
  })
})

describe('in a game', () => {
  it('[BAC-18] duration, shortcuts and a game without questions', () => {
    expect(estimateSeconds(rules, ['letters'])).toBe(419)
    expect(estimateSeconds(rules, ['letters'], { questions: { letters: 3 } })).toBe(564.5)
    const sizes = (['short', 'normal', 'long'] as const).map((it) => sizesFor(rules, it).letters)
    expect(sizes).toEqual([1, 2, 3])
    const start = (kinds: Kind[]) => {
      const table = lobby({ settings: { kinds, themes: [], packs: [] } })
      expect(table.game.hostView().startable).toBe(!kinds.includes('truefalse'))
      table.game.admin({ do: 'start' })
      return phase(table)
    }
    expect(start(['letters'])).toBe('intro')
    expect(start(['letters', 'sudoku'])).toBe('intro')
    expect(start(['letters', 'sudoku', 'truefalse'])).toBe('lobby')
  })

  it('[BAC-23] neither the level nor the figures of the sure rounds move', () => {
    const table = played({
      nicks: ['Ana', 'Bob'],
      settings: { kinds: ['letters'], rounds: 1, adaptive: true },
    })
    const { level } = table.state
    const all = words('Loup', 'Lille', 'Lucie', 'Lampe', 'Lasagnes')
    ask(table, [0, all, 1], [1, words('Lion'), 1])
    expect(table.state.level).toBe(level)
    expect(table.game.hostView().shift).toBeNull()
    pass(table, 1)
    force(table, 'M')
    ask(table, [0, words('Bear'), 1])
    until(table, 'podium')
    const { recap } = table.game.hostView()
    expect(recap).toMatchObject({ questions: 2, answers: 3, share: null, awards: [], hardest: null, easiest: null })
    expect(view(table, 0).recap).toMatchObject({
      ...{ right: 1, partial: 0, missed: 1, silent: 0, average: null, streak: 0 },
      bestQuestion: { text: 'La lettre L', points: 100 },
    })
    expect(view(table, 1).recap).toMatchObject({ right: 0, partial: 1, missed: 0, silent: 1 })
    // The review file has nothing to say of it.
    expect(table.events.asked).not.toHaveBeenCalled()
  })

  it('[BAC-23] in a team, no question is the best of one member', () => {
    const table = played({ nicks: ['Ana', 'Bob', 'Cleo'], teams: { Reds: [0, 1] }, settings: { rounds: 1 } })
    write(table, ['Lion', 'Lyon'], ['', '', 'Lucie'], ['Loup'])
    until(table, 'podium')
    expect(view(table, 0).recap!.bestQuestion).toBeNull()
    expect(view(table, 2).recap!.bestQuestion).not.toBeNull()
  })

  it('[BAC-26] a game saved before this round goes on to its podium', () => {
    const before = started({ nicks: ['Ana', 'Bob'], settings: { kinds: ['truefalse', 'risk'], rounds: 3 } })
    ask(before, [0, before.state.round!.kind === 'risk' ? four('Danube') : bool(true), 2])
    const saved = JSON.stringify(before.state)
    expect(saved).not.toContain('letters')
    const table = reopen(before, saved)
    table.game.admin({ do: 'resume' })
    const seen = new Set<Kind>()
    while (phase(table) !== 'podium') {
      seen.add(table.state.round!.kind as Kind)
      table.game.admin({ do: 'next' })
      pass(table, 0.25)
    }
    expect(seen).toEqual(new Set(['truefalse', 'risk']))
    expect(view(table, 0).recap).not.toBeNull()
  })

  it('[BAC-29] the phone vibrates for the vote, when it has words to judge', () => {
    /** What is felt second by second, in the question then in the vote. */
    const felt = (judging: boolean) => {
      const watch = pulseWatch()
      const list: string[] = []
      for (let left = 90; left > 0; left--) {
        const pulse = watch({ question: 1, called: true, left, limit: 90, choosing: false, attacked: false })
        if (pulse) list.push(`${pulse} ${left}`)
      }
      // As Player.svelte says it: no time left to follow.
      for (let second = 1; second <= 60; second++) {
        const pulse = watch({ question: -1, called: judging, left: 0, limit: 0, choosing: false, attacked: false })
        if (pulse) list.push(`${pulse} vote ${second}`)
      }
      return list
    }
    expect(felt(true)).toEqual(['open 90', 'hurry 5', 'open vote 1'])
    expect(felt(false)).toEqual(['open 90', 'hurry 5'])
  })

  it('[BAC-31] the number of questions of a whole game', () => {
    const total = (rounds: number, lang: Lang, kinds: Kind[] = ['letters']) => {
      const stock = new Map([['truefalse', new Map([['one', 10]])]] as const)
      return totalOf(rules, { lang, kinds, rounds, mixed: true }, stock)
    }
    expect(total(2, 'fr')).toEqual({ count: 4, exact: true })
    expect(total(12, 'fr')).toEqual({ count: 20, exact: false })
    expect(total(12, 'en')).toEqual({ count: 22, exact: false })
    expect(total(4, 'fr', ['letters', 'truefalse'])).toEqual({ count: 16, exact: false })
  })

  it('[BAC-30] a vote before and after a mini-game', () => {
    const begin = () => {
      const table = played({ nicks: ['Ana', 'Bob'], settings: { rounds: 2, questions: { letters: 1 } } })
      table.state.interludes = [{ kind: 'mini', game: 'sums', keys: [miniKey('sums', 'normal', 1)], round: 1 }]
      write(table, ['Laaaa'], ['', 'Lbbbb'])
      expect(phase(table)).toBe('vote')
      return table
    }
    const mini = ({ game }: Table) => game.hostView().interlude?.game ?? null
    const reveals = (table: Table, ...lists: string[][]) => {
      vote(table, 0, lists[1]!.at(-1)!, false)
      vote(table, 1, lists[0]!.at(-1)!, true)
      expect(phase(table)).toBe('reveal')
      expect(states(table)).toEqual({ [lists[0]!.at(-1)!]: 'accepted', [lists[1]!.at(-1)!]: 'refused' })
      expect([0, 1].map((i) => gain(table, i))).toEqual([20, 0])
      expect(mini(table)).toBeNull()
    }
    const secondRound = (table: Table) => {
      expect([table.state.roundIndex, table.state.round!.kind]).toEqual([1, 'letters'])
      force(table, 'M')
      write(table, ['Maaaa'], ['', 'Mbbbb'])
      expect([phase(table), mini(table), table.state.round!.index]).toEqual(['vote', null, 0])
      reveals(table, ['Maaaa'], ['', 'Mbbbb'])
    }
    const playMini = (table: Table) => {
      expect(phase(table)).toBe('ranking')
      table.game.admin({ do: 'next' })
      expect([phase(table), mini(table)]).toEqual(['intro', 'sums'])
      until(table, 'question')
      expect(view(table, 0).vote).toBeNull()
      // Nobody answers: nothing to vote on.
      until(table, 'reveal')
      expect(mini(table)).toBe('sums')
      table.game.admin({ do: 'next' })
      expect(mini(table)).toBeNull()
    }

    const table = begin()
    reveals(table, ['Laaaa'], ['', 'Lbbbb'])
    table.game.admin({ do: 'next' })
    playMini(table)
    expect(phase(table)).toBe('intro')
    secondRound(table)

    const skipped = begin()
    skipped.game.admin({ do: 'skip' })
    expect(skipped.state.history).toEqual([])
    playMini(skipped)
    secondRound(skipped)

    let restarted = begin()
    vote(restarted, 0, 'Lbbbb', true)
    restarted = reopen(restarted, JSON.stringify(restarted.state))
    expect(phase(restarted)).toBe('vote')
    restarted.game.admin({ do: 'resume' })
    pass(restarted, 3)
    reveals(restarted, ['Laaaa'], ['', 'Lbbbb'])
    restarted.game.admin({ do: 'next' })
    restarted.game.admin({ do: 'next' })
    until(restarted, 'question')
    expect(mini(restarted)).toBe('sums')
    restarted = reopen(restarted, JSON.stringify(restarted.state))
    restarted.game.admin({ do: 'resume' })
    expect(mini(restarted)).toBeNull()
    secondRound(restarted)
  })

  it('[BAC-32] a duel before a round, and none during its vote', () => {
    let table = played({ nicks: ['Ana', 'Bob', 'Cleo'], settings: { rounds: 2, duels: true } })
    const mini = { kind: 'mini' as const, game: 'sums' as const, keys: [miniKey('sums', 'normal', 1)] }
    table.state.interludes = [{ ...mini, round: 1 }]
    setScore(table, 0, 300)
    setScore(table, 1, 200)
    until(table, 'ranking')
    const [ana, , cleo] = table.ids as [string, string, string]
    expect(view(table, 2).rivals).toHaveLength(2)
    expect(table.game.hostView().themeChoice).toBeNull()
    expect(table.game.challenge(cleo, ana)).toBeNull()
    until(table, 'intro')
    expect(table.game.hostView().duel).toMatchObject({ challenger: { name: 'Cleo' }, opponent: { name: 'Ana' } })
    ask(table, [2, four('Danube'), 3])
    expect([gain(table, 2), table.state.history.at(-1)!.kind]).toEqual([200, 'duel'])

    until(table, 'intro')
    expect(table.game.hostView()).toMatchObject({ duel: null, interlude: { game: 'sums' } })
    until(table, 'reveal')
    until(table, 'intro')
    expect(table.game.hostView()).toMatchObject({ duel: null, interlude: null, round: { index: 1, kind: 'letters', theme: null } })
    force(table)
    write(table, ['Laaaa'], ['', 'Lbbbb'], ['', '', 'Lcccc'])
    const quiet = () => {
      expect(phase(table)).toBe('vote')
      expect(table.game.hostView()).toMatchObject({ duel: null, duelAhead: false })
      expect(table.ids.map((_, i) => view(table, i).rivals)).toEqual(table.ids.map(() => null))
      expect(table.game.challenge(cleo, table.ids[1]!)).toBe('duel-refused')
    }
    quiet()
    table = reopen(table, JSON.stringify(table.state))
    table.game.admin({ do: 'resume' })
    pass(table, 3)
    quiet()
    vote(table, 1, 'Lcccc', false)
    table.game.admin({ do: 'remove', player: table.ids.shift()! })
    expect(judged(table, 0)).toEqual(['Lcccc'])
    expect(table.game.hostView().doubts!.flatMap(({ words }) => words)).toEqual(['Lbbbb', 'Lcccc'])
    vote(table, 1, 'Lbbbb', true)
    expect(phase(table)).toBe('reveal')
    expect(states(table)).toEqual({ Lbbbb: 'accepted', Lcccc: 'refused' })
    expect([score(table, 0), score(table, 1)]).toEqual([220, 200])
  })

  it('[BAC-28] no theme, no choice before it, and the free actions of the last side', () => {
    for (let game = 0; game < 10; game++) {
      const table = lobby({
        nicks: ['Ana', 'Bob', 'Cleo'],
        settings: { kinds: ['letters', 'risk', 'truefalse'], rounds: 9, actions: true, mixed: false },
      })
      const seen: Kind[] = []
      browse(table, ({ state, game: engine }) => {
        const host = engine.hostView()
        if (state.phase === 'intro') seen.push(state.round!.kind as Kind)
        if (state.phase === 'intro') expect(state.round!.theme === null).toBe(state.round!.kind === 'letters')
        if (host.question?.kind === 'letters') expect(host.question.theme).toBeNull()
        if (state.phase !== 'ranking' || host.nextKind !== 'letters') return
        expect(host.themeChoice).toBeNull()
        const last = host.standings.at(-1)!.id
        expect(engine.playerView(last)!.freeAction).toBe(true)
      })
      expect(seen).toContain('letters')
      expect(seen.filter((kind, i) => kind === 'letters' && seen[i - 1] === 'letters')).toEqual([])
      table.game.dispose()
    }
  })

  it('[BAC-12] a typed answer of another kind is never put to the vote', () => {
    const table = started({ nicks: ['Ana', 'Bob'] })
    ask(table, [0, typed('Laaaa'), 1], [1, nothing, 1])
    expect(table.state.history.at(-1)!.words).toBeUndefined()
  })
})
