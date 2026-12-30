import { defineConfig } from 'vitest/config'

// These play in real time, over real sockets: a tap a tenth of a second late costs points. They run once
// the others are over, which take every core.
const sockets = ['test/network.test.ts', 'test/server.test.ts']
const run = (name: string, groupOrder: number, include: string[], exclude: string[] = []) => ({
  test: { name, include, exclude, sequence: { groupOrder } },
})

export default defineConfig({
  test: { projects: [run('engine', 0, ['test/**/*.test.ts'], sockets), run('sockets', 1, sockets)] },
})
