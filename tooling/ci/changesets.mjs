/**
 * Changesets Check
 *
 * Every pending changeset names only published packages with a valid bump and a summary; the `fixed` group covers
 * every published package and they share one version; and (with a base ref) a change to a published package since
 * that ref comes with a changeset (`changeset status --since`).
 */

/**
 * External Dependencies
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, publishedPackages, readJson, report, run } from './lib.mjs';

/** Parses one changeset file: `{ bumps: { name: type }, summary }`; throws on a bad header. */
export function parseChangeset(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n?---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error('missing --- front matter');
  const bumps = {};
  for (const line of m[1]
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)) {
    const b = /^["']?([^"':]+)["']?\s*:\s*(\S+)$/.exec(line);
    if (!b) throw new Error(`bad line "${line}"`);
    bumps[b[1]] = b[2];
  }
  return { bumps, summary: m[2].trim() };
}

/** Problems for a set of changesets against the published names. */
export function changesetProblems(files, published) {
  const problems = [];
  for (const [file, text] of Object.entries(files)) {
    let cs;
    try {
      cs = parseChangeset(text);
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      continue;
    }
    if (Object.keys(cs.bumps).length && !cs.summary) problems.push(`${file}: no summary`);
    for (const [name, type] of Object.entries(cs.bumps)) {
      if (!published.includes(name)) problems.push(`${file}: ${name} is not a published package here`);
      if (!['patch', 'minor', 'major'].includes(type)) problems.push(`${file}: ${name} has bump "${type}"`);
    }
  }
  return problems;
}

/** Default base ref: CI's base, else local `main` when it exists. */
function defaultBase(root) {
  if (process.env.CI_BASE_REF) return process.env.CI_BASE_REF;
  const ok = run('git', ['rev-parse', '--verify', '--quiet', 'main'], { cwd: root, allowFail: true }).trim();
  return ok ? 'main' : null;
}

/** True when a published package's version differs from its version at `ref` (a `changeset version` commit). */
function releasedSince(root, ref) {
  return publishedPackages(root).some(({ dir, pkg }) => {
    const rel = relative(root, join(dir, 'package.json')).split(sep).join('/');
    const old = run('git', ['show', `${ref}:${rel}`], { cwd: root, allowFail: true });
    try {
      return JSON.parse(old).version !== pkg.version;
    } catch {
      return false;
    }
  });
}

/** Runs the check for the repo at `root`; `base: false` skips the git comparison. */
export function check({ root = ROOT, base } = {}) {
  const r = report('changesets: valid, fixed group, present for changes');
  const dir = join(root, '.changeset');
  if (!existsSync(join(dir, 'config.json'))) {
    r.errors.push('.changeset/config.json is missing');
    return r;
  }
  const pkgs = publishedPackages(root).map(({ pkg }) => pkg);
  const published = pkgs.map((p) => p.name);
  const files = Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.md') && f !== 'README.md')
      .map((f) => [f, readFileSync(join(dir, f), 'utf8')]),
  );
  r.errors.push(...changesetProblems(files, published));
  const config = readJson(join(dir, 'config.json'));
  const fixed = (config.fixed ?? []).flat();
  for (const name of published) if (!fixed.includes(name)) r.errors.push(`${name} is missing from the fixed group`);
  for (const name of fixed) if (!published.includes(name)) r.errors.push(`fixed group names unknown ${name}`);
  const versions = new Set(pkgs.map((p) => p.version));
  if (versions.size > 1) r.errors.push(`fixed group versions differ: ${[...versions].join(', ')}`);
  const ref =
    base === undefined || base === true ? defaultBase(root) : base === 'false' || base === false ? null : base;
  if (ref && releasedSince(root, ref))
    r.notes.push(`versions changed since ${ref}: a release commit, changesets consumed`);
  else if (ref) {
    try {
      run('pnpm', ['exec', 'changeset', 'status', `--since=${ref}`], { cwd: root, timeout: 60_000 });
      r.notes.push(`changes since ${ref} are covered`);
    } catch (error) {
      r.errors.push(`changed packages since ${ref} need a changeset (pnpm changeset): ${error.message.slice(0, 300)}`);
    }
  } else r.notes.push('no base ref; skipped the since-base comparison');
  r.notes.push(`${Object.keys(files).length} pending changesets, version ${[...versions].join(', ')}`);
  return r;
}

await cli(import.meta.url, check);
