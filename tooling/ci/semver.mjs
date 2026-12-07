/**
 * Minimal Semver Ranges
 *
 * Enough of node-semver for manifest checks: `^ ~ >= > <= < =`, x-ranges, hyphen ranges, `||` and space AND.
 * Pre-release tags are compared but not specially excluded.
 */

const VERSION_RE = /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?$/;

/** Parses `1.2.3` (parts may be `x`/missing); null when invalid. */
export function parseVersion(text) {
  const m = VERSION_RE.exec(String(text).trim());
  if (!m) return null;
  const part = (v) => (v === undefined || /^[xX*]$/.test(v) ? null : Number(v));
  return { major: part(m[1]), minor: part(m[2]), patch: part(m[3]), pre: m[4] ?? '' };
}

/** Compares two full versions: -1, 0 or 1. */
export function compare(a, b) {
  for (const k of ['major', 'minor', 'patch']) {
    if ((a[k] ?? 0) !== (b[k] ?? 0)) return (a[k] ?? 0) < (b[k] ?? 0) ? -1 : 1;
  }
  if (a.pre === b.pre) return 0;
  if (!a.pre) return 1;
  if (!b.pre) return -1;
  return a.pre < b.pre ? -1 : 1;
}

/** Version with missing parts set to 0. */
function floor(v) {
  return { major: v.major ?? 0, minor: v.minor ?? 0, patch: v.patch ?? 0, pre: v.pre };
}

/** Exclusive upper bound for an x-range like `1.x` or `1.2`. */
function xCeil(v) {
  if (v.major === null) return null;
  if (v.minor === null) return { major: v.major + 1, minor: 0, patch: 0, pre: '' };
  if (v.patch === null) return { major: v.major, minor: v.minor + 1, patch: 0, pre: '' };
  return null;
}

/** Turns one comparator token into `[{ op, v }]`; throws on bad syntax. */
function comparators(token) {
  const m = /^(\^|~|>=|<=|>|<|=)?(.+)$/.exec(token);
  const v = m && parseVersion(m[2]);
  if (!v) throw new Error(`bad range part "${token}"`);
  const op = m[1] ?? '';
  const lo = floor(v);
  if (op === '^') {
    const hi =
      lo.major > 0 || v.minor === null
        ? { major: lo.major + 1, minor: 0, patch: 0, pre: '' }
        : lo.minor > 0 || v.patch === null
          ? { major: 0, minor: lo.minor + 1, patch: 0, pre: '' }
          : { major: 0, minor: 0, patch: lo.patch + 1, pre: '' };
    return [
      { op: '>=', v: lo },
      { op: '<', v: hi },
    ];
  }
  if (op === '~') {
    const hi =
      v.minor === null ? { ...lo, major: lo.major + 1, minor: 0, patch: 0 } : { ...lo, minor: lo.minor + 1, patch: 0 };
    return [
      { op: '>=', v: lo },
      { op: '<', v: { ...hi, pre: '' } },
    ];
  }
  if (op === '' || op === '=') {
    if (v.major === null) return [];
    const hi = xCeil(v);
    return hi
      ? [
          { op: '>=', v: lo },
          { op: '<', v: hi },
        ]
      : [{ op: '=', v: lo }];
  }
  if (op === '<=' && xCeil(v)) return [{ op: '<', v: xCeil(v) }];
  if (op === '>' && xCeil(v)) return [{ op: '>=', v: xCeil(v) }];
  return [{ op, v: lo }];
}

/** Parses a range into OR-sets of AND comparators; throws on bad syntax. */
export function parseRange(range) {
  const text = String(range).trim();
  if (!text) throw new Error('empty range');
  return text.split('||').map((set) => {
    const hyphen = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(set);
    if (hyphen) return [...comparators(`>=${hyphen[1]}`), ...comparators(`<=${hyphen[2]}`)];
    const tokens = set
      .trim()
      .replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1')
      .split(/\s+/)
      .filter(Boolean);
    if (!tokens.length) throw new Error('empty range set');
    return tokens.flatMap(comparators);
  });
}

/** True when `version` satisfies `range`. */
export function satisfies(version, range) {
  const v = parseVersion(version);
  if (!v || v.major === null) return false;
  const full = floor(v);
  return parseRange(range).some((set) =>
    set.every(({ op, v: c }) => {
      const d = compare(full, c);
      return op === '>=' ? d >= 0 : op === '>' ? d > 0 : op === '<' ? d < 0 : op === '<=' ? d <= 0 : d === 0;
    }),
  );
}

/** True when every OR-set of the range has an upper bound (no open-ended `>=1`). */
export function hasUpperBound(range) {
  return parseRange(range).every((set) => set.some(({ op }) => op === '<' || op === '<=' || op === '='));
}
