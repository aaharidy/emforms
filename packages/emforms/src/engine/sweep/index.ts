/**
 * KV Sweeps (cron `upload_sweep`)
 *
 * KV has no TTL. Keys start with their time bucket (`rl:<hour>:`, `drf:<hour>:`, `upl:<day>:`), so a sweep lists only
 * expired buckets, oldest first, from a watermark in `state:sweep:<kind>`. Unclaimed uploads lose their file too.
 */

/**
 * Internal Dependencies
 */
import type { PendingUploadValue } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { DAY_MS, dayKey, dayStart, HOUR_MS, hourKey, hourStart } from '@/engine/time';

/** One sweepable prefix. */
interface Kind {
  /** KV prefix. */
  prefix: 'rl:' | 'drf:' | 'upl:';
  /** Bucket size. */
  step: number;
  /** Bucket key of a time. */
  key: (ms: number) => string;
  /** Start of a bucket key. */
  start: (bucket: string) => number;
  /** A bucket is fully expired this long after it starts. */
  life: number;
}

/** Sweep kinds. */
const KINDS: Kind[] = [
  { prefix: 'rl:', step: HOUR_MS, key: hourKey, start: hourStart, life: 3 * HOUR_MS },
  { prefix: 'drf:', step: HOUR_MS, key: hourKey, start: hourStart, life: 2 * HOUR_MS },
  { prefix: 'upl:', step: DAY_MS, key: dayKey, start: dayStart, life: 2 * DAY_MS },
];

/** Buckets listed per kind per run. */
const BUCKETS_PER_RUN = 3;

/** Key deletes per run. */
const MAX_DELETES = 100;

/** First bucket swept on a fresh site. */
const LOOKBACK_MS = 7 * DAY_MS;

/** Sweeps expired buckets. DB: per kind 2 state + ≤ 3 lists + deletes (≤ 100 total). */
export async function sweepShortLived(deps: EngineDeps): Promise<{ deleted: number; files: number }> {
  const now = deps.clock.now();
  const kv = deps.repo.shortLived;
  let deleted = 0;
  let files = 0;
  for (const kind of KINDS) {
    const stateName = `sweep:${kind.prefix.slice(0, -1)}`;
    const mark = await kv.getState<string>(stateName);
    let t = mark ? kind.start(mark) + kind.step : kind.start(kind.key(now - LOOKBACK_MS));
    let last: string | null = null;
    for (let n = 0; n < BUCKETS_PER_RUN && t + kind.life <= now && deleted < MAX_DELETES; n++, t += kind.step) {
      const bucket = kind.key(t);
      const items = await kv.listBucket<PendingUploadValue>(kind.prefix, bucket);
      let complete = true;
      for (const item of items) {
        if (deleted >= MAX_DELETES) {
          complete = false;
          break;
        }
        if (kind.prefix === 'upl:' && item.value?.claimedBy === null && deps.files && item.value.key) {
          await deps.files.delete(item.value.key).catch(() => undefined);
          files += 1;
        }
        await kv.deleteKey(item.key);
        deleted += 1;
      }
      if (!complete) break;
      last = bucket;
    }
    if (last) await kv.setState(stateName, last);
  }
  if (deleted) deps.log.info('kv sweep', { code: 'SWEEP', deleted, files });
  return { deleted, files };
}
