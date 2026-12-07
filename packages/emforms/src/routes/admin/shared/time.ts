/**
 * Day Helpers
 *
 * Counter docs are keyed by UTC day `yyyymmdd`.
 */

/** Milliseconds in one day. */
export const DAY_MS = 86_400_000;

/** UTC day key of a date: `yyyymmdd`. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

/** Day key of an ISO timestamp. */
export function dayKeyOf(iso: string): string {
  return dayKey(new Date(iso));
}

/** Every day key from `from` to `to` (inclusive), max `cap` days. */
export function dayKeys(from: Date, to: Date, cap = 400): string[] {
  const out: string[] = [];
  const start = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  for (let t = start; t <= end && out.length < cap; t += DAY_MS) out.push(dayKey(new Date(t)));
  return out;
}

/** ISO string `days` days after a date (negative goes back). */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
