import type { Difficulty } from './types.ts'

/** A grid read line by line, 4 × 4 or 6 × 6. Zero: a cell to fill. */
export type Grid = number[]
export interface Sudoku {
  givens: Grid
  solution: Grid
}

const shapes = {
  4: { width: 2, height: 2, empty: 10 },
  6: { width: 3, height: 2, empty: 20 },
}
export const sizeOf = (grid: readonly number[]) => (grid.length === 16 ? 4 : 6)
/** Blocks are 2 × 2, or 3 wide and 2 high. */
export const blockOf = (size: 4 | 6) => shapes[size]

/** The cells of the row, the column and the block of a cell, which is one of them. */
function around(grid: Grid, at: number): Set<number> {
  const size = sizeOf(grid)
  const { width, height } = shapes[size]
  const [row, column] = [Math.floor(at / size), at % size]
  const [top, left] = [row - (row % height), column - (column % width)]
  const cells = new Set<number>()
  for (let i = 0; i < size; i++) {
    cells.add(row * size + i)
    cells.add(i * size + column)
    cells.add((top + Math.floor(i / width)) * size + left + (i % width))
  }
  return cells
}

/** What can still go in a cell. */
function allowed(grid: Grid, at: number): number[] {
  const size = sizeOf(grid)
  const taken = new Set([...around(grid, at)].map((i) => grid[i]!))
  return Array.from({ length: size }, (_, i) => i + 1).filter((n) => !taken.has(n))
}

/** The right cells that a wrong one repeats, in its row, its column or its block. */
export function repeated(grid: Grid, solution: Grid): Set<number> {
  const wrong = [...grid.keys()].filter((i) => grid[i] && grid[i] !== solution[i])
  const cells = wrong.flatMap((at) => [...around(grid, at)].filter((i) => grid[i] === grid[at]))
  return new Set(cells.filter((i) => grid[i] === solution[i]))
}

/** The solutions of a grid, `limit` at most; `order` decides which one comes first. */
export function solve(grid: Grid, limit = 2, order = (numbers: number[]) => numbers): Grid[] {
  let at = -1
  let choices: number[] = []
  for (const [i, value] of grid.entries()) {
    if (value !== 0) continue
    const possible = allowed(grid, i)
    if (at === -1 || possible.length < choices.length) [at, choices] = [i, possible]
  }
  if (at === -1) return [grid]
  const found: Grid[] = []
  for (const value of order(choices)) {
    found.push(...solve(grid.with(at, value), limit - found.length, order))
    if (found.length >= limit) break
  }
  return found
}

/** A new grid with a single solution. */
export function makeSudoku(
  difficulty: Difficulty,
  shuffle: <T>(items: readonly T[]) => T[],
): Sudoku {
  const size = difficulty === 'hard' ? 6 : 4
  for (;;) {
    const [solution] = solve(new Array<number>(size * size).fill(0), 1, shuffle) as [Grid]
    let givens = solution
    let left = shapes[size].empty
    for (const at of shuffle([...solution.keys()])) {
      if (left === 0) return { givens, solution }
      const without = givens.with(at, 0)
      if (solve(without).length > 1) continue
      givens = without
      left--
    }
    if (left === 0) return { givens, solution }
  }
}

/** The key of a grid holds the whole grid: it is found again after a restart, or from a flag. */
export const sudokuKey = ({ givens, solution }: Sudoku) =>
  `sudoku/${givens.join('')}/${solution.join('')}`
export function readSudoku(key: string): Sudoku | null {
  // Nothing else will do: a pack could be named "sudoku" too.
  const [, givens, solution] = /^sudoku\/(\d+)\/(\d+)$/.exec(key) ?? []
  if (!givens || !solution) return null
  return { givens: Array.from(givens, Number), solution: Array.from(solution, Number) }
}
