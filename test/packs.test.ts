import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadLibrary } from '../server/packs.ts'
import { judgeTyped, normalise } from '../shared/typed.ts'

const own = new URL('../packs', import.meta.url).pathname

describe('packs of the repository', () => {
  const { library, problems } = loadLibrary([own])
  const questions = library.packs.flatMap((pack) => Object.values(pack.questions).flat())

  it('are all valid', () => {
    expect(problems).toEqual([])
    expect(questions.length).toBeGreaterThan(1400)
  })

  it('accept their own answers when typed, and refuse their wrong choices', () => {
    for (const question of questions) {
      if (question.type === 'truefalse') continue
      expect(normalise(question.answer), question.key).not.toBe('')
      const accepted = [question.answer, ...(question.accept ?? [])]
      const wrong = question.type === 'choice' ? question.wrong : []
      for (const text of accepted) expect(judgeTyped(text, accepted, wrong)).toBe('right')
      for (const text of wrong) {
        expect(judgeTyped(text, accepted, wrong), `${question.key}: ${text}`).toBe('wrong')
      }
    }
  })
})

describe('a broken pack', () => {
  it('loses its bad questions, not the good ones', () => {
    const folder = mkdtempSync(join(tmpdir(), 'packs-'))
    const pack = join(folder, 'mine')
    mkdirSync(pack)
    writeFileSync(join(folder, 'themes.json'), '[{"id":"x","fr":"X","en":"X"}]')
    writeFileSync(join(pack, 'pack.json'), '{"title":"T","author":"A","licence":"0BSD"}')
    const good = {
      id: 'a',
      type: 'truefalse',
      theme: 'x',
      difficulty: 1,
      text: 'T',
      status: 'unverified',
      answer: true,
    }
    writeFileSync(
      join(pack, 'questions.fr.json'),
      JSON.stringify({
        questions: [
          good,
          good,
          { ...good, id: 'b', answer: 'yes' },
          { ...good, id: 'c', theme: 'y' },
          { ...good, id: 'd', type: 'other' },
        ],
      }),
    )
    mkdirSync(join(folder, 'empty'))
    writeFileSync(join(folder, 'other.zip'), '')
    const { library, problems } = loadLibrary([folder, join(folder, 'missing')])
    expect(library.packs[0]!.questions['fr']!.map(({ key }) => key)).toEqual(['mine/a'])
    expect(problems).toHaveLength(6)
  })
})
