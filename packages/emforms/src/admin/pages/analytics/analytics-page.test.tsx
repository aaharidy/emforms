/**
 * Analytics Page Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { AnalyticsPage } from '.';
import { DailyChart, niceTicks } from './components/daily-chart';

/** Report with 3 days. */
const REPORT = {
  days: [
    { day: '20261113', views: 10, starts: 5, completes: 2, spam: 0 },
    { day: '20261114', views: 30, starts: 12, completes: 6, spam: 1 },
    { day: '20261115', views: 20, starts: 8, completes: 4, spam: 0 },
  ],
  totals: { views: 60, starts: 25, completes: 12, spam: 1 },
  previous: { views: 40, starts: 25, completes: 15, spam: 0 },
};

afterEach(() => {
  pluginAdmins.current = {};
});

/** Mocks the routes with the report. */
function renderPage(report: typeof REPORT = REPORT) {
  return mockRoutes({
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
    'reports/summary': () => report,
    'forms/get': () => formDetail(),
  });
}

/** Renders the page after mocking. */
function openPage(report: typeof REPORT = REPORT, query = '') {
  const calls = renderPage(report);
  renderAdmin(<AnalyticsPage />, `/_emdash/admin/plugins/emforms/analytics?form=${FORM_ID}${query}`);
  return calls;
}

describe('DailyChart summary', () => {
  it('names no busiest day when there were no views', () => {
    render(<DailyChart days={[{ day: '20261115', views: 0, starts: 0, completes: 0, spam: 0 }]} />);
    const summary = screen.getByRole('img').getAttribute('aria-label') ?? '';
    expect(summary).toBe('Line chart of 1 days. Views total 0, starts 0, completions 0.');
  });
});

describe('niceTicks', () => {
  it('makes 5 round ticks that cover the max', () => {
    expect(niceTicks(30)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(0)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('AnalyticsPage', () => {
  it('shows a count, not an absurd percent, when the previous period was small (V3-37)', async () => {
    openPage({ ...REPORT, totals: { ...REPORT.totals, views: 118 }, previous: { ...REPORT.previous, views: 5 } });
    const tiles = await screen.findByTestId('emforms-stat-tiles');
    expect(within(tiles).getByText('Up 113 from 5 in the previous 3 days')).toBeTruthy();
    expect(tiles.textContent).not.toContain('2,260%');
  });

  it('reads the range from the URL, also from old JSON-quoted links (I3-02)', async () => {
    for (const query of ['&range=7', '&range=%227%22']) {
      const calls = openPage(REPORT, query);
      await screen.findByTestId('emforms-stat-tiles');
      const body = calls.list.find((c) => c.route === 'reports/summary')?.body as { from: string; to: string };
      expect((Date.parse(body.to) - Date.parse(body.from)) / 86_400_000).toBe(6);
      cleanup();
    }
  });

  it('shows totals with the change in words, not colour alone', async () => {
    openPage();
    const tiles = await screen.findByTestId('emforms-stat-tiles');
    expect(within(tiles).getByText('60')).toBeTruthy();
    expect(within(tiles).getByText('Up 50% on the previous 3 days')).toBeTruthy();
    expect(within(tiles).getByText('Down 20% on the previous 3 days')).toBeTruthy();
    expect(within(tiles).getByText('48%')).toBeTruthy();
  });

  it('reads days with the arrow keys and has a table twin', async () => {
    openPage();
    const chart = await screen.findByTestId('emforms-daily-chart');
    expect(within(chart).getByRole('img').getAttribute('aria-label')).toContain('Views total 60');
    const slider = within(chart).getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.getAttribute('aria-valuetext')).toContain('20 views');
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.getAttribute('aria-valuetext')).toContain('30 views');
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(within(screen.getByTestId('emforms-daily-table')).getAllByRole('row')).toHaveLength(4);
  });

  it('renders add-on report cards per matching field type, and nothing when the slot is empty', async () => {
    pluginAdmins.current = {
      'emforms-acme': {
        emforms: {
          reportCards: [
            {
              id: 'acme-choice',
              fieldTypes: ['core/choice'],
              component: ({ fieldId }: { fieldId: string }) => <p>Report for {fieldId}</p>,
            },
          ],
        },
      },
    };
    openPage();
    expect(await screen.findByText('Report for q_topic')).toBeTruthy();
    expect(screen.queryByText('Report for q_name')).toBeNull();
  });
});
