/**
 * Playwright Config (CI)
 *
 * The local config with one project per browser for one playground. EMFORMS_E2E_TARGET = node | cloudflare,
 * EMFORMS_E2E_BROWSERS = chromium,firefox,webkit (default chromium). Same timeouts; failures keep traces (prod) or screenshots (dev).
 */

/**
 * External Dependencies
 */
import { defineConfig, devices } from '@playwright/test';

/**
 * Internal Dependencies
 */
import base from './playwright.config';

/** Playwright device per browser name. */
const DEVICES = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' } as const;

type Browser = keyof typeof DEVICES;

const target = process.env.EMFORMS_E2E_TARGET === 'cloudflare' ? 'cloudflare' : 'node';
const browsers = (process.env.EMFORMS_E2E_BROWSERS ?? 'chromium')
  .split(',')
  .map((b) => b.trim())
  .filter((b): b is Browser => b in DEVICES);
const baseURL =
  target === 'node'
    ? (process.env.EMFORMS_NODE_URL ?? 'http://127.0.0.1:4500')
    : (process.env.EMFORMS_CF_URL ?? 'http://127.0.0.1:4510');

/**
 * Trace mode. Dev servers: off in every browser. A dev admin load pulls ~28 MB of unbundled JS, and with tracing on
 * the same page took ~15 s per test on a GitHub runner (3 s in the untraced warm-up; WebKit clicks ~2 s locally).
 * Failures still keep a screenshot and the error context. Production runs keep traces on failure.
 * EMFORMS_E2E_TRACE=off|retain-on-failure overrides it.
 */
function traceMode(): 'off' | 'retain-on-failure' {
  const forced = process.env.EMFORMS_E2E_TRACE;
  if (forced === 'off' || forced === 'retain-on-failure') return forced;
  return process.env.EMFORMS_E2E_PROD === '1' ? 'retain-on-failure' : 'off';
}

/**
 * Admin specs (dev servers only, through the dev sign-in) run in Chromium on CI. In Firefox and WebKit a dev admin
 * load took 12+ s on a GitHub runner, so they timed out on slowness alone; both browsers still run the public and
 * engine specs in dev and everything in production. EMFORMS_E2E_ADMIN_ALL=1 runs the admin specs in every browser
 * (locally they pass in all three).
 */
function adminIgnore(browser: Browser): string[] {
  if (browser === 'chromium' || process.env.EMFORMS_E2E_ADMIN_ALL === '1') return [];
  return ['admin/**'];
}

export default defineConfig({
  ...base,
  forbidOnly: true,
  // One retry for runner slowness; a retried pass is reported as flaky, a real bug still fails twice.
  retries: 1,
  // One playground serves every worker; more than 2 overloads a dev server (15 s timeouts).
  workers: Number(process.env.EMFORMS_E2E_WORKERS ?? 2),
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  projects: browsers.map((browser) => ({
    name: `${target}-${browser}`,
    use: { ...devices[DEVICES[browser]], baseURL, trace: traceMode() },
    testIgnore: adminIgnore(browser),
  })),
});
