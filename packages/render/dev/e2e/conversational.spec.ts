/**
 * Conversational Mode in a Real Browser (JS on)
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

test('one question per screen, keys pick and move on by themselves, Back walks the path', async ({ page }) => {
  await page.goto('/conversational');
  const form = page.locator('form.emf-conv-ready');
  await expect(form).toBeVisible();
  await expect(page.locator('[data-emf-step]:visible')).toHaveCount(1);
  await expect(page.locator('[data-emf-progress]')).toBeVisible();

  await page.getByLabel('First, your name?').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-field="q_name"] [data-emf-error]')).toHaveText('Enter your answer.');
  await page.keyboard.type('Sam');
  await page.keyboard.press('Enter');

  const legend = page.locator('[data-field="q_rec"] legend');
  await expect(legend).toBeFocused();
  await expect(legend).toContainText('Hi Sam, did setup work?');
  await expect(page.locator('[data-emf-live]')).toHaveText('Question 2 of 6');
  await page.keyboard.press('y');
  await expect(page.getByRole('radio', { name: 'Yes' })).toBeChecked();

  // a single pick moves on after a short pause
  await expect(page.locator('[data-field="q_color"] legend')).toBeFocused();
  await page.keyboard.press('c');
  await expect(page.getByRole('radio', { name: 'Blue' })).toBeChecked();

  await expect(page.locator('[data-field="q_nps"] legend')).toBeFocused();
  await page.keyboard.press('9');
  await expect(page.locator('[data-field="q_bye"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('[data-field="q_nps"]')).toBeVisible();
  await pick(page, 'q_nps', '3');
  await expect(page.getByLabel('Anything else?')).toBeVisible();
});

test('a text question takes the typing at once; Shift+Enter keeps typing', async ({ page }) => {
  await page.goto('/conversational');
  await page.getByLabel('First, your name?').fill('Sam');
  await page.keyboard.press('Enter');
  await page.keyboard.press('n');
  const why = page.getByLabel('What went wrong?');
  await expect(why).toBeFocused();
  await page.keyboard.type('Docs were thin');
  await expect(why).toHaveValue('Docs were thin');
  await page.keyboard.press('Shift+Enter');
  await expect(page.locator('[data-field="q_why"]')).toBeVisible();
});

test('letter keys never fire while typing in a text field', async ({ page }) => {
  await page.goto('/conversational');
  await page.getByLabel('First, your name?').click();
  await page.keyboard.type('yna');
  await expect(page.getByLabel('First, your name?')).toHaveValue('yna');
});

test('the whole survey sends and ends with recall', async ({ page }) => {
  await page.goto('/conversational');
  await page.getByLabel('First, your name?').fill('Sam');
  await page.keyboard.press('Enter');
  await page.keyboard.press('y');
  await page.keyboard.press('Enter');
  await page.keyboard.press('a');
  await page.keyboard.press('Enter');
  await page.keyboard.press('9');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Thank you, Sam' })).toBeVisible();
  await expect(page.locator('[data-emf-ending-view]')).toBeFocused();
  const log = await (await page.request.get('/__log')).json();
  expect(log.submits[0].body.answers).toEqual({ q_name: 'Sam', q_rec: true, q_color: 'red', q_nps: 9 });
  expect(log.events.flatMap((b: { events: Array<{ name: string }> }) => b.events.map((e) => e.name))).toEqual(
    expect.arrayContaining(['view', 'start']),
  );
});

test('reduced motion turns the step animation off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.goto('/conversational');
  await page.getByLabel('First, your name?').fill('Sam');
  await page.keyboard.press('Enter');
  const name = await page.locator('[data-field="q_rec"]').evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe('none');
  // no auto-advance either: the pick stays until Enter
  await page.keyboard.press('y');
  await page.clock.runFor(2000);
  await expect(page.locator('[data-field="q_rec"]')).toBeVisible();
});

test.describe('on its own page (/f/)', () => {
  test('starts in the first answer box: typing and Enter work at once', async ({ page }) => {
    await page.goto('/page-conv');
    const name = page.getByLabel('First, your name?');
    await expect(name).toBeFocused();
    await page.keyboard.type('Sam');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-field="q_rec"] legend')).toBeFocused();
    await expect(page.getByRole('heading', { level: 1, name: 'Product feedback' })).toBeVisible();
  });

  test('keys pressed with nothing focused go to the current question', async ({ page }) => {
    await page.goto('/page-conv');
    await page.getByLabel('First, your name?').fill('Sam');
    await page.keyboard.press('Enter');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('n');
    await expect(page.getByRole('radio', { name: 'No' })).toBeChecked();
  });

  test('NPS shows each number once; "1" then "0" picks 10', async ({ page }) => {
    await page.goto('/page-conv');
    await page.getByLabel('First, your name?').fill('Sam');
    await page.keyboard.press('Enter');
    await page.keyboard.press('y');
    await page.keyboard.press('Enter');
    await page.keyboard.press('a');
    await page.keyboard.press('Enter');
    const nps = page.locator('[data-field="q_nps"]');
    await expect(nps.locator('.emf-key')).toHaveCount(0);
    await expect(nps.locator('.emf-option')).toHaveText(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    await page.keyboard.press('1');
    await page.keyboard.press('0');
    await expect(nps.getByRole('radio', { name: '10' })).toBeChecked();
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('no key badges, no Enter hint, no focus on load', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox', 'Firefox reports pointer: fine for emulated touch');
    await page.goto('/page-conv');
    await expect(page.locator('form.emf-conv-ready')).toBeVisible();
    await expect(page.locator('[data-emf-hint]')).toBeHidden();
    await expect(page.getByLabel('First, your name?')).not.toBeFocused();
    await page.getByLabel('First, your name?').fill('Sam');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-field="q_rec"] .emf-key').first()).toBeHidden();
  });
});
