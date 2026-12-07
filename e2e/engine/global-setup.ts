/**
 * Playwright Global Setup
 *
 * Warms both playgrounds (EmDash migrates on the first request), then seeds the e2e form into whichever playground
 * database exists. Missing playgrounds are skipped. Dev servers also get one browser visit of the form page and the
 * admin, because Vite's first visit finds new dependencies and reloads the page (that made cold admin specs time out),
 * and the dev user dismisses EmDash's first-login welcome dialog.
 */

/**
 * External Dependencies
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { localD1Files, seedDatabase } from './seed';

/** Playground folders. */
const NODE_DB = fileURLToPath(new URL('../../playgrounds/node/data.db', import.meta.url));
const CF_ROOT = fileURLToPath(new URL('../../playgrounds/cloudflare', import.meta.url));

/** GETs a URL, ignoring failures (the server may not run). */
async function warm(url: string | undefined): Promise<void> {
  if (!url) return;
  try {
    await fetch(url, { signal: AbortSignal.timeout(60_000) });
  } catch {
    // Not running: its specs fail with a clear connection error.
  }
}

/** Admin page the admin specs open (through the dev sign-in). */
const ADMIN_PATH = '/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin/plugins/emforms';

/** Opens the form page and the admin once in a browser, so Vite's dependency reloads happen before the specs. */
async function warmBrowser(bases: string[]): Promise<void> {
  if (process.env.EMFORMS_E2E_PROD === '1') return;
  const browser = await chromium.launch();
  try {
    for (const base of bases) {
      const page = await browser.newPage({ baseURL: base });
      try {
        await page.goto('/contact', { waitUntil: 'networkidle', timeout: 60_000 });
        await page.goto(ADMIN_PATH, { waitUntil: 'networkidle', timeout: 60_000 });
        await page.getByTestId('emforms-forms-page').waitFor({ timeout: 60_000 });
        // EmDash shows its welcome dialog until the dev user dismisses it once; a spec without a handler is blocked.
        await page.request.post('/_emdash/api/auth/me', {
          headers: { 'content-type': 'application/json', 'X-EmDash-Request': '1' },
          data: { action: 'dismissWelcome' },
        });
      } catch {
        // Not running or still failing: the specs report it.
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

/** Seeds every database that has the EmDash tables. */
export default async function globalSetup(): Promise<void> {
  const node = process.env.EMFORMS_NODE_URL ?? 'http://127.0.0.1:4500';
  const cf = process.env.EMFORMS_CF_URL ?? 'http://127.0.0.1:4510';
  // The CI config serves one playground; never touch the other one's port.
  const only = process.env.EMFORMS_E2E_TARGET;
  const bases = only === 'node' ? [node] : only === 'cloudflare' ? [cf] : [node, cf];
  for (const base of bases) await warm(base);
  const files = [process.env.EMFORMS_NODE_DB ?? NODE_DB, ...localD1Files(CF_ROOT)].filter((f) => existsSync(f));
  for (const file of files) {
    try {
      seedDatabase(file);
    } catch {
      // Not an EmDash database (or not migrated yet).
    }
  }
  await warmBrowser(bases);
}
