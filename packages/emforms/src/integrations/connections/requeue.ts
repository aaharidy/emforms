/**
 * Re-queue Paused Deliveries
 *
 * When a connection is fixed (new key, passing test), deliveries paused for it are made due now, so the next
 * `outbox_retry` run (within a minute) sends them. Paused jobs re-check every hour, so they all sit in the next hour
 * of the `[state, runAt]` index; anything past the caps here still goes out at its hourly check.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { OutboxJob } from '@emforms/schema';
import { PAUSE_MS } from '@/engine/outbox/budget';
import { iso, MINUTE_MS } from '@/engine/time';

/** Index pages read per call. */
const PAGES = 2;

/** Jobs read per page (the storage cap). */
const READ = 100;

/** Jobs made due per call (2 queries each). */
const MAX_REQUEUE = 20;

/** True when the job has a pending target waiting on this connection. */
export function waitsOn(job: OutboxJob, connectionId: string): boolean {
  return job.state === 'pending' && job.targets.some((t) => t.state === 'pending' && t.waitFor === connectionId);
}

/** Makes one job due now with a revision check; false when it changed or no longer waits. DB: 2. */
async function makeDue(outbox: StorageCollection, id: string, connectionId: string, now: number): Promise<boolean> {
  const hit = await outbox.getVersioned(id);
  const job = hit?.value as OutboxJob | undefined;
  if (!hit || !job || !waitsOn(job, connectionId)) return false;
  return (await outbox.compareAndSet(id, hit.revision, { ...job, runAt: iso(now) })).applied;
}

/** Makes deliveries paused for `connectionId` due now. DB: ≤ 2 reads + 2 per job (max 20 jobs). */
export async function requeueWaiting(outbox: StorageCollection, connectionId: string, now: number): Promise<number> {
  let from = iso(now);
  const to = iso(now + PAUSE_MS + 5 * MINUTE_MS);
  const seen = new Set<string>();
  let queued = 0;
  for (let page = 0; page < PAGES && queued < MAX_REQUEUE; page += 1) {
    const res = await outbox.query({
      where: { state: 'pending', runAt: { gte: from, lte: to } },
      orderBy: { runAt: 'asc' },
      limit: READ,
    });
    for (const item of res.items) {
      if (seen.has(item.id) || queued >= MAX_REQUEUE) continue;
      seen.add(item.id);
      if (waitsOn(item.data as OutboxJob, connectionId) && (await makeDue(outbox, item.id, connectionId, now))) {
        queued += 1;
      }
    }
    const last = res.items[res.items.length - 1]?.data as OutboxJob | undefined;
    if (!res.hasMore || !last) break;
    from = last.runAt;
  }
  return queued;
}
