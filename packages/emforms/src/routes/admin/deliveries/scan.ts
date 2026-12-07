/**
 * Windowed Outbox Scan
 *
 * Reads outbox jobs newest `runAt` first on the `[state, runAt]` index, one bounded window at a time (1 day, then
 * 4× wider), one query per job state, merged. A window with more than 100 jobs of a state is cut at the oldest job
 * read, and the next window starts there. Never reads "everything after X" (storage rule 3).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { OutboxJob, OutboxJobState } from '@emforms/schema';
import { DAY_MS } from '@/routes/admin/shared/time';

/** First window. */
const FIRST_SPAN_MS = DAY_MS;

/** Growth per step. */
const GROWTH = 4;

/** Max queries per page (3 states × 4 steps). */
export const MAX_SCAN_QUERIES = 12;

/** Jobs read per query (the storage page cap). */
const READ = 100;

/** One job with its doc id. */
export interface ScannedJob {
  /** Doc id `job_<entryId>`. */
  id: string;
  /** Job. */
  doc: OutboxJob;
}

/** Input of one scan. */
export interface ScanInput {
  /** Job states to read (one query each per window). */
  states: OutboxJobState[];
  /** Range start (ISO, inclusive). */
  lower: string;
  /** Range end (ISO, exclusive); the cursor moves it down. */
  upper: string;
  /** Rows wanted. */
  limit: number;
  /** Rows a job adds after the filters (0 = skip it). */
  rowsOf(job: OutboxJob): number;
}

/** One scanned page. */
export interface ScanPage {
  /** Jobs with at least one row, newest first. */
  jobs: ScannedJob[];
  /** Next upper bound (ISO), or null at the range start. */
  cursor: string | null;
  /** More jobs may exist below the cursor. */
  hasMore: boolean;
  /** Queries used. */
  queries: number;
}

/** Newest first; same `runAt` by id. */
function newestFirst(a: ScannedJob, b: ScannedJob): number {
  return b.doc.runAt.localeCompare(a.doc.runAt) || b.id.localeCompare(a.id);
}

/** Reads one window for every state; `floor` is where the result is complete. DB: states. */
async function readWindow(
  outbox: StorageCollection,
  states: OutboxJobState[],
  from: string,
  to: string,
): Promise<{ jobs: ScannedJob[]; floor: string }> {
  const pages = await Promise.all(
    states.map((state) =>
      outbox.query({ where: { state, runAt: { gte: from, lt: to } }, orderBy: { runAt: 'desc' }, limit: READ }),
    ),
  );
  let floor = from;
  for (const p of pages) {
    const last = p.items[p.items.length - 1]?.data as OutboxJob | undefined;
    if (p.hasMore && last && last.runAt > floor) floor = last.runAt;
  }
  const jobs = pages
    .flatMap((p) => p.items.map((i) => ({ id: i.id, doc: i.data as OutboxJob })))
    .filter((j) => j.doc.runAt >= floor)
    .sort(newestFirst);
  return { jobs, floor };
}

/** Scans jobs newest first until `limit` rows, the range start or the query cap. DB: ≤ 12 queries, ≤ 100 docs each. */
export async function scanOutbox(outbox: StorageCollection, input: ScanInput): Promise<ScanPage> {
  const lower = Date.parse(input.lower);
  let upper = Date.parse(input.upper);
  let span = FIRST_SPAN_MS;
  const jobs: ScannedJob[] = [];
  let rows = 0;
  let queries = 0;
  let lastAt: string | null = null;
  while (rows < input.limit && upper > lower && queries + input.states.length <= MAX_SCAN_QUERIES) {
    const start = Math.max(lower, upper - span);
    const win = await readWindow(outbox, input.states, new Date(start).toISOString(), new Date(upper).toISOString());
    queries += input.states.length;
    for (const job of win.jobs) {
      // Stop only between two different `runAt` values, so the cursor never splits a group.
      if (rows >= input.limit && job.doc.runAt !== lastAt && lastAt) {
        return { jobs, cursor: lastAt, hasMore: true, queries };
      }
      const n = input.rowsOf(job.doc);
      if (n > 0) jobs.push(job);
      rows += n;
      lastAt = job.doc.runAt;
    }
    const floor = Date.parse(win.floor);
    if (floor > start) {
      upper = floor;
    } else {
      upper = start;
      span *= GROWTH;
    }
  }
  const more = upper > lower;
  return { jobs, cursor: more ? new Date(upper).toISOString() : null, hasMore: more, queries };
}
