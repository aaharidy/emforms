/**
 * Integration Test Fakes
 *
 * In-memory vault backend, connections repo and KV for unit tests on Node and workerd. Made-up data only.
 */

/**
 * Internal Dependencies
 */
import type { ConnectionDoc } from '@emforms/schema';
import type { ConnectionsRepo } from '@/integrations/connections/repo';
import type { VaultBackend } from '@/integrations/vault';

/** In-memory vault backend. */
export function memoryVaultBackend(scope = 'test') {
  const settings = new Map<string, string>();
  const kv = new Map<string, unknown>();
  const backend: VaultBackend = {
    scope,
    getSetting: async (k) => settings.get(k) ?? null,
    setSetting: async (k, v) => void settings.set(k, v),
    createSetting: async (k, v) => {
      if (settings.has(k)) return false;
      settings.set(k, v);
      return true;
    },
    kvGet: async <T>(k: string) => (kv.get(k) as T) ?? null,
    kvSet: async (k, v) => void kv.set(k, structuredClone(v)),
    kvCreate: async (k, v) => {
      if (kv.has(k)) return false;
      kv.set(k, structuredClone(v));
      return true;
    },
    kvDelete: async (k) => void kv.delete(k),
  };
  return { backend, settings, kv };
}

/** In-memory connections repo with revisions. */
export function memoryConnections(): ConnectionsRepo & { docs: Map<string, { doc: ConnectionDoc; rev: number }> } {
  const docs = new Map<string, { doc: ConnectionDoc; rev: number }>();
  return {
    docs,
    listAll: async () => [...docs].map(([id, v]) => ({ id, doc: structuredClone(v.doc) })),
    get: async (id) => structuredClone(docs.get(id)?.doc ?? null),
    getVersioned: async (id) => {
      const v = docs.get(id);
      return v ? { doc: structuredClone(v.doc), revision: String(v.rev) } : null;
    },
    save: async (id, doc, expected) => {
      const v = docs.get(id);
      if ((v ? String(v.rev) : null) !== expected) return false;
      docs.set(id, { doc: structuredClone(doc), rev: (v?.rev ?? 0) + 1 });
      return true;
    },
    delete: async (id) => docs.delete(id),
  };
}

/** A connection doc around an envelope. */
export function connectionDoc(secrets: ConnectionDoc['secrets'], over: Partial<ConnectionDoc> = {}): ConnectionDoc {
  const at = '2026-11-15T00:00:00.000Z';
  return {
    integration: 'core/webhook',
    label: 'Hook',
    config: {},
    secrets,
    secretHints: {},
    status: 'ok',
    account: null,
    lastTestAt: null,
    lastError: null,
    createdAt: at,
    updatedAt: at,
    ...over,
  };
}

/** Plain KV map with get/set. */
export function memoryKv() {
  const map = new Map<string, unknown>();
  return {
    map,
    get: async <T>(k: string) => (map.get(k) as T) ?? null,
    set: async (k: string, v: unknown) => void map.set(k, v),
  };
}

/** Silent logger that keeps lines. */
export function logLines() {
  const lines: string[] = [];
  /** Records one line. */
  const push = (m: string, d?: unknown) => lines.push(`${m} ${JSON.stringify(d ?? {})}`);
  return { lines, info: push, warn: push, error: push };
}
