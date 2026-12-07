/**
 * Deliver One Integration Target
 *
 * Module lookup → add-on gate → connection + vault → rate limit → Pro mapping/conditions → module `deliver()` with a
 * timed `io.http`. Results, never throws. A permanent failure marks the connection `error`. A refused key marks it
 * `reconnect` and pauses the delivery until the connection is fixed (no provider call while it waits).
 */

/**
 * Internal Dependencies
 */
import type { ConnectionDoc } from '@emforms/schema';
import type { AddonDefinition, AddonHttp, Conn, DeliveryJob, DeliveryResult, IntegrationIO } from '@emforms/sdk';
import type { DeliveryOutcome } from '@/engine/deps';
import { PAUSE_MS } from '@/engine/outbox/budget';
import type { Logger } from '@/engine/ports';
import type { AddonRun } from '@/registry';
import type { ConnectionsRepo } from '@/integrations/connections/repo';
import { asksReconnect, MAX_INTEGRATION_TIMEOUT_MS } from '@emforms/sdk';
import type { Vault } from '@/integrations/vault';
import { VaultError } from '@/integrations/vault';
import type { Catalog, CatalogEntry } from './catalog';
import { type RateKv, takeRate } from './rate-limit';

/** What the runner needs from the core. */
export interface RunnerPorts {
  /** Registered integrations and mappers. */
  catalog: Catalog;
  /** Connection docs. */
  connections: ConnectionsRepo;
  /** Opens the vault (lazy: only connections with secrets need it). */
  openVault(): Promise<Vault>;
  /** KV for rate limits. */
  kv: RateKv;
  /** Core `ctx.http`, or null without `network:request`. */
  http: AddonHttp | null;
  /** Logger (ids only). */
  log: Logger;
  /** Time. */
  now(): number;
  /** Runs add-on code through the on/off + licence gate. */
  gate<T>(addon: AddonDefinition, feature: string, fn: () => Promise<T> | T): Promise<AddonRun<T>>;
  /** Makes deliveries paused for a fixed connection due now; returns how many (absent in unit tests). */
  requeue?(connectionId: string): Promise<number>;
}

/** A failure with a code. */
function fail(code: string, message: string, retry: boolean, retryAfterMs?: number): DeliveryResult {
  return { ok: false, retry, code, message, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) };
}

/** A pause: waits without using an attempt; `waitFor` = due again once this connection is fixed. */
function pause(code: string, message: string, waitFor?: string): DeliveryOutcome {
  return {
    ok: false,
    retry: true,
    code,
    message,
    retryAfterMs: PAUSE_MS,
    paused: true,
    ...(waitFor ? { waitFor } : {}),
  };
}

/** True when the connection waits for a new key from the admin (a provider refused it, not a vault problem). */
export function waitsForKey(doc: Pick<ConnectionDoc, 'status' | 'lastError'>): boolean {
  return doc.status === 'reconnect' && doc.lastError !== null && !doc.lastError.code.startsWith('VAULT_');
}

/** `io.http` with the module's timeout on every call. */
function timedHttp(http: AddonHttp, timeoutMs: number): AddonHttp {
  return {
    /** Adds a timeout signal (kept with the caller's own signal). */
    fetch(url, init = {}) {
      const timeout = AbortSignal.timeout(timeoutMs);
      return http.fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
    },
  };
}

/** Module I/O with a prefixed logger. */
export function moduleIo(ports: RunnerPorts, entry: CatalogEntry, http: AddonHttp): IntegrationIO {
  const tag = `[${entry.def.id}]`;
  const ms = Math.min(entry.def.timeoutMs ?? 10_000, MAX_INTEGRATION_TIMEOUT_MS);
  return {
    http: timedHttp(http, ms),
    log: {
      debug: () => undefined,
      info: (m, d) => ports.log.info(`${tag} ${m}`, d),
      warn: (m, d) => ports.log.warn(`${tag} ${m}`, d),
      error: (m, d) => ports.log.error(`${tag} ${m}`, d),
    },
  };
}

/** Opens a connection doc into a `Conn`; vault errors mark it `reconnect`. */
export async function openConnection(
  ports: RunnerPorts,
  id: string,
  doc: ConnectionDoc,
): Promise<{ ok: true; conn: Conn } | { ok: false; result: DeliveryOutcome }> {
  try {
    const secrets = await (await ports.openVault()).open(id, doc.secrets);
    return { ok: true, conn: { id, config: doc.config, secrets } };
  } catch (error) {
    if (!(error instanceof VaultError)) throw error;
    if (error.code === 'VAULT_KEY_REPLACED' || error.code === 'VAULT_SECRET_MISMATCH') {
      await markStatus(ports, id, 'reconnect', { code: error.code, message: 'Enter the secret again' });
    }
    return { ok: false, result: pause(error.code, 'Saved secret is not available; deliveries are paused', id) };
  }
}

/** Sets a connection's status when it changed (CAS; a lost race is fine). DB: 1–2. */
export async function markStatus(
  ports: RunnerPorts,
  id: string,
  status: ConnectionDoc['status'],
  lastError: ConnectionDoc['lastError'],
): Promise<void> {
  const hit = await ports.connections.getVersioned(id);
  if (!hit || (hit.doc.status === status && hit.doc.lastError?.code === lastError?.code)) return;
  const doc: ConnectionDoc = { ...hit.doc, status, lastError, updatedAt: new Date(ports.now()).toISOString() };
  await ports.connections.save(id, doc, hit.revision);
}

/** Applies Pro mapping and conditions when a mapper is registered; null = skip this send. */
async function mapJob(ports: RunnerPorts, job: DeliveryJob): Promise<DeliveryJob | null> {
  const hit = ports.catalog.mappers[0];
  if (!hit || (!job.use.mapping && !job.use.when)) return job;
  const run = await ports.gate(hit.addon, 'mapping', () => {
    const { when, mapping } = job.use;
    if (when && hit.mapper.matches && !hit.mapper.matches(when, job.answers)) return null;
    return mapping ? { ...job, mapped: hit.mapper.map(mapping, job.answers, job.labels) } : job;
  });
  return run.ran ? run.value : job;
}

/** Delivers one job once. `record` = a real delivery: update connection health, pause on a refused key. */
export async function deliverOnce(ports: RunnerPorts, job: DeliveryJob, record: boolean): Promise<DeliveryOutcome> {
  const entry = ports.catalog.byId.get(job.use.integration);
  const action = entry?.def.actions[job.use.action];
  if (!entry || !action) return fail('INTEGRATION_NOT_FOUND', 'This integration is not installed', false);
  if (!ports.http) return fail('NO_NETWORK', 'Outbound requests are not allowed on this site', false);
  let conn: Conn = { id: '', config: {}, secrets: {} };
  let status: ConnectionDoc['status'] | null = null;
  if (entry.def.auth.type !== 'none') {
    const id = job.use.connectionId;
    const doc = id ? await ports.connections.get(id) : null;
    if (!id || !doc || doc.integration !== entry.def.id) {
      return fail('CONNECTION_INVALID', 'The connection was deleted or does not match', false);
    }
    if (record && waitsForKey(doc)) {
      return pause(doc.lastError?.code ?? 'CONNECTION_RECONNECT', 'Waiting for the connection to be fixed', id);
    }
    const opened = await openConnection(ports, id, doc);
    if (!opened.ok) return opened.result;
    conn = opened.conn;
    status = doc.status;
    const rate = await takeRate(ports.kv, id, entry.def.rateLimit, ports.now());
    if (!rate.ok) return fail('RATE_LIMITED', 'Waiting for the rate limit', true, rate.waitMs);
  }
  const mapped = await mapJob(ports, job);
  if (!mapped) return { ok: true, ref: 'Skipped: condition not met' };
  const io = moduleIo(ports, entry, ports.http);
  let result: DeliveryResult;
  if (entry.addon) {
    const run = await ports.gate(entry.addon, `integration:${entry.def.id}`, () => action.deliver(mapped, conn, io));
    if (!run.ran) return pause(run.code, 'The add-on is turned off; deliveries are paused');
    result = run.value;
  } else {
    result = await action.deliver(mapped, conn, io);
  }
  if (!record || !conn.id) return result;
  if (!result.ok && !result.retry) {
    const reconnect = asksReconnect(result);
    await markStatus(ports, conn.id, reconnect ? 'reconnect' : 'error', { code: result.code, message: result.message });
    if (reconnect) return pause(result.code, result.message, conn.id);
  } else if (result.ok && status !== 'ok') await markStatus(ports, conn.id, 'ok', null);
  return result;
}
