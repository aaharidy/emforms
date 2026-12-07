/**
 * Dependency Audit Gate
 *
 * Runs `pnpm audit --json` and fails on any advisory at or above `--level` (default moderate) that is not on
 * audit-allowlist.json. An allowed advisory must only reach us through its listed upstream packages, and the entry
 * must not be expired. `--input <file>` reads a saved audit JSON instead of calling the registry.
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, readJson, report, run } from './lib.mjs';

/** Severity order. */
const LEVELS = ['info', 'low', 'moderate', 'high', 'critical'];

/** Default allow-list path for a repo root. */
const allowlistPath = (root) => join(root, 'tooling', 'ci', 'audit-allowlist.json');

/** True when `name` matches a `via` pattern (`@scope/*` or exact). */
function matchesVia(name, pattern) {
  return pattern.endsWith('/*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
}

/** True when the dependency path (`importer>a>b>module`) passes through one of `via`. */
export function pathAllowed(path, via) {
  const hops = path.split('>').slice(1, -1);
  return hops.some((hop) => via.some((p) => matchesVia(hop, p)));
}

/** Compares an audit result with the allow-list; returns `{ errors, warnings, notes }`. */
export function evaluate(audit, allowlist, { level = 'moderate', today = new Date().toISOString().slice(0, 10) } = {}) {
  const min = LEVELS.indexOf(level);
  const errors = [];
  const warnings = [];
  const notes = [];
  const entries = allowlist.advisories ?? [];
  const seen = new Set();
  for (const entry of entries) {
    if (!entry.reason || !entry.expires || !Array.isArray(entry.via) || !entry.via.length) {
      errors.push(`allow-list ${entry.id}: needs reason, expires and via`);
    } else if (entry.expires < today) errors.push(`allow-list ${entry.id}: expired on ${entry.expires}; re-check it`);
  }
  for (const adv of Object.values(audit.advisories ?? {})) {
    const id = adv.github_advisory_id ?? String(adv.id);
    const sev = LEVELS.indexOf(adv.severity);
    const label = `${id} ${adv.module_name} ${adv.vulnerable_versions} (${adv.severity})`;
    if (sev < min) {
      notes.push(`below gate: ${label}`);
      continue;
    }
    const entry = entries.find((e) => e.id === id && e.module === adv.module_name);
    if (!entry) {
      errors.push(`${label}: not on the allow-list; ${adv.url ?? ''}`.trim());
      continue;
    }
    seen.add(entry.id);
    for (const f of adv.findings ?? []) {
      if (entry.versions && !entry.versions.includes(f.version)) {
        errors.push(`${label}: version ${f.version} is not the accepted ${entry.versions.join(', ')}`);
      }
      const bad = (f.paths ?? []).filter((p) => !pathAllowed(p, entry.via));
      for (const p of bad.slice(0, 5)) errors.push(`${label}: reaches us outside the accepted upstreams: ${p}`);
    }
    notes.push(`allowed: ${label} until ${entry.expires}`);
  }
  for (const entry of entries)
    if (!seen.has(entry.id)) warnings.push(`allow-list ${entry.id} no longer reported; remove it`);
  return { errors, warnings, notes };
}

/** Runs the gate for the repo at `root`. */
export function check({ root = ROOT, input, level = 'moderate', allowlist } = {}) {
  const r = report(`audit: pnpm audit (>= ${level}) against the allow-list`);
  const audit = input
    ? JSON.parse(readFileSync(input, 'utf8'))
    : JSON.parse(run('pnpm', ['audit', '--json'], { cwd: root, allowFail: true, timeout: 120_000 }) || '{}');
  if (audit.error) throw new Error(`pnpm audit: ${audit.error.message ?? JSON.stringify(audit.error)}`);
  const res = evaluate(audit, readJson(allowlist ?? allowlistPath(root)), { level });
  r.errors.push(...res.errors);
  r.warnings.push(...res.warnings);
  r.notes.push(...res.notes, `${audit.metadata?.totalDependencies ?? '?'} dependencies audited`);
  return r;
}

await cli(import.meta.url, check);
