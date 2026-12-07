/**
 * Manifest Sanity
 *
 * Licence, names, peer ranges and the "host packages are peers only" rule for every published package;
 * every other workspace package must be private. Peer ranges must be valid, bounded, and include the tested version.
 */

/**
 * External Dependencies
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, readJson, report } from './lib.mjs';
import { hasUpperBound, parseRange, satisfies } from './semver.mjs';

/** Packages the site provides; a published package lists them as peers only (ARCHITECTURE §3). */
const HOST_PACKAGES = [
  /^astro$/,
  /^emdash$/,
  /^@emdash-cms\//,
  /^react(-dom)?$/,
  /^@cloudflare\/kumo$/,
  /^@dnd-kit\//,
  /^@phosphor-icons\/react$/,
  /^@tanstack\/react-query$/,
];

/** Allowed published names in this repo. */
const PUBLIC_NAME = /^(?:emforms|@emforms\/[a-z][a-z0-9-]*)$/;

/** Reads `catalog:` from pnpm-workspace.yaml as `{ name: version }`. */
export function readCatalog(root = ROOT) {
  const text = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
  const out = {};
  let inside = false;
  for (const line of text.split('\n')) {
    if (/^catalog:\s*$/.test(line)) inside = true;
    else if (inside && /^\S/.test(line)) inside = false;
    else if (inside) {
      const m = /^\s+["']?([^"':]+)["']?:\s*["']?([^"'\s#]+)/.exec(line);
      if (m) out[m[1]] = m[2];
    }
  }
  return out;
}

/** Workspace package dirs (packages/*, playgrounds/*, e2e) relative to `root`. */
function workspaceDirs(root) {
  const dirs = [];
  for (const group of ['packages', 'playgrounds', 'services']) {
    const base = join(root, group);
    if (!existsSync(base)) continue;
    for (const d of readdirSync(base, { withFileTypes: true })) {
      if (d.isDirectory() && existsSync(join(base, d.name, 'package.json'))) dirs.push(join(base, d.name));
    }
  }
  for (const single of ['e2e', 'e2e-pro'])
    if (existsSync(join(root, single, 'package.json'))) dirs.push(join(root, single));
  return dirs;
}

/** Problems with one published manifest: `{ errors, gate }`. */
export function checkPublished(pkg, { catalog = {}, hasLicenceFile = true } = {}) {
  const errors = [];
  const gate = [];
  const name = pkg.name ?? '(no name)';
  if (!PUBLIC_NAME.test(name)) errors.push(`${name}: name must be \`emforms\` or \`@emforms/*\``);
  if (pkg.license !== 'MIT') errors.push(`${name}: license must be MIT (is ${JSON.stringify(pkg.license)})`);
  if (!hasLicenceFile) gate.push(`${name}: no LICENSE file (MIT needs the notice in the tarball)`);
  if (!pkg.repository) gate.push(`${name}: no \`repository\` (npm provenance needs it)`);
  if (!Array.isArray(pkg.files) || !pkg.files.length) errors.push(`${name}: \`files\` must list what ships`);
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    if (HOST_PACKAGES.some((re) => re.test(dep))) errors.push(`${name}: ${dep} must be a peer, not a dependency`);
    const spec = pkg.dependencies[dep];
    if (spec.startsWith('workspace:') && spec !== 'workspace:^') {
      errors.push(`${name}: ${dep} uses ${spec}; internal deps use workspace:^`);
    }
    if (/^(?:file:|link:|git\+|https?:|github:)/.test(spec))
      errors.push(`${name}: ${dep} has a non-registry spec ${spec}`);
  }
  for (const [dep, range] of Object.entries(pkg.peerDependencies ?? {})) {
    if (range.startsWith('workspace:')) continue;
    try {
      parseRange(range);
    } catch (error) {
      errors.push(`${name}: peer ${dep} "${range}" is not a valid range (${error.message})`);
      continue;
    }
    if (!hasUpperBound(range)) errors.push(`${name}: peer ${dep} "${range}" has no upper bound`);
    const tested = catalog[dep];
    if (tested && !satisfies(tested, range))
      errors.push(`${name}: peer ${dep} "${range}" excludes the tested ${tested}`);
  }
  const emdash = pkg.peerDependencies?.emdash;
  if (emdash && (!satisfies('1.4.0', emdash) || satisfies('2.0.0', emdash))) {
    errors.push(`${name}: peer emdash "${emdash}" must be >=1.4.0 <2 (ARCHITECTURE §13)`);
  }
  const shipsAstro = (pkg.files ?? []).some((f) => f.endsWith('.astro'));
  if (shipsAstro && !pkg.peerDependencies?.astro) errors.push(`${name}: ships .astro files but has no astro peer`);
  if (shipsAstro && !(pkg.keywords ?? []).includes('astro-component')) {
    errors.push(`${name}: ships .astro files but lacks the astro-component keyword`);
  }
  return { errors, gate };
}

/** Runs the manifest checks for the repo at `root`. */
export function check({ root = ROOT } = {}) {
  const r = report('manifests: licence, names, peer ranges');
  const catalog = readCatalog(root);
  const rootPkg = readJson(join(root, 'package.json'));
  if (rootPkg.private !== true) r.errors.push('root package.json must be private');
  if (!/^pnpm@\d+\.\d+\.\d+\+sha512\./.test(rootPkg.packageManager ?? '')) {
    r.errors.push('root packageManager must pin pnpm with a sha512 hash');
  }
  const published = [];
  for (const dir of workspaceDirs(root)) {
    const pkg = readJson(join(dir, 'package.json'));
    const where = relative(root, dir).replace(/\\/g, '/');
    if (!where.startsWith('packages/')) {
      if (pkg.private !== true) r.errors.push(`${where}: must be private (only packages/* publish)`);
      continue;
    }
    if (pkg.private === true) continue;
    published.push(pkg.name);
    const hasLicenceFile = readdirSync(dir).some((f) => /^licen[cs]e(\.md|\.txt)?$/i.test(f));
    const res = checkPublished(pkg, { catalog, hasLicenceFile });
    r.errors.push(...res.errors);
    r.gate.push(...res.gate);
  }
  r.notes.push(`published: ${published.join(', ')}`);
  return r;
}

await cli(import.meta.url, check);
