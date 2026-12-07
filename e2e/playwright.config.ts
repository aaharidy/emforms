/**
 * Playwright Config
 *
 * Start the playground first (`pnpm dev:node` → 4500, `pnpm dev:cf` → 4510). Traces and screenshots go to the ignored test-results/.
 */

/**
 * External Dependencies
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  globalSetup: './engine/global-setup.ts',
  timeout: 15_000,
  expect: { timeout: 3_000 },
  fullyParallel: true,
  retries: 0,
  outputDir: 'test-results',
  reporter: [['list']],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'node',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.EMFORMS_NODE_URL ?? 'http://127.0.0.1:4500' },
    },
    {
      name: 'cloudflare',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.EMFORMS_CF_URL ?? 'http://127.0.0.1:4510' },
    },
  ],
});
