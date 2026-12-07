/**
 * Run All CI Checks (`pnpm ci:check`)
 *
 * Runs every check in tooling/ci in order and prints one summary. Needs `pnpm build` first (seam grep reads dist/).
 * `--release` (or EMFORMS_CI_MODE=release) turns release gates into failures. `--skip a,b` / `--only a,b` by id.
 */

/**
 * Internal Dependencies
 */
import { check as audit } from './audit.mjs';
import { check as changesets } from './changesets.mjs';
import { parseArgs, printReport } from './lib.mjs';
import { check as listenHosts } from './listen-hosts.mjs';
import { check as lockfile } from './lockfile.mjs';
import { check as manifests } from './manifests.mjs';
import { check as noProImports } from './no-pro-imports.mjs';
import { check as seam } from './seam-grep.mjs';
import { check as size } from './size.mjs';

/** Check ids in run order. */
const CHECKS = {
  'no-pro-imports': noProImports,
  'listen-hosts': listenHosts,
  manifests,
  lockfile,
  changesets,
  seam,
  size,
  audit,
};

const args = parseArgs();
const release = Boolean(args.release) || process.env.EMFORMS_CI_MODE === 'release';
const list = (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()) : []);
const only = list(args.only);
const skip = list(args.skip);
const results = [];
for (const [id, check] of Object.entries(CHECKS)) {
  if ((only.length && !only.includes(id)) || skip.includes(id)) continue;
  const started = Date.now();
  let code;
  try {
    code = printReport(await check({ release, base: args.base }), { release });
  } catch (error) {
    process.stdout.write(`FAIL ${id}\n  error: ${error.message}\n`);
    code = 1;
  }
  results.push({ id, code, ms: Date.now() - started });
}
process.stdout.write(`\n${release ? 'release' : 'pr'} mode summary:\n`);
for (const { id, code, ms } of results) process.stdout.write(`  ${code ? 'FAIL' : 'ok  '} ${id} (${ms} ms)\n`);
process.exitCode = results.some((r) => r.code) ? 1 : 0;
