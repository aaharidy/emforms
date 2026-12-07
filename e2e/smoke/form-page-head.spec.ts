/**
 * Smoke: the `/f/[slug]` page names the form and uses its language (WCAG 2.4.2 Page Titled, 3.1.1 Language of Page),
 * and a returned no-JS page says it has errors.
 */

/**
 * External Dependencies
 */
import { expect, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { E2E_SLUG } from '../engine/seed';

test.use({ javaScriptEnabled: false });

test('the form page title is the form title, in the form language', async ({ page }) => {
  await page.goto(`/f/${E2E_SLUG}`);
  await expect(page).toHaveTitle(/^Contact \(e2e\)/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('a no-JS reject comes back titled as an error', async ({ page }) => {
  await page.goto(`/f/${E2E_SLUG}`);
  await page.getByLabel('Your name').fill('Ada Example');
  await page.getByLabel('Email').fill('ada@localhost');
  await page.getByRole('button', { name: /Submit|Send/ }).click();
  await expect(page).toHaveURL(/emf_d=/);
  await expect(page).toHaveTitle(/^Error: Contact \(e2e\)/);
});
