import { attacks, difficulties, kinds, langs } from '../shared/types.ts'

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

const answer = {
  oneOf: [
    object({ mode: { enum: ['two', 'four'] }, choice: { type: 'integer', minimum: 0, maximum: 3 } }),
    object({ mode: word('typed'), text: text(80) }),
    object({ mode: word('bool'), value: { type: 'boolean' } }),
    object({ mode: word('pass') }),
  ],
}

const action = {
  oneOf: [
    object({ do: { enum: ['start', 'pause', 'resume', 'next', 'skip', 'stop', 'close'] } }),
    object({ do: word('flag'), reason: { enum: ['wrong', 'ambiguous', 'wording', 'hard', 'other'] } }, [
      'reason',
    ]),
    object({
      do: word('adjust'),
      id: text(40),
      by: { type: 'integer', minimum: -10_000, maximum: 10_000 },
    }),
    object({ do: word('rename'), id: text(40), name: text(64) }),
    object({ do: word('remove'), player: text(40) }),
    object({ do: word('move'), player: text(40), team: { type: ['string', 'null'], maxLength: 40 } }),
    object({ do: word('claim'), id: integer, accept: { type: 'boolean' } }),
  ],
}

export const clientMessage = {
  oneOf: [
    object({ type: word('hello'), role: word('host'), code: text(8), key: text(100) }),
    object({ type: word('hello'), role: word('player'), code: text(8), key: text(100) }, ['key']),
    object({ type: word('join'), nick: text(64) }),
    object({ type: word('recover'), recovery: text(20) }),
    object({ type: word('ping'), at: { type: 'number' } }),
    object({ type: word('visible'), visible: { type: 'boolean' } }),
    object({ type: word('ready'), question: integer }),
    object({ type: word('answer'), question: integer, answer, seconds: { type: 'number' } }),
    object({ type: word('theme'), theme: text(60) }),
    object({ type: word('team'), do: word('create'), name: text(64) }),
    object({ type: word('team'), do: word('join'), team: text(40) }),
    object({ type: word('team'), do: word('leave') }),
    object({ type: word('claim') }),
    object({ type: word('action'), do: word('double'), price: integer }),
    object({ type: word('action'), do: { enum: attacks }, target: text(40), price: integer }),
    object({ type: word('admin'), action }),
  ],
}

const list = (items: object, maxItems: number) => ({
  type: 'array',
  items,
  minItems: 1,
  maxItems,
  uniqueItems: true,
})

export const gameSettings = object({
  lang: { enum: langs },
  difficulty: { enum: Object.keys(difficulties) },
  rounds: { type: 'integer', minimum: 1, maximum: 20 },
  kinds: list({ enum: kinds }, kinds.length),
  themes: list(text(60), 100),
  packs: list(text(100), 100),
  lastDouble: { type: 'boolean' },
  teams: { type: 'boolean' },
  actions: { type: 'boolean' },
})
