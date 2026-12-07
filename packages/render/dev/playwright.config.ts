/**
 * Playwright Config: render demo (static, no EmDash)
 *
 * Starts `dev/server.mjs` on 127.0.0.1:4600 (or `EMFORMS_DEMO_PORT`). Results go to the ignored `dev/.out/`; nothing is left in the repo.
 */

/**
 * External Dependencies
 */
import { defineConfig, devices } from '@playwright/test';

const baseURL = `http://127.0.0.1:${process.env.EMFORMS_DEMO_PORT ?? 4600}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 15_000,
  expect: { timeout: 3_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  outputDir: './.out/test-results',
  reporter: [['list']],
  use: { baseURL, trace: 'off', screenshot: 'off' },
  webServer: {
    command: 'node dev/server.mjs',
    url: `${baseURL}/`,
    reuseExistingServer: false,
    timeout: 60_000,
    cwd: '..',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, grepInvert: /@nojs/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grepInvert: /@nojs/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grepInvert: /@nojs/ },
    { name: 'chromium-nojs', use: { ...devices['Desktop Chrome'], javaScriptEnabled: false }, grep: /@nojs/ },
    { name: 'firefox-nojs', use: { ...devices['Desktop Firefox'], javaScriptEnabled: false }, grep: /@nojs/ },
    { name: 'webkit-nojs', use: { ...devices['Desktop Safari'], javaScriptEnabled: false }, grep: /@nojs/ },
  ],
});
