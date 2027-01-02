import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')

/** Where the cases of each level are looked for. The manual ones have no test. */
const places: Record<string, string[]> = {
  unit: readdirSync(join(root, 'test')).map((name) => `test/${name}`),
  network: ['network', 'server', 'life', 'ballots'].map((name) => `test/${name}.test.ts`),
  e2e: readdirSync(join(root, 'e2e')).map((name) => `e2e/${name}`),
  ci: ['.github/workflows/ci.yml'],
  desktop: ['desktop/app.spec.ts'],
}
const cases = [...read('docs/acceptance-tests.md').matchAll(/^\| ([A-Z0-9]+-\d+) \|.*\| (\w+) \|$/gm)]

it('every case of the acceptance test book has its test, and the other way round', () => {
  const levels = new Map(cases.map(([, id, level]) => [id!, level!]))
  expect(levels.size).toBe(cases.length)
  const missing = cases
    .filter(([, id, level]) => places[level!]?.every((path) => !read(path).includes(`[${id}]`)))
    .map(([, id]) => id)
  const known = Object.values(places).flat().flatMap((path) => {
    return [...read(path).matchAll(/\[([A-Z]+-\d+)\]/g)].map(([, id]) => id!)
  })
  expect({ missing, unknown: known.filter((id) => !levels.has(id)) }).toEqual({ missing: [], unknown: [] })
})
