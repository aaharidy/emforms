/**
 * Classic Mode in a Real Browser (JS on)
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

/** Server-side request log of the demo server. */
async function serverLog(page: Page): Promise<{
  token: number;
  submits: Array<{ headers: Record<string, string>; body: Record<string, unknown> }>;
  uploads: Array<{ bytes: number; query: string; name: string; token: string }>;
}> {
  return (await page.request.get('/__log')).json();
}

/** Picks a pill / star option by clicking its label, as a visitor does (the radio itself is visually hidden). */
async function pick(page: Page, field: string, value: string): Promise<void> {
  await page.locator(`label[for$="-${field}-${value}"]`).click();
}

test.beforeEach(async ({ page }) => {
  await page.request.get('/__reset');
});

test('two pages: validate, move on, upload, send JSON, show the ending', async ({ page }) => {
  await page.goto('/classic');
  const form = page.locator('form[data-emf]');
  await expect(form).toHaveClass(/emf-ready/);
  await expect(page.getByRole('group', { name: 'Your feedback' })).toBeHidden();

  await page.getByRole('button', { name: 'Next' }).click();
  // several errors on the page: the summary lists them and takes focus; each says what to do
  const summary = form.locator('[data-emf-summary]');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText([
    'Your name: Enter your answer.',
    'Work email: Enter your email address.',
    'Your role: Choose an answer.',
  ]);
  await expect(form.locator('[data-field="q_name"] [data-emf-error]')).toHaveText('Enter your answer.');
  await summary.getByRole('link', { name: /Work email/ }).click();
  await expect(page.getByLabel('Work email')).toBeFocused();

  await page.getByLabel('Your name').fill('Sam Rivera');
  await page.getByLabel('Work email').fill('sam@example.test');
  await page.getByRole('radio', { name: 'Developer' }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { name: 'Your feedback' })).toBeFocused();
  await expect(form.locator('[data-field="q_intro"] [data-emf-recall]')).toHaveText('Sam Rivera');

  await pick(page, 'q_rec', 'no');
  await expect(page.getByRole('radio', { name: 'No' })).toBeChecked();
  await expect(page.getByLabel('What should we fix?')).toBeVisible();
  await page.getByLabel('What should we fix?').fill('More examples');
  await pick(page, 'q_nps', '9');
  await page
    .getByLabel('Attach a file')
    .setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 demo') });
  await expect(form.locator('.emf-file__item')).toContainText('uploaded');
  await page.getByRole('checkbox', { name: /I agree/ }).check();
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByRole('heading', { name: 'Thanks, Sam Rivera!' })).toBeVisible();
  await expect(page.locator('[data-emf-ending-view]')).toBeFocused();
  const log = await serverLog(page);
  expect(log.token).toBe(1);
  expect(log.uploads[0]?.query).toBe('?form=frm_01kitchen&field=q_cv');
  expect(log.uploads[0]?.name).toBe('cv.pdf');
  const sent = log.submits[0];
  expect(sent?.headers['x-emdash-request']).toBe('1');
  expect(sent?.body).toMatchObject({
    token: 'tok_fresh',
    back: '/classic',
    answers: { q_name: 'Sam Rivera', q_rec: false, q_why: 'More examples', q_nps: 9, q_ok: true, q_cv: ['upl_1'] },
  });
  expect(String(sent?.body.idemKey)).toMatch(/^[0-9a-f-]{36}$/);
});

test('server errors show in place and the retry keeps the same key', async ({ page }) => {
  await page.goto('/classic');
  await page.getByLabel('Your name').fill('Sam');
  await page.getByLabel('Work email').fill('sam@reject.example.test');
  await page.getByRole('radio', { name: 'Designer' }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await pick(page, 'q_rec', 'yes');
  await pick(page, 'q_nps', '10');
  await page.getByRole('checkbox', { name: /I agree/ }).check();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByLabel('Work email')).toBeFocused();
  await expect(page.locator('[data-emf-summary]')).toContainText('Work email: Enter an email address');
  await page.getByLabel('Work email').fill('sam@example.test');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thanks, Sam!' })).toBeVisible();
  const keys = (await serverLog(page)).submits.map((s) => s.body.idemKey);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});

test('a no-JS reject page opens on the error with a focused summary', async ({ page }) => {
  await page.goto('/draft');
  await expect(page.locator('[data-emf-summary]')).toBeFocused();
  await page.getByRole('link', { name: /Work email:/ }).click();
  await expect(page.getByLabel('Work email')).toBeFocused();
  expect(new URL(page.url()).hash).toBe('');
});

test('one click on Next right after typing moves on (Safari dropped it)', async ({ page }) => {
  await page.goto('/classic');
  await page.getByRole('radio', { name: 'Developer' }).check();
  await page.getByLabel('Your name').fill('Sam Rivera');
  await page.getByLabel('Work email').fill('sam@example.test');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { name: 'Your feedback' })).toBeFocused();
});

test('keyboard only: Tab reaches every control in order', async ({ page }) => {
  await page.goto('/classic');
  await page.getByLabel('Your name').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Work email')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Phone')).toBeFocused();
});
