/**
 * Bundle Size Gate
 *
 * Runs `packages/render/dev/size.mjs` (the render lane's budget script: it bundles the client like a site does, and
 * core = the entry plus every chunk it imports statically). Its FAIL lines are budget failures. On top, sizes may not
 * grow past the committed baseline (size-baseline.json) by more than the tolerance; after an intended change run
 * `node tooling/ci/size.mjs --update`.
 */

/**
 * External Dependencies
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, readJson, report } from './lib.mjs';

const BASELINE_FILE = join(ROOT, 'tooling', 'ci', 'size-baseline.json');

/** Parses the budget lines of dev/size.mjs: `{ sizes: { name: bytes }, failed: [line] }`. */
export function parseSizeOutput(text) {
  const sizes = {};
  const failed = [];
  for (const line of text.split('\n')) {
    const m = /^(ok {2}|FAIL) (.+?): ([\d.]+) KB gz \(budget (\d+) KB\)/.exec(line.trim());
    if (!m) continue;
    const name = m[2].replace(/ \(all core chunks\)$/, '');
    sizes[name] = Math.round(Number(m[3]) * 1024);
    if (m[1] === 'FAIL') failed.push(line.trim());
  }
  return { sizes, failed };
}

/** Growth past the baseline: `[message]`. Sizes are rounded to 10 B by the KB output, so the tolerance covers it. */
export function baselineProblems(sizes, { baseline = {}, tolerance = { bytes: 64, ratio: 0.01 } }) {
  const out = [];
  for (const [name, size] of Object.entries(sizes)) {
    const base = baseline[name];
    if (base !== undefined && size > base + Math.max(tolerance.bytes, Math.round(base * tolerance.ratio))) {
      out.push(`${name}: grew from ${base} B to ${size} B (baseline); fix it or run size.mjs --update`);
    }
  }
  return out;
}

/** Runs the gate; `update` rewrites the baseline. */
export function check({ root = ROOT, update = false } = {}) {
  const r = report('size: client runtime and theme budgets (render dev/size.mjs) + baseline');
  const res = spawnSync(process.execPath, ['dev/size.mjs'], {
    cwd: join(root, 'packages', 'render'),
    encoding: 'utf8',
    timeout: 120_000,
  });
  const { sizes, failed } = parseSizeOutput(res.stdout ?? '');
  if (!Object.keys(sizes).length) throw new Error(`dev/size.mjs printed no sizes: ${String(res.stderr).slice(0, 300)}`);
  r.errors.push(...failed);
  if (res.status !== 0 && !failed.length) r.errors.push(`dev/size.mjs exited ${res.status}`);
  const config = readJson(BASELINE_FILE);
  if (update) {
    config.baseline = sizes;
    writeFileSync(BASELINE_FILE, `${JSON.stringify(config, null, 2)}\n`);
    r.notes.push('baseline updated');
  }
  r.errors.push(...baselineProblems(sizes, config));
  for (const [name, size] of Object.entries(sizes)) r.notes.push(`${name}: ${(size / 1024).toFixed(2)} KB gz`);
  return r;
}

await cli(import.meta.url, check);
