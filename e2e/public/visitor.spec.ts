/**
 * Visitor Side on the Node Playground: the `/f/` page as a visitor sees it
 *
 * Card layout and system font (classic), the full-screen stage with keys and auto-advance (conversational), phone
 * keyboards and widths, validation texts, the ending, JS off, dark and themes, and axe on each. Node only: the specs
 * seed the playground SQLite file (`EMFORMS_NODE_DB`, default `playgrounds/node/data.db`).
 */

/**
 * External Dependencies
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { seedPublicForms } from './fixtures';

/** Playground database the forms go into. */
const DB = process.env.EMFORMS_NODE_DB ?? fileURLToPath(new URL('../../playgrounds/node/data.db', import.meta.url));

// one seed, one worker: the dev server and the seed share one SQLite file
test.describe.configure({ mode: 'serial' });

// biome-ignore lint/correctness/noEmptyPattern: Playwright needs a destructured fixtures argument
test.beforeAll(({}, info) => {
  test.skip(info.project.name !== 'node' || !existsSync(DB), 'Node playground database only');
  seedPublicForms(DB);
});

/** Fails on any WCAG A/AA axe violation. */
async function axe(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

test.describe('classic', () => {
  test('a titled card in the middle of the page, in a sans-serif font', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/f/pub-all');
    await expect(page.getByRole('heading', { level: 1, name: 'Join the beta' })).toBeVisible();
    await expect(page.getByRole('form', { name: 'Join the beta' })).toBeVisible();
    const box = await page.locator('form.emf').boundingBox();
    expect(Math.abs((box?.x ?? 0) * 2 + (box?.width ?? 0) - 1440)).toBeLessThan(4);
    const font = await page.getByLabel('What is your name?').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(font).not.toMatch(/^"?Times/);
    await axe(page);
  });

  test('phone: no sideways scroll, 44 px targets and the right keyboards', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/f/pub-all');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.getByLabel('What is your email?')).toHaveAttribute('type', 'email');
    await expect(page.getByLabel('What is your phone number?')).toHaveAttribute('inputmode', 'tel');
    await expect(page.getByLabel('How many people are on your team?')).toHaveAttribute('inputmode', 'numeric');
    await expect(page.getByLabel('What is your website?')).toHaveAttribute('inputmode', 'url');
    await expect(page.getByLabel('What is your name?')).toHaveAttribute('autocomplete', 'name');
    const small = await page
      .locator('.emf-input:visible, .emf-option:visible, .emf-btn:visible')
      .evaluateAll((els) =>
        els.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.outerHTML.slice(0, 60)),
      );
    expect(small).toEqual([]);
  });

  test('Next lists what to fix, each text says what to do, one marker per question', async ({ page }) => {
    await page.goto('/f/pub-all');
    await page.getByRole('button', { name: 'Next' }).click();
    const summary = page.locator('[data-emf-summary]');
    await expect(summary).toBeFocused();
    await expect(summary.getByRole('link')).toHaveText([
      'What is your name? Enter your answer.',
      'What is your email? Enter your email address.',
      'What is your role? Choose an answer.',
    ]);
    const role = page.locator('[data-field="q_role"]');
    const optionBorder = await role
      .locator('.emf-option')
      .first()
      .evaluate((el) => getComputedStyle(el).borderColor);
    const bar = await role.evaluate((el) => getComputedStyle(el).borderInlineStartWidth);
    expect(bar).toBe('3px');
    expect(optionBorder).not.toBe(await role.evaluate((el) => getComputedStyle(el).borderInlineStartColor));
  });

  test('page 2: a drop zone with plain limits, and the counter waits for the limit', async ({ page }) => {
    await page.goto('/f/pub-all');
    await page.getByLabel('What is your name?').fill('Sam Rivera');
    await page.getByLabel('What is your email?').fill('sam@example.test');
    await page.getByRole('radio', { name: 'Developer' }).check();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.locator('.emf-drop__hint')).toHaveText('PDF, PNG, or JPG · up to 8 MB');
    const counter = page.locator('[data-field="q_more"] .emf-count');
    await expect(counter).toBeHidden();
    await page.getByLabel('Tell us more').fill('x'.repeat(170));
    await expect(counter).toHaveText('170 / 200');
    await page.locator('[data-field="q_cv"] input[type=file]').setInputFiles({
      name: 'cv.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%made-up\n'),
    });
    await expect(page.locator('.emf-file__item')).toContainText('cv.pdf');
    await expect(page.locator('.emf-file__size')).toHaveText('1 KB');
  });
});

test.describe('conversational', () => {
  test('starts on the first question; keys pick and move on; the ending is centred', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/f/pub-conv');
    await expect(page.locator('form.emf-conv-ready')).toBeVisible();
    await expect(page.locator('[data-field="q_rate"] legend')).toBeFocused();
    await axe(page);
    await page.keyboard.press('4');
    const nps = page.locator('[data-field="q_nps"]');
    await expect(nps.locator('legend')).toBeFocused();
    await expect(nps.locator('.emf-option')).toHaveText(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    await page.keyboard.press('1');
    await page.keyboard.press('0');
    await expect(page.locator('[data-field="q_back"] legend')).toBeFocused();
    await page.keyboard.press('y');
    await expect(page.locator('[data-field="q_best"] legend')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Where can we reach you?')).toBeFocused();
    await page.keyboard.type('sam@example.test');
    await page.keyboard.press('Enter');
    const ending = page.locator('[data-emf-ending-view]');
    await expect(ending.getByRole('heading', { name: 'Thanks for the feedback!' })).toBeVisible();
    await expect(ending.locator('.emf-ending__icon')).toBeVisible();
    await expect(ending).toHaveCSS('text-align', 'center');
  });

  test('a stage, not a card: the question sits mid-screen and the bar runs along the top', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/f/pub-conv');
    await expect(page.locator('form.emf-conv-ready')).toBeVisible();
    const q = await page.locator('[data-field="q_rate"]').boundingBox();
    const middle = (q?.y ?? 0) + (q?.height ?? 0) / 2;
    expect(Math.abs(middle - 450)).toBeLessThan(120);
    const bar = await page.locator('[data-emf-progress]').boundingBox();
    expect(bar?.y).toBe(0);
    expect(bar?.width).toBe(1440);
  });

  test('JS off: the same questions as a classic card, and a no-JS reject says what to do', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/f/pub-conv');
    await expect(page.locator('[data-emf-step]')).toHaveCount(5);
    await expect(page.getByRole('heading', { level: 1, name: 'Product feedback' })).toBeVisible();
    // the radios are drawn as stars and pills: a visitor clicks the label
    await page.locator('label[for$="-q_rate-4"]').click();
    await page.locator('label[for$="-q_nps-9"]').click();
    await page.getByRole('button', { name: 'Submit' }).click();
    // the browser's own check stops the empty required yes/no first
    await expect(page).not.toHaveURL(/emf_d=/);
    await expect(page.locator('input[name="q_back"]:invalid').first()).toBeAttached();
    // a post that skips it comes back from the server as a draft page with the per-type message
    const hidden = async (name: string) => page.locator(`input[name="${name}"]`).first().inputValue();
    const res = await page.request.post('/_emdash/api/plugins/emforms/submit', {
      form: {
        _token: await hidden('_token'),
        _back: await hidden('_back'),
        _lang: 'en',
        _hp: '',
        q_rate: '4',
        q_nps: '9',
      },
      headers: { origin: new URL(page.url()).origin },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(303);
    await page.goto(res.headers().location ?? '');
    await expect(page).toHaveURL(/emf_d=/);
    await expect(page.locator('[data-emf-summary]')).toContainText('Would you come back? Choose an answer.');
    await context.close();
  });
});

test.describe('schemes and themes', () => {
  for (const slug of ['pub-all-dark', 'pub-paper', 'pub-contrast-dark', 'pub-conv-dark']) {
    test(`${slug} passes axe and paints the page to match`, async ({ page }) => {
      await page.goto(`/f/${slug}`);
      await expect(page.locator('form.emf-ready')).toBeVisible();
      const bg = await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(bg).not.toBe('rgba(0, 0, 0, 0)');
      if (slug.endsWith('dark')) expect(bg).toMatch(/^rgb\((\d|1\d|2\d), /);
      await axe(page);
    });
  }
});
