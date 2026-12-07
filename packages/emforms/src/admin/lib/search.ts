/**
 * Search Params
 *
 * Plain query values for our pages. The EmDash router (TanStack) JSON-quotes strings that look like numbers, so
 * `range=7` would become `range="7"` (I3-02); these helpers write plain values and still read old quoted links.
 */

/** Query values; null or empty removes the key. */
export type QueryPatch = Record<string, string | null | undefined>;

/** One value as written by the router's JSON search format: `"7"` (quoted) becomes `7`; anything else stays. */
export function plainParam(value: string): string {
  if (value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) return value;
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'string' ? parsed : value;
  } catch {
    return value;
  }
}

/** Parses a query string into plain values (old links with JSON-quoted values like `range=%227%22` still work). */
export function readSearch(search: string): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(search)) out.append(k, plainParam(v));
  return out;
}

/**
 * Values for the router's `search`. It JSON-quotes strings that look like numbers or booleans (`range="7"`), so
 * those go in as numbers and booleans and the URL stays `range=7` (I3-02).
 */
export function toRouterSearch(query: QueryPatch): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(query)) {
    if (!v) continue;
    out[k] = v === 'true' ? true : v === 'false' ? false : /^-?\d+$/.test(v) && String(Number(v)) === v ? Number(v) : v;
  }
  return out;
}
