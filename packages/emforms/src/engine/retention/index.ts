/**
 * Retention + Spam Purge (cron `retention`)
 *
 * Deletes entries past their form's retention, and spam/trash `spamRetentionDays` after they were moved there.
 * Reads bounded `createdAt` windows from a stored watermark; ≤ 100 deletes and a fixed query budget per run.
 */

/**
 * Internal Dependencies
 */
import type { EntryStatus, FormDoc, JobDoc } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { deleteEntries } from '@/engine/entries';
import { DAY_MS, iso } from '@/engine/time';

/** Jobs doc holding every retention watermark. */
const JOB_ID = 'retention:core';

/** First window per query (doubles while empty). */
const WINDOW_MS = 7 * DAY_MS;

/** Deletes per run (Workers Free). */
const MAX_DELETES = 100;

/** Page queries per run. */
const MAX_PAGES = 12;

/** Watermarks by `<formId>:<status>`. */
type Marks = Record<string, string>;

/** Cutoffs per status for one form (null = keep). */
function cutoffs(form: FormDoc, deps: EngineDeps, now: number): Array<[EntryStatus, number]> {
  const out: Array<[EntryStatus, number]> = [
    ['spam', now - deps.config.spamRetentionDays * DAY_MS],
    ['trash', now - deps.config.spamRetentionDays * DAY_MS],
  ];
  const days = form.settings.retentionDays;
  if (days) out.push(['new', now - days * DAY_MS], ['read', now - days * DAY_MS]);
  return out;
}

/** True for the folders purged after their own grace period. */
function isSetAside(status: EntryStatus): boolean {
  return status === 'spam' || status === 'trash';
}

/** Makes the next pass scan a form from its `createdAt` again (entries older than its marks were added). DB: 1–2. */
export async function rescanForm(deps: EngineDeps, formId: string): Promise<void> {
  const job = await deps.repo.jobs.get(JOB_ID);
  if (!job?.watermark) return;
  const marks = JSON.parse(job.watermark) as Marks;
  const kept = Object.fromEntries(Object.entries(marks).filter(([k]) => !k.startsWith(`${formId}:`)));
  if (Object.keys(kept).length === Object.keys(marks).length) return;
  await deps.repo.jobs.put(JOB_ID, { ...job, watermark: JSON.stringify(kept), updatedAt: iso(deps.clock.now()) });
}

/** Runs one retention pass. DB: 2 + forms/100 + ≤ 12 pages + deletes. */
export async function runRetention(deps: EngineDeps): Promise<{ deleted: number; pages: number }> {
  const now = deps.clock.now();
  const job = await deps.repo.jobs.get(JOB_ID);
  const marks: Marks = job?.watermark ? (JSON.parse(job.watermark) as Marks) : {};
  // Spam/trash keep the original createdAt when marked later, so rescan those small ranges once a day.
  const today = iso(now).slice(0, 10);
  if (marks._day !== today) {
    for (const k of Object.keys(marks)) if (k.endsWith(':spam') || k.endsWith(':trash')) delete marks[k];
    marks._day = today;
  }
  let deleted = 0;
  let pages = 0;
  for (const { id: formId, doc: form } of await deps.repo.forms.listAll()) {
    for (const [status, cutoff] of cutoffs(form, deps, now)) {
      const key = `${formId}:${status}`;
      let from = Date.parse(marks[key] ?? form.createdAt);
      let span = WINDOW_MS;
      while (from < cutoff && pages < MAX_PAGES && deleted < MAX_DELETES) {
        const to = Math.min(from + span, cutoff);
        pages += 1;
        const page = await deps.repo.entries.page({
          formId,
          status,
          from: iso(from),
          to: iso(to),
          limit: MAX_DELETES - deleted,
        });
        // Spam/trash moved there later keep `createdAt`; their grace period is `expiresAt`.
        const due = page.items.filter(
          (i) => !isSetAside(status) || !i.doc.expiresAt || Date.parse(i.doc.expiresAt) <= now,
        );
        if (due.length)
          deleted += await deleteEntries(
            deps,
            due.map((i) => i.id),
            'retention',
          );
        if (page.hasMore) break;
        // Empty windows double (max 128 days), so old quiet ranges cost few queries (D39).
        if (page.items.length === 0) span = Math.min(span * 2, 128 * DAY_MS);
        from = to;
        marks[key] = iso(from);
      }
    }
  }
  const next: JobDoc = {
    kind: 'retention',
    state: 'done',
    done: (job?.done ?? 0) + deleted,
    total: null,
    watermark: JSON.stringify(marks),
    error: null,
    updatedAt: iso(now),
  };
  await deps.repo.jobs.put(JOB_ID, next);
  if (deleted) deps.log.info('retention run', { code: 'RETENTION', deleted });
  return { deleted, pages };
}
