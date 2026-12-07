/**
 * Formatters
 *
 * Numbers and dates through `Intl` with the browser locale (RTL-safe, no hand-built strings).
 */

/** Locale of the admin (browser). */
function locale(): string {
  return typeof navigator !== 'undefined' ? navigator.language : 'en';
}

/** 1,248. */
export function formatNumber(n: number): string {
  return new Intl.NumberFormat(locale()).format(n);
}

/** 68%. */
export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 }).format(ratio);
}

/** 15 Nov 2026, 10:04. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

/** 15 Nov. */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));
}

/** Units for relative time, biggest first. */
const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** "4 minutes ago", "yesterday". */
export function formatRelative(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(0, 'minute');
}

/** 182 KB / 1.4 MiB (binary units, as the limits say MiB). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${formatNumber(Math.round(bytes / 1024))} KiB`;
  return `${new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(bytes / 1_048_576)} MiB`;
}

/** Day key `yyyymmdd` → ISO date at noon UTC (safe for formatting). */
export function dayKeyToIso(day: string): string {
  return `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T12:00:00Z`;
}

/** Date → `yyyy-mm-dd` in UTC. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
