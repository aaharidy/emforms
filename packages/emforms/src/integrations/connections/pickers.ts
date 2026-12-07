/**
 * Integration Pickers
 *
 * Lists a connection's provider resources (audiences, lists, bases, databases) and the target fields of one
 * resource, through the module's own `resources` / `targetFields` and the add-on gate. Results are cached per
 * isolate for 5 minutes per connection version, so the builder can reopen a use without new provider calls.
 */

/**
 * Internal Dependencies
 */
import type { ConnectionDoc, FieldMap } from '@emforms/schema';
import {
  asksReconnect,
  type Conn,
  type IntegrationIO,
  type Option,
  type PickerFailure,
  type ResourceListView,
  type SuggestField,
  suggestMapping,
  type TargetField,
  type TargetFieldsView,
} from '@emforms/sdk';
import { DomainError } from '@/engine/errors';
import { type CatalogEntry, markStatus, moduleIo, openConnection, type RunnerPorts } from '@/integrations/runner';
import { ConnectionNotFoundError, IntegrationNotFoundError } from './service';

/** Cache life of one picker answer. */
export const PICKER_CACHE_MS = 5 * 60_000;

/** Max cached answers per isolate. */
const MAX_CACHED = 200;

/** Max options or fields kept from a module. */
const MAX_ITEMS = 500;

/** Stable code shape a module error may carry. */
const CODE = /^[A-Z][A-Z0-9_]{2,63}$/;

/** The integration has no such picker. */
export class PickerNotFoundError extends DomainError {
  readonly code = 'PICKER_NOT_FOUND';
  readonly status = 404;
}

/** Cached answers: key → value + expiry. */
const cache = new Map<string, { at: number; value: unknown }>();

/** Drops the picker cache (tests). */
export function resetPickerCache(): void {
  cache.clear();
}

/** Reads a fresh cache entry. */
function cached<T>(key: string, now: number): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (now - hit.at < PICKER_CACHE_MS) return hit.value as T;
  cache.delete(key);
  return undefined;
}

/** Stores one answer, dropping the oldest when full. */
function remember(key: string, value: unknown, now: number): void {
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: now, value });
}

/** A failure view; `details` says which add-on gate blocked it. */
function failure(code: string, message: string, details?: PickerFailure['details']): PickerFailure {
  return details ? { ok: false, code, message, details } : { ok: false, code, message };
}

/** What a picker run needs: the connection, its module and an opened `Conn`. */
interface Opened {
  /** Connection id. */
  id: string;
  /** Stored doc. */
  doc: ConnectionDoc;
  /** Catalog entry of its integration. */
  entry: CatalogEntry;
  /** Decrypted connection. */
  conn: Conn;
  /** Module I/O. */
  io: IntegrationIO;
}

/** Loads and opens a connection; a failure view when it cannot run. DB: 1 (+ vault). */
async function open(ports: RunnerPorts, id: string): Promise<Opened | PickerFailure> {
  const doc = await ports.connections.get(id);
  if (!doc) throw new ConnectionNotFoundError('This connection was deleted.');
  const entry = ports.catalog.byId.get(doc.integration);
  if (!entry) throw new IntegrationNotFoundError('This integration is not installed.');
  if (!ports.http) return failure('NO_NETWORK', 'Outbound requests are not allowed on this site.');
  const opened = await openConnection(ports, id, doc);
  if (!opened.ok) {
    const r = opened.result;
    return failure(r.ok ? 'VAULT_UNAVAILABLE' : r.code, 'Enter the connection secret again.');
  }
  return { id, doc, entry, conn: opened.conn, io: moduleIo(ports, entry, ports.http) };
}

/** Runs module picker code through the add-on gate; thrown errors become failure views (no provider text). */
async function runPicker<T>(
  ports: RunnerPorts,
  o: Opened,
  fn: () => Promise<T>,
  readOnly = false,
): Promise<T | PickerFailure> {
  try {
    if (!o.entry.addon) return await fn();
    const run = await ports.gate(o.entry.addon, `integration:${o.entry.def.id}`, fn);
    return run.ran ? run.value : failure(run.code, 'Renew your licence to load this list.', run.details);
  } catch (error) {
    const raw = (error as { code?: unknown } | null)?.code;
    const code = typeof raw === 'string' && CODE.test(raw) ? raw : 'PICKER_FAILED';
    const view = failure(code, `${o.entry.def.label} did not send the list. Check the connection and try again.`);
    if (!readOnly && asksReconnect({ ok: false, error: view.message, code })) {
      await markStatus(ports, o.id, 'reconnect', { code, message: 'The provider refused the saved credentials' });
    }
    return view;
  }
}

/** True for a failure view. */
function failed(v: unknown): v is PickerFailure {
  return typeof v === 'object' && v !== null && (v as { ok?: unknown }).ok === false;
}

/** Keeps well-formed options only (string value + label), capped. */
function cleanOptions(items: unknown): Option[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((o): o is Option => typeof o?.value === 'string' && typeof o?.label === 'string')
    .slice(0, MAX_ITEMS)
    .map((o) => ({ value: o.value.slice(0, 200), label: o.label.slice(0, 200) }));
}

/** Keeps well-formed target fields only, capped. */
function cleanTargets(items: unknown): TargetField[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((t): t is TargetField => typeof t?.key === 'string' && typeof t?.label === 'string')
    .slice(0, MAX_ITEMS);
}

/** Lists one picker (cached 5 min unless `refresh`); `readOnly` never marks the connection. DB: 1 (+ vault). */
export async function listResources(
  ports: RunnerPorts,
  input: { connectionId: string; picker: string; refresh?: boolean; readOnly?: boolean },
): Promise<ResourceListView> {
  const o = await open(ports, input.connectionId);
  if (failed(o)) return o;
  const picker = o.entry.def.resources?.[input.picker];
  if (!picker) throw new PickerNotFoundError('This integration has no such list.');
  const key = `r:${o.id}:${o.doc.updatedAt}:${input.picker}`;
  const hit = input.refresh ? undefined : cached<Option[]>(key, ports.now());
  if (hit) return { ok: true, items: hit, cached: true };
  const result = await runPicker(ports, o, () => picker(o.conn, o.io), input.readOnly);
  if (failed(result)) return result;
  const items = cleanOptions(result);
  remember(key, items, ports.now());
  return { ok: true, items, cached: false };
}

/** Lists the target fields of a resource, plus a suggested mapping for `fields`. DB: 1 (+ vault on a miss). */
export async function listTargetFields(
  ports: RunnerPorts,
  input: { connectionId: string; resource: string; refresh?: boolean; fields?: SuggestField[]; readOnly?: boolean },
): Promise<TargetFieldsView> {
  const o = await open(ports, input.connectionId);
  if (failed(o)) return o;
  const def = o.entry.def;
  if (!def.targetFields) throw new PickerNotFoundError('This integration has no field list.');
  const key = `t:${o.id}:${o.doc.updatedAt}:${input.resource}`;
  let targets = input.refresh ? undefined : cached<TargetField[]>(key, ports.now());
  const fromCache = targets !== undefined;
  if (!targets) {
    const loader = def.targetFields.bind(def);
    const result = await runPicker(ports, o, () => loader(o.conn, o.io, input.resource), input.readOnly);
    if (failed(result)) return result;
    targets = cleanTargets(result);
    remember(key, targets, ports.now());
  }
  const suggested = input.fields ? await suggest(ports, o, input.fields, targets) : null;
  if (failed(suggested)) return suggested;
  return { ok: true, fields: targets, suggested, cached: fromCache };
}

/** The module's own suggestion, else the SDK matcher. */
async function suggest(
  ports: RunnerPorts,
  o: Opened,
  fields: SuggestField[],
  targets: TargetField[],
): Promise<FieldMap | PickerFailure> {
  const own = o.entry.def.suggestMapping?.bind(o.entry.def);
  if (!own) return suggestMapping(fields, targets);
  return runPicker(ports, o, async () => own(fields, targets));
}
