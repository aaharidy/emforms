/**
 * Analytics Chart Size (node playground, dev server)
 *
 * The daily chart is drawn at real pixel size: axis text, line width and dots are the same at 1440 and 390 px, the
 * SVG is never scaled (screen CTM 1), and its height is fixed per width instead of growing with it.
 */

/**
 * External Dependencies
 */
import { expect, type Page, test } from '@playwright/test';

/**
 * Internal Dependencies
 */
import { E2E_FORM_ID } from '../engine/seed';

test.skip(process.env.EMFORMS_E2E_PROD === '1', 'dev-bypass answers 403 on production builds');

/** Public and admin API base. */
const API = '/_emdash/api/plugins/emforms';

/** What the chart measures at one width. */
interface ChartSize {
  /** Computed font size of the first axis label. */
  tick: string;
  /** Stroke width of the first line. */
  stroke: string | null;
  /** Rendered diameter of the first dot. */
  dot: number;
  /** SVG scale on screen (1 = drawn 1:1). */
  scale: number;
  /** Rendered SVG height. */
  height: number;
  /** SVG width minus its box width (0 = fills the box, never wider). */
  overflow: number;
}

/** Sets one width and measures the chart (the page stays open: a dev admin load costs seconds on CI). */
async function measure(page: Page, width: number): Promise<ChartSize> {
  await page.setViewportSize({ width, height: 900 });
  const svg = page.locator('.emf-admin-chart__svg');
  await svg.waitFor({ timeout: 12_000 });
  // the chart re-measures its box on resize; wait until the drawing fits the new width
  await expect
    .poll(() =>
      svg.evaluate((el) =>
        Math.round(el.getBoundingClientRect().width - (el.parentElement?.getBoundingClientRect().width ?? 0)),
      ),
    )
    .toBeLessThanOrEqual(0);
  return svg.evaluate((el) => {
    const s = el as SVGSVGElement;
    const tick = s.querySelector('.emf-admin-chart__tick');
    const line = s.querySelector('path[stroke-width]');
    const dot = s.querySelector('.emf-admin-chart__dot');
    const box = s.parentElement?.getBoundingClientRect().width ?? 0;
    return {
      tick: tick ? getComputedStyle(tick).fontSize : '',
      stroke: line?.getAttribute('stroke-width') ?? null,
      dot: Math.round(dot?.getBoundingClientRect().width ?? 0),
      scale: Number((s.getScreenCTM()?.a ?? 0).toFixed(3)),
      height: Math.round(s.getBoundingClientRect().height),
      overflow: Math.round(s.getBoundingClientRect().width - box),
    };
  });
}

test('axis text, line width and dots stay the same size at 1440 and 390 px', async ({ page, request }) => {
  // one counted view today, so the chart (not the empty state) shows
  const token = ((await (await request.get(`${API}/render?form=contact`)).json()) as { data: { token: string } }).data
    .token;
  await request.post(`${API}/events`, {
    headers: { 'content-type': 'text/plain' },
    data: JSON.stringify({ token, events: [{ name: 'view', formId: E2E_FORM_ID }] }),
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(
    `/_emdash/api/setup/dev-bypass?redirect=${encodeURIComponent(`/_emdash/admin/plugins/emforms/analytics?form=${E2E_FORM_ID}`)}`,
  );
  const wide = await measure(page, 1440);
  const phone = await measure(page, 390);
  for (const size of [wide, phone]) {
    expect(size.scale).toBe(1);
    expect(size.overflow).toBeLessThanOrEqual(0);
    expect(['12px', '13px']).toContain(size.tick);
    expect(size.stroke).toBe('2');
    expect(size.dot).toBeGreaterThanOrEqual(4);
    expect(size.dot).toBeLessThanOrEqual(8);
  }
  expect(phone.tick).toBe(wide.tick);
  expect(phone.dot).toBe(wide.dot);
  expect(wide.height).toBeGreaterThanOrEqual(240);
  expect(wide.height).toBeLessThanOrEqual(280);
  expect(phone.height).toBeLessThan(wide.height);
});
