/**
 * E2E Runner (CI and local)
 *
 * Starts one playground (dev or production build), waits for it, runs Playwright with the CI config, then stops the
 * server tree. Same command in CI and on a laptop:
 *   node tooling/ci/e2e-run.mjs --target node|cloudflare --mode dev|prod [--browsers chromium,firefox,webkit]
 *   [--reset] [--grep <pattern>] [--wait 180] [--port 6700]
 * `--port` moves the playground (and the echo server to port + 1) off the default ports, for a laptop that already
 * runs them.
 * Needs `pnpm build` first. Node dev also starts the webhook echo server and the net shim (ARCHITECTURE §13).
 */

/**
 * External Dependencies
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Internal Dependencies
 */
import { ROOT, parseArgs } from './lib.mjs';

const TARGETS = {
  node: { filter: '@emforms/playground-node', dir: 'playgrounds/node', port: 4500, urlEnv: 'EMFORMS_NODE_URL' },
  cloudflare: {
    filter: '@emforms/playground-cloudflare',
    dir: 'playgrounds/cloudflare',
    port: 4510,
    urlEnv: 'EMFORMS_CF_URL',
  },
};
const WIN = process.platform === 'win32';

/** Runs a pnpm command in the foreground with a timeout; throws on failure. */
function pnpm(args, { env = process.env, timeout = 600_000 } = {}) {
  const res = spawnSync('pnpm', args, { cwd: ROOT, env, stdio: 'inherit', timeout, shell: WIN });
  if (res.status !== 0) throw new Error(`pnpm ${args.join(' ')} failed (${res.status ?? res.signal})`);
}

/** Starts a long-running child in its own process group. */
function start(cmd, args, env) {
  return spawn(cmd, args, { cwd: ROOT, env, stdio: 'inherit', shell: WIN, detached: !WIN });
}

/** Stops a child and everything it started (wrangler leaves workerd behind otherwise). */
function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (WIN) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  }
}

/** Polls `url` until it answers (any status below 500) or `seconds` pass. */
export async function waitFor(url, seconds) {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: 'manual' });
      if (res.status < 500) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${url} did not answer within ${seconds} s`);
}

/** pnpm arguments that start the playground on `port` (the package scripts when the port is the default). */
export function serverArgs(target, name, mode, port) {
  if (port === target.port) return ['--filter', target.filter, 'run', mode === 'dev' ? 'dev' : 'start'];
  const exec = ['--filter', target.filter, 'exec'];
  if (mode === 'dev') return [...exec, 'astro', 'dev', '--port', String(port), '--host', '127.0.0.1'];
  if (name === 'cloudflare')
    return [...exec, 'wrangler', 'dev', '--port', String(port), '--ip', '127.0.0.1', '--test-scheduled'];
  return [...exec, 'node', '--env-file=.env', './dist/server/entry.mjs'];
}

/** Runs one e2e job; returns the Playwright exit code. */
async function main() {
  const args = parseArgs();
  const name = args.target ?? 'node';
  const target = TARGETS[name];
  const mode = args.mode === 'prod' ? 'prod' : 'dev';
  if (!target) throw new Error('--target must be node or cloudflare');
  const port = Number(args.port ?? target.port);
  const url = `http://127.0.0.1:${port}`;
  const echoPort = process.env.ECHO_PORT ?? (port === target.port ? '5020' : String(port + 1));
  const browsers = typeof args.browsers === 'string' ? args.browsers : 'chromium';
  const env = {
    ...process.env,
    ASTRO_DEV_BACKGROUND: '1',
    ASTRO_TELEMETRY_DISABLED: '1',
    WRANGLER_SEND_METRICS: 'false',
    ECHO_PORT: echoPort,
    EMDASH_SITE_URL: url,
    PORT: String(port),
    HOST: '127.0.0.1',
  };
  if (!existsSync(join(ROOT, target.dir, '.env'))) pnpm(['--filter', target.filter, 'run', 'secret']);
  if (args.reset) pnpm(['--filter', target.filter, 'run', 'reset']);
  if (mode === 'prod') pnpm(['--filter', target.filter, 'run', 'build'], { env });
  const children = [];
  try {
    const serverEnv = { ...env };
    if (args.target !== 'cloudflare' && mode === 'dev') {
      children.push(start('node', ['e2e/integrations/echo-server.mjs'], env));
      const shim = pathToFileURL(join(ROOT, 'e2e/integrations/net-shim.mjs')).href;
      serverEnv.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --import=${shim}`.trim();
    }
    children.push(start('pnpm', serverArgs(target, name, mode, port), serverEnv));
    await waitFor(url, Number(args.wait ?? 180));
    const pwEnv = {
      ...process.env,
      ECHO_PORT: echoPort,
      [target.urlEnv]: url,
      EMFORMS_E2E_TARGET: name,
      EMFORMS_E2E_BROWSERS: browsers,
      ...(mode === 'prod' ? { EMFORMS_E2E_PROD: '1' } : {}),
    };
    const pwArgs = ['--filter', '@emforms/e2e', 'exec', 'playwright', 'test', '-c', 'playwright.ci.config.ts'];
    if (typeof args.grep === 'string') pwArgs.push('--grep', args.grep);
    const res = spawnSync('pnpm', pwArgs, { cwd: ROOT, env: pwEnv, stdio: 'inherit', timeout: 1_200_000, shell: WIN });
    return res.status ?? 1;
  } finally {
    for (const c of children.reverse()) stop(c);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    },
  );
}
