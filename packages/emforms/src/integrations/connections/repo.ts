/**
 * Connections Repository
 *
 * The `connections` collection (no index: few per site, list all). Secrets stay sealed in `doc.secrets`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { ConnectionDoc } from '@emforms/schema';
import type { Versioned } from '@/engine/ports';

/** Max connections `listAll` reads (10 pages of 100). */
const MAX_CONNECTIONS = 1000;

/** One stored connection. */
export interface ConnectionItem {
  /** Doc id (`con_<ulid>`). */
  id: string;
  /** Doc. */
  doc: ConnectionDoc;
}

/** Reads and writes connection docs. */
export interface ConnectionsRepo {
  /** Every connection. */
  listAll(): Promise<ConnectionItem[]>;
  /** One connection or null. */
  get(id: string): Promise<ConnectionDoc | null>;
  /** One connection with its revision. */
  getVersioned(id: string): Promise<Versioned<ConnectionDoc> | null>;
  /** Writes when the revision matches (null = create only); false on conflict. */
  save(id: string, doc: ConnectionDoc, expectedRevision: string | null): Promise<boolean>;
  /** Deletes one connection. */
  delete(id: string): Promise<boolean>;
}

/** True when a stored value looks like a connection doc. */
function isConnection(value: unknown): value is ConnectionDoc {
  const v = value as Partial<ConnectionDoc> | null;
  return Boolean(v && typeof v.integration === 'string' && v.secrets && typeof v.secrets.kid === 'number');
}

/** Builds the repo over the `connections` collection. */
export function createConnectionsRepo(collection: StorageCollection): ConnectionsRepo {
  return {
    /** Lists all. DB: 1 per 100 connections. */
    async listAll() {
      const out: ConnectionItem[] = [];
      let cursor: string | undefined;
      do {
        const page = await collection.query({ limit: 100, ...(cursor ? { cursor } : {}) });
        for (const item of page.items) if (isConnection(item.data)) out.push({ id: item.id, doc: item.data });
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor && out.length < MAX_CONNECTIONS);
      return out.sort((a, b) => a.doc.createdAt.localeCompare(b.doc.createdAt));
    },
    /** DB: 1. */
    async get(id) {
      const v = await collection.get(id);
      return isConnection(v) ? v : null;
    },
    /** DB: 1. */
    async getVersioned(id) {
      const hit = await collection.getVersioned(id);
      return hit && isConnection(hit.value) ? { doc: hit.value, revision: hit.revision } : null;
    },
    /** DB: 1. */
    async save(id, doc, expectedRevision) {
      return (await collection.compareAndSet(id, expectedRevision, doc)).applied;
    },
    /** DB: 1. */
    delete: (id) => collection.delete(id),
  };
}
