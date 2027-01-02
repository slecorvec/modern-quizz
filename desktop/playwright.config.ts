import { defineConfig } from '@playwright/test'

/** The packaged application, as desktop:build leaves it. Each test starts its own, always on the same port. */
export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  outputDir: '../test-results',
})
