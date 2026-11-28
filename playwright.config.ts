import { defineConfig } from '@playwright/test'

// The tests start the app the same way the user does, with `npm run dev`,
// but on their own ports and their own database, so they never touch your data.
const WEB_PORT = 5174
const API_PORT = 8001

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true, // a stray test.only would quietly skip every other test
  timeout: 30_000,
  expect: { timeout: 7_000 },
  // On CI, an HTML report too, which the workflow uploads when a check fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: `http://127.0.0.1:${WEB_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      ACCOUNTABLE_DB: 'data/e2e.db',
      ACCOUNTABLE_API_PORT: String(API_PORT),
      ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
      ACCOUNTABLE_NO_OPEN: '1',
      ACCOUNTABLE_TESTING: '1',
    },
  },
})
