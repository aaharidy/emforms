/**
 * Integration Harness
 *
 * Boots a real EmDash runtime on in-memory SQLite with the emforms plugin, a mail sink plugin and two test-only
 * routes (`test/run` runs an engine use case, `test/cron` fires a cron task). Counts every SQL statement.
 */

/**
 * EmDash / Astro Dependencies
 */
import { definePlugin, type PluginContext, type ResolvedPlugin } from 'emdash';
import { sqlite } from 'emdash/db';
import { createDialect } from 'emdash/db/sqlite';
import { dispatchPluginApiRequest, EmDashRuntime, waitForDeferredTasks } from 'emdash/internal/plugin-test-runtime';

/**
 * Internal Dependencies
 */
import type { EngineDeps } from '@/engine/deps';
import { parseOptions } from '@/options';
import { createPlugin } from '@/plugin/entry';
import { enginePorts } from '@/plugin/ports';
import { resetSettingsCache } from '@/plugin/settings';
import { resetKeyCache } from '@/security';
import { resetRevisionCache } from '@/storage';

/** Kysely dialect type (from EmDash's SQLite adapter). */
type Dialect = ReturnType<typeof createDialect>;

/** Site origin used by every test request. */
export const ORIGIN = 'http://site.example.test';

/** Mails the sink received. */
export interface SentMail {
  /** Recipient. */
  to: string;
  /** Subject. */
  subject: string;
  /** Text body. */
  text: string;
}

/** A booted test site. */
export interface TestSite {
  /** The runtime. */
  runtime: EmDashRuntime;
  /** SQL statements run so far. */
  queries: { count: number };
  /** Mails delivered. */
  mails: SentMail[];
  /** Log lines (message + data JSON) from `ctx.log`. */
  logs: string[];
  /** Calls a plugin route; waits for `after()` work when `settle` is true. */
  call(path: string, init?: RequestInit & { settle?: boolean }): Promise<Response>;
  /** Runs a function with engine deps of a real plugin ctx. */
  run<T>(fn: (deps: EngineDeps, ctx: PluginContext) => Promise<T>): Promise<T>;
  /** Fires one cron task. */
  cron(name: string): Promise<void>;
}

/** Wraps a dialect so every executed statement is counted. */
function countingDialect(inner: Dialect, counter: { count: number }): Dialect {
  return {
    createAdapter: () => inner.createAdapter(),
    createIntrospector: (db) => inner.createIntrospector(db),
    createQueryCompiler: () => inner.createQueryCompiler(),
    /** Driver whose connections count queries. */
    createDriver: () => {
      const driver = inner.createDriver();
      return {
        init: () => driver.init(),
        destroy: () => driver.destroy(),
        beginTransaction: (c, s) => driver.beginTransaction(c, s),
        commitTransaction: (c) => driver.commitTransaction(c),
        rollbackTransaction: (c) => driver.rollbackTransaction(c),
        releaseConnection: (c) => driver.releaseConnection(c),
        /** Counts each query of the connection. */
        acquireConnection: async () => {
          const conn = await driver.acquireConnection();
          return {
            executeQuery: (q) => {
              counter.count += 1;
              return conn.executeQuery(q);
            },
            streamQuery: (q, n) => conn.streamQuery(q, n),
          };
        },
      };
    },
  };
}

/** Mail sink plugin (EmDash `email:deliver` provider). */
function mailSink(mails: SentMail[]): ResolvedPlugin {
  return definePlugin({
    id: 'test-mailsink',
    version: '0.0.1',
    capabilities: ['hooks.email-transport:register'],
    hooks: {
      'email:deliver': {
        exclusive: true,
        /** Records one message. */
        handler: async (event: { message: SentMail }) => {
          mails.push({ to: event.message.to, subject: event.message.subject, text: event.message.text });
        },
      },
    } as never,
  });
}

/** Boots a site (one SQLite db per test file: EmDash caches the db per process). `options` = emforms JSON options. */
export async function bootSite(options: Record<string, unknown> = {}): Promise<TestSite> {
  resetKeyCache();
  resetRevisionCache();
  resetSettingsCache();
  const queries = { count: 0 };
  const mails: SentMail[] = [];
  const logs: string[] = [];
  const plugin = createPlugin(options) as ResolvedPlugin & {
    routes: Record<string, unknown>;
    hooks: Record<string, unknown>;
  };
  const resolved = parseOptions(options);
  let pending: ((ctx: PluginContext) => Promise<unknown>) | null = null;
  plugin.routes['test/run'] = {
    public: true,
    /** Runs the pending function with the real ctx. */
    handler: async (ctx: PluginContext) => {
      const fn = pending;
      pending = null;
      return fn ? { value: await fn(ctx) } : null;
    },
  };
  const runtime = await EmDashRuntime.create({
    config: { database: sqlite({ url: ':memory:' }) } as never,
    plugins: [plugin, mailSink(mails)],
    createDialect: (config: unknown) => countingDialect(createDialect(config as never), queries),
    createStorage: null,
    sandboxEnabled: false,
    sandboxedPluginEntries: [],
    createSandboxRunner: null,
  });
  // Two email providers exist in tests (ours + EmDash's dev console); pick the sink like an admin would.
  (
    runtime as unknown as { _hooks: { setExclusiveSelection(h: string, id: string): void } }
  )._hooks.setExclusiveSelection('email:deliver', 'test-mailsink');
  /** Dispatches one request to a plugin route. */
  const call: TestSite['call'] = async (path, init = {}) => {
    const { settle, ...rest } = init;
    const res = await dispatchPluginApiRequest({
      runtime,
      pluginId: 'emforms',
      path: path.split('?')[0] ?? path,
      request: new Request(`${ORIGIN}/_emdash/api/plugins/emforms/${path}`, rest),
    });
    if (settle) await waitForDeferredTasks();
    return res;
  };
  /** Runs `fn` inside a plugin route so it gets a real ctx. */
  const run: TestSite['run'] = async (fn) => {
    pending = async (ctx) => {
      const log = ctx.log;
      ctx.log = {
        debug: (m: string, d?: unknown) => logs.push(`${m} ${JSON.stringify(d ?? {})}`),
        info: (m: string, d?: unknown) => logs.push(`${m} ${JSON.stringify(d ?? {})}`),
        warn: (m: string, d?: unknown) => logs.push(`${m} ${JSON.stringify(d ?? {})}`),
        error: (m: string, d?: unknown) => logs.push(`${m} ${JSON.stringify(d ?? {})}`),
      } as typeof log;
      const { deps } = await enginePorts(ctx, resolved);
      return fn(deps, ctx);
    };
    const res = await call('test/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const body = (await res.json()) as { data?: { value: unknown }; error?: { message: string } };
    await waitForDeferredTasks();
    if (!res.ok) throw new Error(`test/run failed: ${body.error?.message ?? res.status}`);
    return body.data?.value as never;
  };
  /** Fires one cron task through the plugin's own cron hook. */
  const cron: TestSite['cron'] = async (name) => {
    const hook = plugin.hooks.cron as { handler: (e: { name: string }, ctx: PluginContext) => Promise<void> };
    await run(async (_deps, ctx) => {
      await hook.handler({ name }, ctx);
      return null;
    });
  };
  return { runtime, queries, mails, logs, call, run, cron };
}
