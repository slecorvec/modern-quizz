import { roomCode } from '../shared/ballot.ts'
import { longestWord, perLetter } from '../shared/letters.ts'
import { media } from '../shared/media.ts'
import { notices, vibrates } from '../shared/messages.ts'
import { breakSteps, longestChain } from '../shared/rules.ts'
import { longestName, tierListModes } from '../shared/tier-list.ts'
import { attacks, difficulties, fixedSize, kinds, langs, mostOf } from '../shared/types.ts'

/** JSON Schemas of everything that comes from outside: a message that does not fit is refused. */

const text = (maxLength: number) => ({ type: 'string', maxLength })
const integer = { type: 'integer' }
const object = (properties: Record<string, object>, optional: string[] = []) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  properties,
})
const word = (value: string) => ({ const: value })

/** The size and the meaning of the list are for the engine to check. */
const digits = (maximum: number, maxItems: number) => ({
  type: 'array',
  items: { type: 'integer', minimum: 0, maximum },
  maxItems,
})

const answer = {
  oneOf: [
    object({ mode: { enum: ['two', 'four'] }, choice: { type: 'integer', minimum: 0, maximum: 3 } }),
    object({ mode: word('typed'), text: text(80) }),
    object({ mode: word('song'), artist: text(80), title: text(80) }),
    object({ mode: word('bool'), value: { type: 'boolean' } }),
    object({ mode: word('number'), value: { type: 'number', minimum: 0, maximum: 1e15 } }),
    object({ mode: word('order'), order: digits(4, 5) }),
    object({ mode: word('picks'), picks: digits(5, 6) }),
    object({ mode: word('chain'), texts: { type: 'array', items: text(80), maxItems: longestChain } }),
    object({ mode: word('grid'), cells: digits(6, 36) }),
    object({
      mode: word('words'),
      words: { type: 'array', items: text(longestWord), maxItems: perLetter },
    }),
    object({ mode: word('mini'), play: digits(24, 30) }),
    object({ mode: { enum: ['stop', 'pass'] } }),
  ],
}

const reason = { enum: ['wrong', 'ambiguous', 'wording', 'hard', 'other'] }

const pause = { type: 'integer', minimum: breakSteps[0], maximum: breakSteps.at(-1) }

const action = {
  oneOf: [
    object({ do: { enum: ['start', 'pause', 'resume', 'next', 'skip', 'stop', 'close'] } }),
    object({ do: word('flag'), reason }, ['reason']),
    object({ do: word('breaks'), reveal: pause, ranking: pause }),
    object({
      do: word('adjust'),
      id: text(40),
      by: { type: 'integer', minimum: -10_000, maximum: 10_000 },
    }),
    object({ do: word('rename'), id: text(40), name: text(64) }),
    object({ do: word('remove'), player: text(40) }),
    object({ do: word('move'), player: text(40), team: { type: ['string', 'null'], maxLength: 40 } }),
  ],
}

/** Tier list: a character, as the phones show it. */
const named = { name: text(longestName), work: text(longestName) }
const card = object({ ...named, en: object(named, ['name', 'work']) }, ['en'])
const poll = object(
  {
    id: integer,
    mode: { enum: tierListModes },
    question: text(90),
    seconds: { type: 'integer', minimum: 0, maximum: 3600 },
    cards: { type: 'array', items: card, minItems: 1, maxItems: 2 },
    free: digits(9, 10),
  },
  ['free'],
)
const room = { type: 'string', pattern: roomCode }
const secret = { type: 'string', minLength: 16, maxLength: 64 }

export const clientMessage = {
  oneOf: [
    object({ type: word('hello'), role: word('host'), code: text(8), key: text(100) }),
    object({ type: word('hello'), role: word('player'), code: text(8), key: text(100) }, ['key']),
    object({ type: word('join'), nick: text(64) }),
    object({ type: word('recover'), recovery: text(20) }),
    object({ type: word('ping'), at: { type: 'number' } }),
    object({ type: word('visible'), visible: { type: 'boolean' } }),
    object({ type: word('ready'), question: integer }),
    object({ type: word('go'), page: integer, on: { type: 'boolean' } }),
    object({ type: word('answer'), question: integer, answer, seconds: { type: 'number' } }),
    object({ type: word('vote'), question: integer, word: integer, ok: { type: 'boolean' } }),
    object({ type: word('voted'), question: integer }),
    object({ type: word('progress'), question: integer, done: { type: 'integer', minimum: 0 } }),
    object({ type: word('theme'), theme: text(60) }),
    object({ type: word('round'), kind: { enum: kinds } }),
    object({ type: word('duel'), do: word('ask'), target: text(40) }),
    object({ type: word('duel'), do: word('theme'), theme: text(60) }),
    object({ type: word('token'), on: { type: 'boolean' } }),
    object({ type: word('star'), text: text(80) }),
    object({ type: word('team'), do: word('create'), name: text(64) }),
    object({ type: word('team'), do: word('join'), team: text(40) }),
    object({ type: word('team'), do: word('leave') }),
    object({ type: word('flag'), reason }, ['reason']),
    object({ type: word('action'), do: word('double') }),
    object({ type: word('action'), do: { enum: attacks }, target: text(40) }),
    object({ type: word('lifeline'), question: integer, do: { enum: ['fifty', 'room'] } }),
    object({ type: word('lifeline'), question: integer, do: word('peek'), target: text(40) }),
    object(
      { type: word('track'), question: integer, ok: { type: 'boolean' }, start: { type: 'number', minimum: 0, maximum: 1e6 } },
      ['start'],
    ),
    object({ type: word('device'), browser: text(30), system: text(30), vibrates: { enum: vibrates } }),
    object({ type: word('notice'), of: { enum: notices }, ok: { type: 'boolean' } }),
    object({ type: word('admin'), action }),
    object({ type: word('hello'), role: { enum: ['main', 'voter'] }, code: room, key: secret }),
    object({ type: word('poll'), poll: { oneOf: [{ type: 'null' }, poll] } }),
    object({ type: word('decide'), poll: integer, choice: { type: 'integer', minimum: 0, maximum: 9 } }, ['choice']),
    object({ type: word('choose'), poll: integer, choice: { type: 'integer', minimum: 0, maximum: 9 } }),
  ],
}

const list = (items: object, maxItems: number, minItems = 0) => ({
  type: 'array',
  items,
  minItems,
  maxItems,
  uniqueItems: true,
})

const sized = kinds.filter((kind) => !fixedSize(kind))
const questions = object(
  Object.fromEntries(
    sized.map((kind) => [kind, { type: 'integer', minimum: 1, maximum: mostOf(kind) }]),
  ),
  sized,
)

export const gameSettings = object({
  lang: { enum: langs },
  difficulty: { enum: Object.keys(difficulties) },
  rounds: { type: 'integer', minimum: 1, maximum: 20 },
  kinds: list({ enum: kinds }, kinds.length, 1),
  // Sudoku and "categories" need neither; without any question for the other kinds, the engine does not start.
  themes: list(text(60), 100),
  without: list(text(121), 500),
  packs: list(text(100), 100),
  lastDouble: { type: 'boolean' },
  teams: { type: 'boolean' },
  actions: { type: 'boolean' },
  ownMusic: { type: 'boolean' },
  mixed: { type: 'boolean' },
  adaptive: { type: 'boolean' },
  breaks: object({ reveal: pause, ranking: pause }, ['reveal', 'ranking']),
  games: { type: 'boolean' },
  duels: { type: 'boolean' },
  tokens: { type: 'boolean' },
  pot: { type: 'boolean' },
  star: { type: 'boolean' },
  media: list({ enum: media }, media.length),
  guests: { type: 'boolean' },
  questions,
}, ['without', 'ownMusic', 'mixed', 'adaptive', 'breaks', 'games', 'duels', 'tokens', 'pot', 'star', 'media', 'guests', 'questions'])

export const maxTracks = 500
/** The files of the admin's folder: their names only. */
export const trackNames = object({ paths: list(text(400), maxTracks) })
