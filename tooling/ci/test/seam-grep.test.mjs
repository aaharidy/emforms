/**
 * Seam grep: catches Pro ids in code, ignores comments and core names.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { scanText } from '../seam-grep.mjs';

const SCOPE = `@emforms${'-pro'}`;

describe('scanText', () => {
  it.each([
    [`route('pro/analytics')`, 'pro-analytics'],
    [`const c = "pro_partials";`, 'pro-namespaced-id'],
    [`cron: { 'pro__fold': x }`, 'pro-namespaced-id'],
    [`import { x } from "${SCOPE}/pro";`, 'pro-scope'],
    [`if (isPro) show();`, 'is-pro-flag'],
    [`gate('caps')`, 'pro-feature-id'],
    [`const f = "partials";`, 'pro-feature-id'],
    [`new MockFreemius()`, 'licensing'],
  ])('flags %s', (code, id) => {
    expect(scanText(code).map((f) => f.id)).toContain(id);
  });

  it.each([
    '/** Integration id, e.g. `pro/mailchimp`, `pro/payment`. */\nconst a = 1;',
    '// pro/analytics is the Pro page\nconst b = 2;',
    `const page = 'analytics'; route('reports/summary');`,
    `throw new PluginRouteError("PRO_REQUIRED", msg);`,
    `if (caps.editForms) open(); const t = z.partialRecord(k, v);`,
    `type E = 'partial.saved' | 'entry.completed';`,
  ])('passes %s', (code) => {
    expect(scanText(code)).toEqual([]);
  });

  it('reports the line of a hit', () => {
    expect(scanText('a\nb\nx("pro/x")')[0]?.line).toBe(3);
  });
});
