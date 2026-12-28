import { defineConfig } from '@playwright/test'

const port = Number(process.env['E2E_PORT'] ?? 8181)
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: process.env['CI'] ? 2 : 3,
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  // The web app must be built first: npm run build.
  webServer: {
    command: 'node e2e/server.ts',
    env: { PORT: String(port) },
    url: `http://127.0.0.1:${port}/healthz`,
    reuseExistingServer: false,
  },
})
