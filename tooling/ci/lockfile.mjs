/**
 * Lockfile Supply-Chain Policy
 *
 * pnpm-lock.yaml: every package comes from the registry with a sha512 integrity (no git, tarball-URL or directory
 * sources); workspace links stay inside the repo; the only binary download is the pinned Node runtime from nodejs.org.
 * pnpm-workspace.yaml: release-age cooldown, exotic subdeps blocked, install scripts only for the allowed list.
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, readJson, report } from './lib.mjs';

/** Packages allowed to run install scripts (BACKEND_STANDARDS; security review). */
export const ALLOWED_BUILDS = ['esbuild', 'sharp', 'workerd', 'better-sqlite3', '@biomejs/biome'];

/** Packages exempt from the release-age cooldown. */
export const ALLOWED_AGE_EXCLUDE = ['emdash', '@emdash-cms/*', 'create-emdash'];

/** Splits the `packages:` section into `{ key, lines }` entries. */
export function lockEntries(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('packages:');
  if (start < 0) return [];
  const entries = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^\S/.test(line)) break;
    const head = /^ {2}'?([^\s'][^']*?)'?:\s*$/.exec(line);
    if (head) entries.push({ key: head[1], lines: [] });
    else if (entries.length && line.trim()) entries.at(-1).lines.push(line);
  }
  return entries;
}

/** Policy problems for one lockfile package entry. */
export function entryProblems({ key, lines }, { nodeVersion } = {}) {
  const res = lines.find((l) => /^ {4}resolution:/.test(l)) ?? '';
  const inline = /^ {4}resolution:\s*\{(.*)\}\s*$/.exec(res);
  if (/@(?:git\+|https?:|file:|github:|link:)/.test(key)) return [`${key}: non-registry source`];
  if (inline) {
    const body = inline[1];
    if (/\b(?:tarball|type|directory|commit|repo):/.test(body))
      return [`${key}: resolution is not a registry integrity (${body.trim()})`];
    if (!/^\s*integrity:\s*sha512-[A-Za-z0-9+/=]+\s*$/.test(body)) return [`${key}: integrity must be sha512 only`];
    return [];
  }
  if (key.startsWith('node@runtime:')) {
    const version = key.slice('node@runtime:'.length);
    const problems = [];
    if (nodeVersion && version !== nodeVersion) problems.push(`${key}: runtime is not the pinned Node ${nodeVersion}`);
    for (const l of lines.filter((x) => /^\s+url:/.test(x))) {
      const url = l.trim().slice(4).trim();
      const hosts = ['https://nodejs.org', 'https://unofficial-builds.nodejs.org'];
      const ok = hosts.some((h) => url.startsWith(`${h}/download/release/v${version}/`));
      if (!ok) problems.push(`${key}: download ${url}`);
    }
    if (!lines.some((x) => /integrity: sha(256|512)-/.test(x))) problems.push(`${key}: runtime without integrity`);
    return problems;
  }
  return [`${key}: no inline integrity resolution`];
}

/** Importer `link:`/`file:` versions that point outside the repo or to files. */
export function importerProblems(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('importers:');
  const problems = [];
  let importer = '.';
  for (let i = start + 1; start >= 0 && i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^\S/.test(line)) break;
    const head = /^ {2}'?([^\s'][^']*?)'?:\s*$/.exec(line);
    if (head) importer = head[1];
    const v = /^\s+version:\s*(link|file):(.+)$/.exec(line);
    if (!v) continue;
    if (v[1] === 'file') problems.push(`${importer}: file: dependency ${v[2]}`);
    const target = posix.normalize(posix.join(importer, v[2].trim()));
    if (target.startsWith('..')) problems.push(`${importer}: link outside the repo (${v[2].trim()})`);
  }
  return problems;
}

/** Reads the scalar/list settings the policy needs from pnpm-workspace.yaml. */
export function workspaceSettings(text) {
  const scalar = (k) => new RegExp(`^${k}:\\s*(\\S+)`, 'm').exec(text)?.[1];
  const block = (k) => {
    const m = new RegExp(`^${k}:\\s*\\n((?:[ \\t]+.*\\n?)*)`, 'm').exec(text);
    return (m?.[1] ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
  };
  const builds = Object.fromEntries(
    block('allowBuilds').map((l) => {
      const [k, v] = l.split(/:\s*/);
      return [k.replace(/["']/g, ''), v];
    }),
  );
  return {
    minimumReleaseAge: Number(scalar('minimumReleaseAge') ?? 0),
    blockExoticSubdeps: scalar('blockExoticSubdeps') === 'true',
    allowBuilds: builds,
    ageExclude: block('minimumReleaseAgeExclude').map((l) => l.replace(/^-\s*/, '').replace(/["']/g, '')),
  };
}

/** Runs the policy over the repo at `root`. */
export function check({ root = ROOT } = {}) {
  const r = report('lockfile: supply-chain policy');
  const lock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
  if (!/^lockfileVersion: '9\.0'/m.test(lock)) r.errors.push('lockfileVersion must be 9.0');
  const nodeVersion = readJson(join(root, 'package.json')).devEngines?.runtime?.version;
  const entries = lockEntries(lock);
  for (const e of entries) r.errors.push(...entryProblems(e, { nodeVersion }));
  r.errors.push(...importerProblems(lock));
  const ws = workspaceSettings(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8'));
  if (ws.minimumReleaseAge < 1440) r.errors.push(`minimumReleaseAge is ${ws.minimumReleaseAge}; needs >= 1440 (1 day)`);
  if (!ws.blockExoticSubdeps) r.errors.push('blockExoticSubdeps must be true');
  for (const [name, on] of Object.entries(ws.allowBuilds)) {
    if (on === 'true' && !ALLOWED_BUILDS.includes(name))
      r.errors.push(`allowBuilds: ${name} is not on the allowed list`);
  }
  for (const name of ws.ageExclude) {
    if (!ALLOWED_AGE_EXCLUDE.includes(name)) r.errors.push(`minimumReleaseAgeExclude: ${name} is not allowed`);
  }
  r.notes.push(`${entries.length} lockfile packages checked`);
  return r;
}

await cli(import.meta.url, check);
