/**
 * In-memory Limiter (per isolate)
 *
 * Fixed-window counters that run before any DB write on public routes. No DB cost; resets with the isolate.
 * When the IP is unknown (Node without `trustedProxyHeaders`), callers use a per-form bucket instead of one shared IP.
 */

/** One window. */
interface Window {
  /** Window start (ms). */
  start: number;
  /** Hits in the window. */
  count: number;
}

/** Max keys kept per isolate. */
const MAX_KEYS = 5000;

/** Windows by key. */
const windows = new Map<string, Window>();

/** Counts one hit; true when it is within `limit` per `windowMs`. */
export function allowHit(key: string, limit: number, windowMs: number, now: number): boolean {
  let w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    if (!w && windows.size >= MAX_KEYS) {
      const oldest = windows.keys().next().value;
      if (oldest !== undefined) windows.delete(oldest);
    }
    w = { start: now, count: 0 };
    windows.set(key, w);
  }
  w.count += 1;
  return w.count <= limit;
}

/** Current hits of a key in its window (0 when expired). */
export function hitsOf(key: string, windowMs: number, now: number): number {
  const w = windows.get(key);
  return w && now - w.start < windowMs ? w.count : 0;
}

/** Clears all windows (tests). */
export function resetLimiter(): void {
  windows.clear();
}

/** Limiter key for a caller: the IP hash, or a shared per-form bucket when the IP is unknown. */
export function callerKey(route: string, formId: string, ipHash: string | null): string {
  return ipHash ? `${route}:ip:${ipHash}` : `${route}:form:${formId}`;
}
