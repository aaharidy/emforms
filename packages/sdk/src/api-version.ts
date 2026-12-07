/**
 * Add-on API Version
 *
 * The core checks each add-on's `apiVersion` range at `createPlugin`; a mismatch skips the add-on, never crashes.
 */

/**
 * Version of the add-on API (1.1: core data, secrets, site, token, hooks, mapping suggestions; 1.2: `access`;
 * 1.3: `themeSheets` slot, builder panel `issues`; 1.4: `render.form` `unavailable`, `@emforms/sdk/admin-ui`).
 */
export const SDK_API_VERSION = '1.4.0';

/** Parses `x.y.z` (missing parts = 0); null when not numeric. */
function parseVersion(v: string): [number, number, number] | null {
  const parts = v.split('.').map((p) => (p === '' || p === 'x' ? 0 : Number(p)));
  if (parts.length === 0 || parts.length > 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) return null;
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/** True when `range` (`^1`, `^1.2`, `~1.2.0`, `1.0.0`) accepts `version`. Unknown range syntax = false. */
export function isApiCompatible(range: string, version: string = SDK_API_VERSION): boolean {
  const have = parseVersion(version);
  const op = range.startsWith('^') || range.startsWith('~') ? range[0] : '';
  const want = parseVersion(op ? range.slice(1) : range);
  if (!have || !want) return false;
  const [hMaj, hMin, hPat] = have;
  const [wMaj, wMin, wPat] = want;
  const atLeast = hMaj > wMaj || (hMaj === wMaj && (hMin > wMin || (hMin === wMin && hPat >= wPat)));
  if (op === '^') return hMaj === wMaj && atLeast;
  if (op === '~') return hMaj === wMaj && hMin === wMin && atLeast;
  return hMaj === wMaj && hMin === wMin && hPat === wPat;
}
