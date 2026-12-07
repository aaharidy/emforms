/**
 * Lockfile policy parsing.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { entryProblems, importerProblems, lockEntries, workspaceSettings } from '../lockfile.mjs';

const LOCK = `lockfileVersion: '9.0'

importers:

  packages/a:
    dependencies:
      b:
        specifier: workspace:^
        version: link:../b
      c:
        specifier: file:../../../c
        version: link:../../../c

packages:

  zod@4.6.7:
    resolution: {integrity: sha512-AAAA+/==}

  evil@1.0.0:
    resolution: {tarball: https://example.test/evil.tgz}

  old@1.0.0:
    resolution: {integrity: sha1-AAAA}

  gitdep@git+https://example.test/x.git#abc:
    resolution: {commit: abc, repo: https://example.test/x.git, type: git}

  node@runtime:22.23.4:
    resolution:
      type: variations
      variants:
        - resolution:
            integrity: sha256-AAAA=
            url: https://nodejs.org/download/release/v22.23.4/node-v22.23.4-linux-x64.tar.gz

snapshots:
`;

describe('lockEntries + entryProblems', () => {
  const problems = lockEntries(LOCK)
    .flatMap((e) => entryProblems(e, { nodeVersion: '22.23.4' }))
    .join('\n');

  it('accepts sha512 registry packages and the pinned runtime', () => {
    expect(problems).not.toMatch(/zod|node@runtime/);
  });

  it('rejects tarball, sha1 and git sources', () => {
    expect(problems).toMatch(/evil@1.0.0/);
    expect(problems).toMatch(/old@1.0.0: integrity must be sha512/);
    expect(problems).toMatch(/gitdep/);
  });

  it('rejects a runtime from another host or version', () => {
    const entry = lockEntries(LOCK.replace('https://nodejs.org', 'https://example.test')).find((e) =>
      e.key.startsWith('node@'),
    );
    expect(entryProblems(entry, { nodeVersion: '22.23.4' })[0]).toMatch(/download/);
    expect(entryProblems(entry, { nodeVersion: '24.0.0' })[0]).toMatch(/not the pinned Node/);
  });
});

describe('importerProblems', () => {
  it('flags links that leave the repo', () => {
    expect(importerProblems(LOCK)).toEqual(['packages/a: link outside the repo (../../../c)']);
  });
});

describe('workspaceSettings', () => {
  it('reads cooldown, exotic block and build allow-list', () => {
    const yaml = [
      'allowBuilds:',
      '  esbuild: true',
      '  "evil-pkg": true',
      '',
      'minimumReleaseAge: 1440',
      'minimumReleaseAgeExclude:',
      '  - emdash',
      'blockExoticSubdeps: true',
      '',
    ].join('\n');
    expect(workspaceSettings(yaml)).toEqual({
      minimumReleaseAge: 1440,
      blockExoticSubdeps: true,
      allowBuilds: { esbuild: 'true', 'evil-pkg': 'true' },
      ageExclude: ['emdash'],
    });
  });
});
