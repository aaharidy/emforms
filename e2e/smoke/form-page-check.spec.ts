/**
 * Smoke: `/f/__emforms_check` answers the "page installed" marker the admin Share tab and Settings look for.
 */

/**
 * External Dependencies
 */
import { expect, test } from '@playwright/test';

test('the form page answers the install check with a marker and no caching', async ({ request }) => {
  const res = await request.get('/f/__emforms_check');
  expect(res.status()).toBe(200);
  expect(res.headers()['cache-control']).toContain('no-store');
  const html = await res.text();
  expect(html).toContain('data-emforms-check');
  expect(html).not.toContain('data-emf=');
});
