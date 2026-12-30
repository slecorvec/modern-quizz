import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { Journal } from '../server/journal.ts'
import type { Table } from './engine.ts'

/** What the journal of a game makes the server print, and the timeline that its command gives. */
export function timeline({ state, events }: Table): { printed: string; told: string } {
  const folder = mkdtempSync(join(tmpdir(), 'quiz-'))
  const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
  const log = new Journal(folder, 'info').open(state)
  for (const call of events.log.mock.calls) log(...call)
  const printed = spy.mock.calls.flat().join('\n')
  spy.mockRestore()
  const env = { ...process.env, DATA_DIR: folder, TZ: 'UTC' }
  const told = execFileSync(process.execPath, ['server/timeline.ts', state.code], {
    cwd: join(import.meta.dirname, '..'),
    env,
    encoding: 'utf8',
  })
  return { printed, told }
}
