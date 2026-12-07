/**
 * Manifest sanity for one published package.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { checkPublished } from '../manifests.mjs';

/** A clean published manifest. */
const good = () => ({
  name: 'emforms',
  license: 'MIT',
  repository: { type: 'git', url: 'git+https://example.test/emforms.git' },
  files: ['dist', 'src/astro/*.astro'],
  keywords: ['astro-component'],
  dependencies: { '@emforms/schema': 'workspace:^', zod: 'catalog:' },
  peerDependencies: { emdash: '>=1.4.0 <2', astro: '>=7.4.0 <8', react: '^19.0.0' },
});

describe('checkPublished', () => {
  it('passes a clean manifest', () => {
    expect(checkPublished(good(), { catalog: { astro: '7.4.10', react: '19.2.4' } })).toEqual({ errors: [], gate: [] });
  });

  it('flags host packages as dependencies, open and stale peers, a wrong licence', () => {
    const pkg = { ...good(), license: 'ISC', dependencies: { react: '^19', '@emforms/sdk': 'workspace:*' } };
    pkg.peerDependencies = { emdash: '>=1.4.0', astro: '^6.0.0' };
    const text = checkPublished(pkg, { catalog: { astro: '7.4.10' } }).errors.join('\n');
    expect(text).toMatch(/license must be MIT/);
    expect(text).toMatch(/react must be a peer/);
    expect(text).toMatch(/workspace:\^/);
    expect(text).toMatch(/emdash ">=1.4.0" has no upper bound/);
    expect(text).toMatch(/excludes the tested 7.4.10/);
  });

  it('needs astro peer and keyword when .astro files ship', () => {
    const pkg = { ...good(), keywords: [], peerDependencies: { emdash: '>=1.4.0 <2' } };
    expect(checkPublished(pkg).errors).toHaveLength(2);
  });

  it('puts LICENSE and repository on the release gate', () => {
    const { repository: _repo, ...pkg } = good();
    expect(checkPublished(pkg, { hasLicenceFile: false }).gate).toHaveLength(2);
  });
});
