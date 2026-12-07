/**
 * Connections Service
 *
 * Add, replace (re-enter after a vault reset), rename, verify and delete connections. Secrets go straight into the
 * vault and never come back out. Verify runs on every save that changes a secret.
 */

/**
 * External Dependencies
 */
import { ulid } from 'ulidx';

/**
 * Internal Dependencies
 */
import { type ConnectionDoc, DOC_ID_PREFIX } from '@emforms/schema';
import { asksReconnect, type CheckView, type ConnectionView, type CreateConnectionView } from '@emforms/sdk';
import { DomainError } from '@/engine/errors';
import type { CatalogEntry, RunnerPorts } from '@/integrations/runner';
import { VaultError } from '@/integrations/vault';
import { checkView, runTest, runVerify, savedTestAt } from './checks';
import { addGenerated, cleanFields, hintsOf } from './fields';
import { toView } from './views';

/** The integration or connection does not exist. */
export class IntegrationNotFoundError extends DomainError {
  readonly code = 'INTEGRATION_NOT_FOUND';
  readonly status = 404;
}

/** The connection does not exist. */
export class ConnectionNotFoundError extends DomainError {
  readonly code = 'CONNECTION_NOT_FOUND';
  readonly status = 404;
}

/** Another admin changed the connection at the same time. */
export class ConnectionConflictError extends DomainError {
  readonly code = 'CONNECTION_CONFLICT';
  readonly status = 409;
}

/** Input of create. */
export interface CreateConnectionInput {
  /** Integration id. */
  integration: string;
  /** Admin label. */
  label: string;
  /** Secret values by key. */
  secrets: Record<string, unknown>;
  /** Config values by key. */
  config: Record<string, unknown>;
}

/** Input of update. */
export interface UpdateConnectionInput {
  /** Connection id. */
  id: string;
  /** New label. */
  label?: string | undefined;
  /** New secret values (replace); missing keys keep their saved value when it can still be opened. */
  secrets?: Record<string, unknown> | undefined;
  /** New config values. */
  config?: Record<string, unknown> | undefined;
}

/** Finds a registered integration. */
function entryOf(ports: RunnerPorts, id: string): CatalogEntry {
  const entry = ports.catalog.byId.get(id);
  if (!entry) throw new IntegrationNotFoundError('This integration is not installed.');
  return entry;
}

/** Short safe label. */
function label(text: string, fallback: string): string {
  return (text.trim() || fallback).slice(0, 80);
}

/** Sends deliveries paused for a now-working connection at the next cron run; never fails the save. DB: ≤ 42. */
async function requeueFixed(ports: RunnerPorts, id: string): Promise<void> {
  try {
    const queued = (await ports.requeue?.(id)) ?? 0;
    if (queued) ports.log.info('paused deliveries queued', { code: 'DELIVERIES_REQUEUED', connectionId: id, queued });
  } catch {
    ports.log.warn('paused deliveries not queued', { code: 'REQUEUE_FAILED', connectionId: id });
  }
}

/** Adds a connection after a successful verify. DB: 1 write (+ vault on first use). */
export async function createConnection(
  ports: RunnerPorts,
  input: CreateConnectionInput,
): Promise<CreateConnectionView> {
  const entry = entryOf(ports, input.integration);
  if (entry.addon) {
    const run = await ports.gate(entry.addon, `integration:${entry.def.id}`, () => true);
    if (!run.ran) {
      const message = 'Renew your licence to add this connection.';
      return { ok: false, code: run.code, message, field: null, ...(run.details ? { details: run.details } : {}) };
    }
  }
  const clean = cleanFields(entry.def, input.secrets, input.config);
  if (!clean.ok) return { ok: false, code: clean.code, message: clean.message, field: clean.field };
  const id = `${DOC_ID_PREFIX.connection}${ulid(ports.now())}`;
  const generated = addGenerated(entry.def, clean.secrets);
  const check = await runVerify(ports, entry, { id, config: clean.config, secrets: clean.secrets });
  if (!check.ok)
    return {
      ok: false,
      code: check.code ?? 'VERIFY_FAILED',
      message: check.error,
      field: entry.def.auth.type === 'url' ? 'url' : null,
    };
  const now = new Date(ports.now()).toISOString();
  const vault = await ports.openVault();
  const doc: ConnectionDoc = {
    integration: entry.def.id,
    label: label(input.label, entry.def.label),
    config: clean.config,
    secrets: await vault.seal(id, clean.secrets),
    secretHints: hintsOf(clean.secrets),
    status: 'ok',
    account: check.account.slice(0, 120),
    lastTestAt: savedTestAt(entry, now),
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  if (!(await ports.connections.save(id, doc, null))) throw new ConnectionConflictError('Try again.');
  ports.log.info('connection added', { code: 'CONNECTION_ADDED', connectionId: id });
  return { ok: true, connection: toView(id, doc, [], true), generated };
}

/** Renames or replaces secrets (always allowed, also on a lapsed licence). DB: 2 (+ verify). */
export async function updateConnection(
  ports: RunnerPorts,
  input: UpdateConnectionInput,
): Promise<CreateConnectionView> {
  const hit = await ports.connections.getVersioned(input.id);
  if (!hit) throw new ConnectionNotFoundError('This connection was deleted.');
  const entry = entryOf(ports, hit.doc.integration);
  const now = new Date(ports.now()).toISOString();
  let doc: ConnectionDoc = { ...hit.doc, updatedAt: now };
  if (input.label !== undefined) doc.label = label(input.label, doc.label);
  let generated: Record<string, string> = {};
  if (input.secrets || input.config) {
    let existing: Record<string, string> = {};
    try {
      existing = await (await ports.openVault()).open(input.id, hit.doc.secrets);
    } catch (error) {
      if (!(error instanceof VaultError)) throw error;
    }
    const clean = cleanFields(entry.def, input.secrets ?? {}, input.config ?? hit.doc.config, existing);
    if (!clean.ok) return { ok: false, code: clean.code, message: clean.message, field: clean.field };
    if (existing.signingSecret) clean.secrets.signingSecret = existing.signingSecret;
    generated = addGenerated(entry.def, clean.secrets);
    const check = await runVerify(ports, entry, { id: input.id, config: clean.config, secrets: clean.secrets });
    if (!check.ok) return { ok: false, code: check.code ?? 'VERIFY_FAILED', message: check.error, field: null };
    const vault = await ports.openVault();
    doc = {
      ...doc,
      config: clean.config,
      secrets: await vault.seal(input.id, clean.secrets),
      secretHints: hintsOf(clean.secrets),
      status: 'ok',
      account: check.account.slice(0, 120),
      lastTestAt: savedTestAt(entry, now),
      lastError: null,
    };
  }
  if (!(await ports.connections.save(input.id, doc, hit.revision)))
    throw new ConnectionConflictError('Someone else changed this connection. Reload and try again.');
  if (input.secrets || input.config) await requeueFixed(ports, input.id);
  return { ok: true, connection: toView(input.id, doc, [], true), generated };
}

/** Runs verify on a saved connection and records the result. DB: 2–3. */
export async function verifyConnection(ports: RunnerPorts, id: string): Promise<CheckView> {
  const hit = await ports.connections.getVersioned(id);
  if (!hit) throw new ConnectionNotFoundError('This connection was deleted.');
  const entry = entryOf(ports, hit.doc.integration);
  let secrets: Record<string, string>;
  try {
    secrets = await (await ports.openVault()).open(id, hit.doc.secrets);
  } catch (error) {
    if (!(error instanceof VaultError)) throw error;
    const lastError = { code: error.code, message: 'Enter the secret again' };
    await ports.connections.save(id, { ...hit.doc, status: 'reconnect', lastError }, hit.revision);
    return { ok: false, code: error.code, message: error.message };
  }
  const check = await runTest(ports, entry, { id, config: hit.doc.config, secrets });
  const now = new Date(ports.now()).toISOString();
  const doc: ConnectionDoc = check.ok
    ? { ...hit.doc, status: 'ok', account: check.account.slice(0, 120), lastError: null, lastTestAt: now }
    : {
        ...hit.doc,
        status: asksReconnect(check) ? 'reconnect' : 'error',
        lastError: { code: check.code ?? 'VERIFY_FAILED', message: check.error.slice(0, 200) },
        lastTestAt: now,
      };
  const saved = await ports.connections.save(id, { ...doc, updatedAt: now }, hit.revision);
  if (saved && check.ok) await requeueFixed(ports, id);
  return checkView(check);
}

/** Deletes a connection; uses on forms stay and fail with `CONNECTION_INVALID` until changed. DB: 1. */
export async function deleteConnection(ports: RunnerPorts, id: string): Promise<{ deleted: boolean }> {
  const deleted = await ports.connections.delete(id);
  if (deleted) ports.log.info('connection deleted', { code: 'CONNECTION_DELETED', connectionId: id });
  return { deleted };
}

/** Lists connections with usage. DB: 1 + 1 per 100 forms. */
export async function listConnectionViews(
  ports: RunnerPorts,
  usage: Map<string, Array<{ id: string; title: string }>>,
  isAdmin: boolean,
): Promise<ConnectionView[]> {
  const all = await ports.connections.listAll();
  return all.map(({ id, doc }) => toView(id, doc, usage.get(id) ?? [], isAdmin));
}
