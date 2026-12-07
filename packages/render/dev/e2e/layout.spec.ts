/**
 * Layout Checks in a Real Browser (measured with getBoundingClientRect)
 *
 * Cards, the error marker, recall weight, the full file field and the closed states, in every free theme.
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

/** Free themes × schemes the checks run in. */
const LOOKS = ['core/base', 'core/paper', 'core/contrast'].flatMap((t) => [`${t}&scheme=light`, `${t}&scheme=dark`]);

/** Box of the first element matching a selector. */
async function box(page: Page, selector: string): Promise<{ x: number; y: number; w: number; h: number }> {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
}

for (const look of LOOKS) {
  for (const mode of ['classic', 'conversational']) {
    test(`cards: key badge and label share one row (${look}, ${mode})`, async ({ page }) => {
      await page.goto(`/matrix?form=cards&page=1&mode=${mode}&theme=${look}`);
      await expect(page.locator('form.emf-ready')).toBeVisible();
      const option = '[data-field="q_parts"] .emf-option';
      const input = await box(page, `${option} .emf-option__input`);
      const label = await box(page, `${option} .emf-option__text > span`);
      // one row: input and label centred on the same line, label after the input
      expect(Math.abs(input.y + input.h / 2 - (label.y + label.h / 2))).toBeLessThan(3);
      expect(label.x).toBeGreaterThan(input.x + input.w);
      if (mode === 'conversational') {
        const key = await box(page, `${option} .emf-key`);
        // the badge is a small chip, never a bar across the card
        expect(key.w).toBeLessThan(40);
        expect(Math.abs(key.y + key.h / 2 - (label.y + label.h / 2))).toBeLessThan(3);
      }
    });
  }
}

test('picture cards: the image on top, then input and label on one row under it', async ({ page }) => {
  await page.goto('/matrix?form=cards&page=1');
  const card = '[data-field="q_pic"] .emf-option';
  const img = await box(page, `${card} .emf-option__img`);
  const input = await box(page, `${card} .emf-option__input`);
  const label = await box(page, `${card} .emf-option__text > span`);
  expect(input.y).toBeGreaterThan(img.y + img.h);
  expect(Math.abs(input.y + input.h / 2 - (label.y + label.h / 2))).toBeLessThan(3);
});

test('dark schemes draw native checkboxes dark (color-scheme), light ones light', async ({ page }) => {
  await page.goto('/matrix?form=cards&scheme=dark');
  await expect(page.locator('.emf')).toHaveCSS('color-scheme', 'dark');
  await page.goto('/matrix?form=cards&scheme=light');
  await expect(page.locator('.emf')).toHaveCSS('color-scheme', 'light');
});

for (const path of ['/page-classic', '/matrix?form=survey&page=1&mode=conversational']) {
  test(`an error does not move the question sideways (${path})`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('form.emf-ready')).toBeVisible();
    const label = '[data-emf-step]:not([hidden]) .emf-label';
    const before = await box(page, label);
    await page.locator('[data-emf-next]:visible, [data-emf-submit]:visible').first().click();
    await expect(page.locator('.emf-field--error').first()).toBeVisible();
    const after = await box(page, label);
    expect(after.x).toBe(before.x);
    // the bar sits in the gutter, start of the question minus 13 px
    const bar = await box(page, '.emf-field--error');
    expect(Math.round(before.x - bar.x)).toBe(13);
  });
}

test('the recalled name on the ending has the title weight', async ({ page }) => {
  await page.goto('/page-classic');
  const weights = await page.evaluate(() => {
    const tpl = document.querySelector<HTMLTemplateElement>('template[data-emf-ending]');
    const view = tpl?.content.cloneNode(true) as DocumentFragment;
    for (const el of view.querySelectorAll('[data-emf-recall]')) el.textContent = 'Sam Rivera';
    document.querySelector('form.emf')?.replaceChildren(view);
    const title = document.querySelector('.emf-ending__title') as HTMLElement;
    const recall = title.querySelector('.emf-recall') as HTMLElement;
    return [getComputedStyle(title).fontWeight, getComputedStyle(recall).fontWeight];
  });
  expect(weights[1]).toBe(weights[0]);
});

test('a file field with all its files hides the empty drop zone', async ({ page }) => {
  await page.goto('/classic');
  await expect(page.locator('form.emf-ready')).toBeVisible();
  const drop = page.locator('[data-field="q_cv"] .emf-drop');
  const input = page.locator('[data-field="q_cv"] input[type=file]');
  const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  // answer page 1, then the file question is on page 2
  await page.locator('[name="q_name"]').fill('Sam Rivera');
  await page.locator('[name="q_email"]').fill('sam@example.test');
  await page.locator('label[for$="-q_role-dev"]').click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(drop).toBeVisible();
  await input.setInputFiles([pdf('a.pdf')]);
  await expect(page.locator('[data-field="q_cv"] .emf-file__item')).toHaveCount(1);
  await expect(drop).toBeVisible();
  await input.setInputFiles([pdf('b.pdf')]);
  await expect(drop).toBeHidden();
  await expect(page.getByRole('button', { name: 'Remove b.pdf' })).toBeFocused();
  await page.getByRole('button', { name: 'Remove a.pdf' }).click();
  await expect(drop).toBeVisible();
  // under 1 KB says bytes, like the entry drawer
  await expect(page.locator('[data-field="q_cv"] .emf-file__size')).toHaveText('8 B');
});

for (const [reason, icon] of [
  ['not_open', 'clock'],
  ['full', 'lock'],
  ['closed', 'lock'],
] as const) {
  test(`a form that is ${reason} shows a ${icon}, not the success check`, async ({ page }) => {
    for (const done of ['0', '1']) {
      await page.goto(`/matrix?page=1&reason=${reason}&done=${done}`);
      const el = page.locator('[data-reason]');
      const mask = await el.evaluate((e) => getComputedStyle(e, '::before').maskImage);
      expect(mask).toContain(icon === 'clock' ? 'circle' : 'rect');
      await expect(page.locator('.emf-ending__icon')).toHaveCount(done === '1' ? 1 : 0);
      if (done === '1') await expect(page.locator('.emf-ending__icon')).toBeHidden();
    }
  });
}
