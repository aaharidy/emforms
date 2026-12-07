/**
 * Time Buckets
 *
 * UTC day (`yyyymmdd`) and hour (`yyyymmddhh`) keys for counters and KV buckets.
 */

/** One minute in ms. */
export const MINUTE_MS = 60_000;

/** One hour in ms. */
export const HOUR_MS = 3_600_000;

/** One day in ms. */
export const DAY_MS = 86_400_000;

/** ISO string of a time in ms. */
export function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/** UTC day key `yyyymmdd`. */
export function dayKey(ms: number): string {
  return iso(ms).slice(0, 10).replace(/-/g, '');
}

/** UTC hour key `yyyymmddhh`. */
export function hourKey(ms: number): string {
  const s = iso(ms);
  return `${s.slice(0, 10).replace(/-/g, '')}${s.slice(11, 13)}`;
}

/** Start of a day key in ms; NaN when malformed. */
export function dayStart(day: string): number {
  if (!/^\d{8}$/.test(day)) return Number.NaN;
  return Date.parse(`${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T00:00:00.000Z`);
}

/** Start of an hour key in ms; NaN when malformed. */
export function hourStart(hour: string): number {
  if (!/^\d{10}$/.test(hour)) return Number.NaN;
  return dayStart(hour.slice(0, 8)) + Number(hour.slice(8, 10)) * HOUR_MS;
}

/** Day keys from `from` to `to` (inclusive), at most `max`. */
export function daysBetween(from: string, to: string, max = 400): string[] {
  const out: string[] = [];
  const end = dayStart(to);
  for (let t = dayStart(from); t <= end && out.length < max; t += DAY_MS) out.push(dayKey(t));
  return out;
}
