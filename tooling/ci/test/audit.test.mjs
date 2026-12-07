/**
 * Audit gate against the allow-list.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { evaluate } from '../audit.mjs';

const ENTRY = {
  id: 'GHSA-test-0001',
  module: 'zod',
  versions: ['4.5.4'],
  via: ['emdash', '@emdash-cms/*'],
  reason: 'upstream pin',
  expires: '2027-01-01',
};

/** An audit result with one advisory. */
const audit = (paths, extra = {}) => ({
  advisories: {
    1: {
      github_advisory_id: 'GHSA-test-0001',
      module_name: 'zod',
      severity: 'high',
      vulnerable_versions: '<4.6.6',
      findings: [{ version: '4.5.4', paths }],
      ...extra,
    },
  },
});

const today = '2026-11-16';

describe('evaluate', () => {
  it('accepts an allowed advisory that only comes through upstream', () => {
    const paths = ['packages__emforms>emdash>zod', 'pg>@emdash-cms/admin>x>zod'];
    expect(evaluate(audit(paths), { advisories: [ENTRY] }, { today }).errors).toEqual([]);
  });

  it('fails when our own package pulls the vulnerable version', () => {
    const res = evaluate(audit(['packages__schema>zod']), { advisories: [ENTRY] }, { today });
    expect(res.errors[0]).toMatch(/outside the accepted upstreams/);
  });

  it('fails an advisory missing from the list and an expired entry', () => {
    expect(evaluate(audit(['a>emdash>zod']), { advisories: [] }, { today }).errors[0]).toMatch(/not on the allow-list/);
    const expired = evaluate(audit(['a>emdash>zod']), { advisories: [{ ...ENTRY, expires: '2026-01-01' }] }, { today });
    expect(expired.errors[0]).toMatch(/expired/);
  });

  it('ignores advisories below the gate and warns on stale entries', () => {
    const res = evaluate(audit(['a>zod'], { severity: 'low' }), { advisories: [ENTRY] }, { today });
    expect(res.errors).toEqual([]);
    expect(res.warnings[0]).toMatch(/no longer reported/);
  });
});
