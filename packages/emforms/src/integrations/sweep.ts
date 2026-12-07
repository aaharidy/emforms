/**
 * Integration KV Sweep
 *
 * KV has no TTL: deletes expired OAuth records (`oauth:n:*`, `oauth:p:*`) and old rate-limit hours (`rli:<hour>:*`).
 * Runs from the core `upload_sweep` cron task.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess } from 'emdash';

/**
 * Internal Dependencies
 */
import { KV_PREFIX } from '@emforms/schema';
import { HOUR_MS, hourKey } from '@/engine/time';

/** Max keys deleted per run. */
const MAX_DELETES = 200;

/** Deletes expired integration keys. DB: 4 lists + 1 per deleted key (≤ 200). */
export async function sweepIntegrationKeys(kv: KVAccess, now: number): Promise<number> {
  const nowSec = Math.floor(now / 1000);
  const doomed: string[] = [];
  for (const prefix of [KV_PREFIX.oauthNonce, KV_PREFIX.oauthPending]) {
    for (const item of await kv.list(prefix)) {
      const e = (item.value as { e?: unknown } | null)?.e;
      if (typeof e !== 'number' || e < nowSec - 60) doomed.push(item.key);
    }
  }
  for (const back of [2, 3]) {
    const prefix = `${KV_PREFIX.integrationRate}${hourKey(now - back * HOUR_MS)}:`;
    for (const item of await kv.list(prefix)) doomed.push(item.key);
  }
  let deleted = 0;
  for (const key of doomed.slice(0, MAX_DELETES)) if (await kv.delete(key)) deleted += 1;
  return deleted;
}
