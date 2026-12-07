/**
 * Smoke: the <Form> component renders and the client starts only on form pages.
 */

/**
 * External Dependencies
 */
import { expect, test } from '@playwright/test';

test('contact page renders the seeded form and starts the client', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('[data-emf]').first();
  await expect(form).toBeVisible();
  await expect(form).toHaveClass(/emf-ready/);
});

test('home page has no form and no emforms root', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('emforms playground');
  await expect(page.locator('[data-emf]')).toHaveCount(0);
});

test('public render route answers with form HTML', async ({ request }) => {
  const res = await request.get('/_emdash/api/plugins/emforms/render?form=contact');
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { data?: { html?: string } };
  expect(body.data?.html).toContain('data-emf');
});
