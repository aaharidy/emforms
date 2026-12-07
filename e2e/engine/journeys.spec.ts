/**
 * Visitor Journeys E2E (both playgrounds, dev and production builds)
 *
 * The seeded conversational NPS survey on its own `/f/` page: no-JS keeps the logic-picked ending and the query
 * hidden field; with JS the full-page layout keeps its width and the survey can be answered from the keyboard.
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { entriesNamed } from './db';
import {
  E2E_FAST_ID,
  E2E_FAST_SLUG,
  E2E_LONG_COUNT,
  E2E_LONG_ID,
  E2E_LONG_SLUG,
  E2E_SURVEY_ID,
  E2E_SURVEY_SLUG,
} from './seed';

/** Unique visitor name per test run. */
const uniq = (label: string) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Ticks one NPS score (the radio inputs are visually hidden, the labels take the click). */
async function pickScore(page: Page, score: number): Promise<void> {
  await page.locator(`[data-field="q_nps"] input[value="${score}"]`).check({ force: true });
}

test.describe('no JS', () => {
  test.use({ javaScriptEnabled: false });

  test('a detractor sees the ending logic picked, and the ?src= hidden field is stored', async ({ page, baseURL }) => {
    const name = uniq('Low NoJs');
    await page.goto(`/f/${E2E_SURVEY_SLUG}?src=newsletter`);
    await page.fill('input[name="q_name"]', name);
    await pickScore(page, 3);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/emf=ok&emf_e=e_low&emf_r=ent_/);
    // The signed emf_r ref lets the done page recall the name (B5).
    await expect(page.locator('.emf-ending__title')).toHaveText(`Sorry to hear that, ${name}`);
    const stored = entriesNamed(baseURL ?? '', name, E2E_SURVEY_ID);
    expect(stored.map((e) => [e.answers.q_nps, e.answers.q_src])).toEqual([[3, 'newsletter']]);
  });

  test('a promoter sees the first ending with the name recalled, and the fallback without the ref', async ({
    page,
    baseURL,
  }) => {
    const name = uniq('High NoJs');
    await page.goto(`/f/${E2E_SURVEY_SLUG}`);
    await page.fill('input[name="q_name"]', name);
    await pickScore(page, 10);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/emf=ok&emf_r=ent_[^&#]+(#|$)/);
    await expect(page.locator('.emf-ending__title')).toHaveText(`Thanks a lot, ${name}!`);
    expect(entriesNamed(baseURL ?? '', name, E2E_SURVEY_ID)).toHaveLength(1);
    // A copied link without the ref shows the fallback, not someone's name.
    await page.goto(`/f/${E2E_SURVEY_SLUG}?emf=ok`);
    await expect(page.locator('.emf-ending__title')).toHaveText('Thanks a lot, friend!');
  });
});

test.describe('no JS, filled faster than the fill-time check', () => {
  test.use({ javaScriptEnabled: false });

  // I3-11: a fast fill is kept as spam, silently; its ending must still recall the name, like a clean send.
  test('the ending recalls the name and the entry is kept as spam under the signed id', async ({ page, baseURL }) => {
    const name = uniq('Fast NoJs');
    await page.goto(`/f/${E2E_FAST_SLUG}`);
    await page.fill('input[name="q_name"]', name);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/emf=ok&emf_r=ent_/);
    await expect(page.locator('.emf-ending__title')).toHaveText(`Thanks, ${name}!`);
    const ref = decodeURIComponent(new URL(page.url()).searchParams.get('emf_r') ?? '');
    const stored = entriesNamed(baseURL ?? '', name, E2E_FAST_ID);
    expect(stored.map((e) => [e.id, e.status, e.spamReason])).toEqual([[ref.split('.')[0], 'spam', 'too_fast']]);
  });
});

test.describe('no JS, 120 questions (more than 100 multipart parts)', () => {
  test.use({ javaScriptEnabled: false });

  test('every answer is stored, none is lost', async ({ page, baseURL }) => {
    test.setTimeout(30_000);
    const name = uniq('Long NoJs');
    await page.goto(`/f/${E2E_LONG_SLUG}`);
    await page.fill('input[name="q_name"]', name);
    for (let i = 1; i < E2E_LONG_COUNT; i++) await page.fill(`input[name="q_${i}"]`, `answer ${i}`);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/emf=ok/);
    const stored = entriesNamed(baseURL ?? '', name, E2E_LONG_ID);
    expect(stored).toHaveLength(1);
    expect(Object.keys(stored[0]?.answers ?? {})).toHaveLength(E2E_LONG_COUNT);
    expect(stored[0]?.answers.q_119).toBe('answer 119');
  });
});

test.describe('JS, conversational on /f/', () => {
  test('keeps the full-page width and is answered screen by screen', async ({ page, baseURL }) => {
    const name = uniq('Conv');
    await page.goto(`/f/${E2E_SURVEY_SLUG}?src=ads`);
    await expect(page.locator('form.emf.emf-conv-ready')).toBeVisible();
    // A styled page wrapper once squeezed this form into a ~100px column.
    expect((await page.locator('form.emf').boundingBox())?.width ?? 0).toBeGreaterThan(400);
    await page.fill('input[name="q_name"]', name);
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-field="q_nps"]')).toBeVisible();
    await pickScore(page, 2);
    await page.locator('[data-emf-submit]:visible, [data-emf-next]:visible').first().click();
    await expect(page.locator('[data-emf-ending-view]:visible')).toContainText('Sorry to hear that');
    await expect
      .poll(() => entriesNamed(baseURL ?? '', name, E2E_SURVEY_ID).map((e) => [e.answers.q_nps, e.answers.q_src]))
      .toEqual([[2, 'ads']]);
  });
});
