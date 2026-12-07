/**
 * Reports: Daily Counters Summary
 *
 * Free analytics: views, starts, completions and spam per day for a date range (ARCHITECTURE §10.2).
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { CounterDoc } from '@emforms/schema';
import { formId } from '@/routes/admin/forms/inputs';
import { AdminValidationError } from '@/routes/admin/shared/errors';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import { addDays, DAY_MS, dayKeys } from '@/routes/admin/shared/time';
import type { DayRow, ReportSummary, Totals } from '@/routes/admin/types';

/** Calendar day `yyyy-mm-dd`. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Input of `reports/summary`. */
export const summaryInput = z.object({ formId, from: day, to: day });

/** Max days in one range. */
const MAX_DAYS = 366;

/** Sums counter rows. */
export function sumDays(rows: readonly DayRow[]): Totals {
  return rows.reduce(
    (t, r) => ({
      views: t.views + r.views,
      starts: t.starts + r.starts,
      completes: t.completes + r.completes,
      spam: t.spam + r.spam,
    }),
    { views: 0, starts: 0, completes: 0, spam: 0 },
  );
}

/** Fills missing days with zeros, in day order. */
export function fillDays(keys: readonly string[], docs: readonly CounterDoc[]): DayRow[] {
  const byDay = new Map(docs.map((d) => [d.day, d]));
  return keys.map((k) => {
    const d = byDay.get(k);
    return { day: k, views: d?.views ?? 0, starts: d?.starts ?? 0, completes: d?.completes ?? 0, spam: d?.spam ?? 0 };
  });
}

/** Reads a range and the same-length range before it. DB: 2-8. */
export async function reportSummary(
  repo: AdminRepository,
  input: { formId: string; from: string; to: string },
): Promise<ReportSummary> {
  const from = new Date(`${input.from}T00:00:00Z`);
  const to = new Date(`${input.to}T00:00:00Z`);
  const span = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
  if (!(span >= 1 && span <= MAX_DAYS)) {
    throw new AdminValidationError('Pick a range of 1 to 366 days.', [
      { path: 'to', code: 'RANGE_INVALID', message: 'The end date must be after the start, at most 366 days later.' },
    ]);
  }
  const keys = dayKeys(from, to, MAX_DAYS);
  const prevKeys = dayKeys(addDays(from, -span), addDays(from, -1), MAX_DAYS);
  const [cur, prev] = await Promise.all([
    repo.counters.range(input.formId, keys),
    repo.counters.range(input.formId, prevKeys),
  ]);
  const days = fillDays(keys, cur);
  return { days, totals: sumDays(days), previous: sumDays(fillDays(prevKeys, prev)) };
}

/** Route reports/summary. */
export const reportsSummaryRoute = defineAdminRoute({
  method: 'POST',
  input: summaryInput,
  action: 'forms.edit',
  run: ({ repo, input }) => reportSummary(repo, input),
});
