/**
 * Windowed Entry Reader
 *
 * Inbox pages always query a bounded `createdAt` window and widen it step by step (D39, engine review):
 * 7 days, then 4× wider, until the page is full, the range start is reached, or the query cap is hit.
 * Several statuses (inbox = new + read) are read per status and merged newest first.
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, EntryStatus } from '@emforms/schema';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import { DAY_MS } from '@/routes/admin/shared/time';

/** First window. */
const FIRST_SPAN_MS = 7 * DAY_MS;

/** Growth per step. */
const GROWTH = 4;

/** Max queries per page. */
const MAX_QUERIES = 8;

/** Input of one windowed page. */
export interface WindowInput {
  /** Form id. */
  formId: string;
  /** Statuses. */
  statuses: EntryStatus[];
  /** Range start (ISO, inclusive). */
  lower: string;
  /** Range end (ISO, exclusive); a cursor moves it down. */
  upper: string;
  /** Page size. */
  limit: number;
}

/** One windowed page; `cursor` is the next upper bound (ISO). */
export interface WindowPage {
  /** Entries, newest first. */
  items: Array<{ id: string; doc: EntryDoc }>;
  /** Next upper bound, or null at the start of the range. */
  cursor: string | null;
  /** More entries may exist below the cursor. */
  hasMore: boolean;
  /** Queries used (for tests and budgets). */
  queries: number;
}

/** Reads one window for every status, newest first. */
async function readWindow(
  repo: AdminRepository,
  input: WindowInput,
  from: string,
  to: string,
  want: number,
): Promise<{ items: WindowPage['items']; full: boolean }> {
  const pages = await Promise.all(
    input.statuses.map((status) =>
      repo.entries.page({ formId: input.formId, statuses: [status], from, to, limit: want }),
    ),
  );
  const items = pages.flatMap((p) => p.items).sort((a, b) => b.doc.createdAt.localeCompare(a.doc.createdAt));
  return { items, full: pages.some((p) => p.hasMore) || items.length > want };
}

/** Reads one page newest first, widening the window step by step. DB: statuses × (1-4). */
export async function readWindowed(repo: AdminRepository, input: WindowInput): Promise<WindowPage> {
  const lower = Date.parse(input.lower);
  let upper = Date.parse(input.upper);
  let span = FIRST_SPAN_MS;
  const items: WindowPage['items'] = [];
  let queries = 0;
  while (items.length < input.limit && upper > lower && queries < MAX_QUERIES) {
    const start = Math.max(lower, upper - span);
    const want = input.limit - items.length;
    const win = await readWindow(repo, input, new Date(start).toISOString(), new Date(upper).toISOString(), want);
    queries += input.statuses.length;
    items.push(...win.items.slice(0, want));
    if (win.full) {
      const last = items[items.length - 1];
      return { items, cursor: last ? last.doc.createdAt : null, hasMore: true, queries };
    }
    upper = start;
    span *= GROWTH;
  }
  const more = upper > lower;
  return { items, cursor: more ? new Date(upper).toISOString() : null, hasMore: more, queries };
}
