/**
 * JavaScript Off (runs only in the *-nojs projects)
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

/** Picks a pill / star option by clicking its label, as a visitor does (the radio itself is visually hidden). */
async function pick(page: Page, field: string, value: string): Promise<void> {
  await page.locator(`label[for$="-${field}-${value}"]`).click();
}

test.beforeEach(async ({ page }) => {
  await page.request.get('/__reset');
});

test('@nojs classic: one long form, native validation, POST then the ending', async ({ page }) => {
  await page.goto('/classic');
  await expect(page.getByRole('heading', { name: 'Your feedback' })).toBeVisible();
  await expect(page.getByLabel('What should we fix?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeHidden();

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page).toHaveURL(/\/classic$/);

  await page.getByLabel('Your name').fill('Sam Rivera');
  await page.getByLabel('Work email').fill('sam@example.test');
  await page.getByRole('radio', { name: 'Developer' }).check();
  await pick(page, 'q_rec', 'yes');
  await pick(page, 'q_nps', '8');
  await page.getByRole('checkbox', { name: /I agree/ }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page).toHaveURL(/\/classic\?emf=ok/);
  await expect(page.getByRole('heading', { name: /Thanks/ })).toBeVisible();
  const log = await (await page.request.get('/__log')).json();
  expect(log.nojs[0]).toMatchObject({ hasToken: true, back: '/classic' });
  expect(log.submits).toHaveLength(0);
});

test('@nojs conversational falls back to the same long form', async ({ page }) => {
  await page.goto('/conversational');
  for (const label of ['First, your name?', 'What went wrong?', 'Anything else?']) {
    await expect(page.getByLabel(label)).toBeVisible();
  }
  await expect(page.locator('.emf-key').first()).toBeHidden();
});

test('@nojs reject page shows values, errors and kept files', async ({ page }) => {
  await page.goto('/draft');
  await expect(page.getByLabel('Your name')).toHaveValue('Sam Rivera');
  await expect(page.locator('[data-emf-summary]')).toBeVisible();
  await expect(page.locator('[data-field="q_email"] [data-emf-error]')).toContainText('email address');
  await expect(page.getByText('File kept: cv.pdf')).toBeVisible();
});
