/**
 * Chart Scale and First-Visit Tests (jsdom)
 *
 * The y-axis covers every series (B3) with whole-number ticks, no end labels, today dashed, and the page states missing
 * comparisons once.
 */

/**
 * External Dependencies
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { FORM_ID } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { AnalyticsPage } from '.';
import { chartBox, DailyChart, LABEL_GAP, niceTicks } from './components/daily-chart';

/** Days where completions exceed views (entries sent before views were counted). */
const DAYS = [
  { day: '20261114', views: 2, starts: 0, completes: 1, spam: 0 },
  { day: '20261115', views: 0, starts: 0, completes: 5, spam: 0 },
];

describe('DailyChart scale', () => {
  it('sizes the y-axis to the largest value of any series, so no line leaves the plot', () => {
    const { container } = render(<DailyChart days={DAYS} />);
    const ticks = [...container.querySelectorAll('text.emf-admin-chart__tick--y')].map((n) => Number(n.textContent));
    expect(Math.max(...ticks)).toBeGreaterThanOrEqual(5);
    for (const path of container.querySelectorAll('path[clip-path]')) {
      const ys = (path.getAttribute('d') ?? '').match(/,(-?[\d.]+)/g)?.map((v) => Number(v.slice(1))) ?? [];
      for (const y of ys) expect(y).toBeGreaterThanOrEqual(12);
    }
    expect(container.querySelector('clipPath#emf-chart-plot')).toBeTruthy();
  });

  it('draws 1:1 with a fixed height per width: 260 px, 200 px on phones, and no end labels past the plot', () => {
    expect(chartBox(1098)).toMatchObject({ H: 260, PAD: { right: 16 } });
    expect(chartBox(682).H).toBe(260);
    expect(chartBox(308).H).toBe(200);
    const { container } = render(<DailyChart days={DAYS} />);
    const svg = container.querySelector('svg.emf-admin-chart__svg');
    expect(svg?.getAttribute('width')).toBe('720');
    expect(svg?.getAttribute('height')).toBe('260');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 720 260');
  });

  it('never prints the last two date labels on top of each other (B10)', () => {
    const rect = HTMLElement.prototype.getBoundingClientRect;
    for (const width of [720, 1300]) {
      HTMLElement.prototype.getBoundingClientRect = () => ({ width }) as DOMRect;
      for (const n of [7, 30, 31, 90]) {
        const days = Array.from({ length: n }, (_, i) => ({
          day: `202611${String(1 + (i % 28)).padStart(2, '0')}`,
          views: i,
          starts: 0,
          completes: 0,
          spam: 0,
        }));
        const { container, unmount } = render(<DailyChart days={days} />);
        const xs = [...container.querySelectorAll('text.emf-admin-chart__tick:not(.emf-admin-chart__tick--y)')].map(
          (t) => Number(t.getAttribute('x')),
        );
        for (let i = 1; i < xs.length; i += 1) expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThanOrEqual(60);
        expect((xs.at(-1) ?? 0) - (xs.at(-2) ?? 0)).toBeGreaterThanOrEqual(LABEL_GAP);
        unmount();
      }
    }
    HTMLElement.prototype.getBoundingClientRect = rect;
  });

  it('counts on whole-number ticks: never 2.5 or 7.5 (V3-15)', () => {
    for (const max of [1, 3, 5, 10, 11, 37, 250, 999]) {
      const ticks = niceTicks(max);
      for (const v of ticks) expect(Number.isInteger(v)).toBe(true);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(max);
    }
    expect(niceTicks(10)).toEqual([0, 3, 6, 9, 12]);
    expect(niceTicks(100)).toEqual([0, 25, 50, 75, 100]);
  });

  it('draws today dashed and names it "Today so far", with no end labels (V3-15)', () => {
    const days = [
      { day: '20261117', views: 9, starts: 4, completes: 3, spam: 0 },
      { day: '20261118', views: 8, starts: 4, completes: 2, spam: 0 },
      { day: '20261119', views: 0, starts: 0, completes: 0, spam: 0 },
    ];
    const { container, rerender } = render(<DailyChart days={days} today="20261119" />);
    expect(container.querySelectorAll('[data-testid="emforms-chart-today"]')).toHaveLength(3);
    expect(container.querySelector('[stroke-dasharray]')).toBeTruthy();
    expect(container.textContent).toContain('Today so far');
    expect(container.querySelector('.emf-admin-chart__end')).toBeNull();
    rerender(<DailyChart days={days} today="20261120" />);
    expect(container.querySelector('[data-testid="emforms-chart-today"]')).toBeNull();
  });
});

describe('Analytics first visit', () => {
  it('says once that there is nothing to compare with, and why views lag behind entries', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'forms/list': () => [
        {
          id: FORM_ID,
          title: 'Contact',
          slug: 'contact',
          status: 'published',
          mode: 'classic',
          questions: 3,
          publishedRev: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'forms/stats': () => [],
      'reports/summary': () => ({
        days: DAYS,
        totals: { views: 2, starts: 0, completes: 6, spam: 0 },
        previous: { views: 0, starts: 0, completes: 0, spam: 0 },
      }),
    });
    renderAdmin(<AnalyticsPage />, `/_emdash/admin/plugins/emforms/analytics?form=${FORM_ID}`);
    expect(await screen.findByTestId('emforms-no-previous')).toBeTruthy();
    expect(screen.queryAllByText(/No data for the previous/)).toHaveLength(1);
    expect(screen.getByTestId('emforms-uncounted')).toBeTruthy();
  });
});
