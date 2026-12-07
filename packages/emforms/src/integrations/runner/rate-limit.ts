/**
 * Per-connection Rate Limits
 *
 * `perMinute`: KV counter `rli:<yyyymmddhh>:<connectionId>:<mm>` (get + set, approximate; hour bucket first so the
 * sweep lists only old hours). `perSecond`: per-isolate memory. Over the limit = defer, never sleep.
 */

/**
 * Internal Dependencies
 */
import { KV_PREFIX } from '@emforms/schema';
import { hourKey, iso, MINUTE_MS } from '@/engine/time';

/** KV the limiter needs. */
export interface RateKv {
  /** Reads a value. */
  get<T>(key: string): Promise<T | null>;
  /** Writes a value. */
  set(key: string, value: unknown): Promise<void>;
}

/** Stored counter. */
interface RateValue {
  /** Calls in this minute. */
  count: number;
  /** When the key may be swept. */
  expiresAt: string;
}

/** Limit of one integration. */
export interface RateLimit {
  /** Calls per minute per connection. */
  perMinute: number;
  /** Calls per second per connection (per isolate). */
  perSecond?: number;
}

/** Outcome of one check. */
export type RateCheck = { ok: true } | { ok: false; waitMs: number };

/** Per-isolate second buckets. */
const seconds = new Map<string, { second: number; count: number }>();

/** KV key of one connection-minute. */
export function rateKey(connectionId: string, now: number): string {
  const minute = iso(now).slice(14, 16);
  return `${KV_PREFIX.integrationRate}${hourKey(now)}:${connectionId}:${minute}`;
}

/** Counts one call; refuses it when over the limit. DB: 0 without a limit, else 2 (1 when refused). */
export async function takeRate(
  kv: RateKv,
  connectionId: string,
  limit: RateLimit | undefined,
  now: number,
): Promise<RateCheck> {
  if (!limit) return { ok: true };
  if (limit.perSecond) {
    const second = Math.floor(now / 1000);
    const s = seconds.get(connectionId);
    const count = s && s.second === second ? s.count : 0;
    if (count >= limit.perSecond) return { ok: false, waitMs: 1000 - (now % 1000) };
    seconds.set(connectionId, { second, count: count + 1 });
  }
  const key = rateKey(connectionId, now);
  const value = await kv.get<RateValue>(key);
  const count = value?.count ?? 0;
  if (count >= limit.perMinute) return { ok: false, waitMs: MINUTE_MS - (now % MINUTE_MS) };
  await kv.set(key, { count: count + 1, expiresAt: iso(now + 2 * MINUTE_MS) } satisfies RateValue);
  return { ok: true };
}

/** Clears the per-isolate second buckets (tests). */
export function resetRateMemory(): void {
  seconds.clear();
}
