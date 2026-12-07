/**
 * Counter Keys + Tab Counts
 *
 * Daily counters per form: `views starts completes spam` + inbox tab keys `e_new e_read e_trash` (spam tab = `spam`)
 * + `ub` (upload bytes). Tab counts come from these docs (`getMany`), never from `count()`.
 */

/**
 * Internal Dependencies
 */
import type { CounterDoc, EntryStatus } from '@emforms/schema';
import type { CountersRepo } from '@/engine/ports';
import { daysBetween } from '@/engine/time';

/** Counter key of an inbox tab. */
export function statusKey(status: EntryStatus): string | null {
  if (status === 'spam') return 'spam';
  if (status === 'new' || status === 'read' || status === 'trash') return `e_${status}`;
  return null;
}

/** Totals over a day range. */
export interface CounterTotals {
  /** Form views. */
  views: number;
  /** Starts. */
  starts: number;
  /** Stored non-spam entries. */
  completes: number;
  /** Completion rate 0–1 (completes ÷ starts, ARCHITECTURE §10.3), 0 without starts. */
  completionRate: number;
  /** Inbox tab counts. */
  tabs: { new: number; read: number; spam: number; trash: number };
  /** Every key summed (add-on keys included). */
  raw: Record<string, number>;
}

/** Sums counter docs. */
export function sumCounters(docs: CounterDoc[]): CounterTotals {
  const raw: Record<string, number> = {};
  for (const d of docs) {
    for (const [k, v] of Object.entries(d)) if (typeof v === 'number') raw[k] = (raw[k] ?? 0) + v;
  }
  const n = (k: string) => Math.max(0, raw[k] ?? 0);
  return {
    views: n('views'),
    starts: n('starts'),
    completes: n('completes'),
    completionRate: n('starts') ? Math.min(1, n('completes') / n('starts')) : 0,
    tabs: { new: n('e_new'), read: n('e_read'), spam: n('spam'), trash: n('e_trash') },
    raw,
  };
}

/** Reads and sums a day range (`yyyymmdd`, inclusive). DB: 1 per 100 days. */
export async function countersFor(
  counters: CountersRepo,
  formId: string,
  from: string,
  to: string,
): Promise<CounterTotals> {
  return sumCounters(await counters.range(formId, daysBetween(from, to)));
}
