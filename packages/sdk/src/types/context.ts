/**
 * Add-on Context Types
 *
 * The narrow view of the core `ctx` an add-on handler gets. Data always lands under plugin id `emforms`.
 * Shapes mirror EmDash 1.4 `StorageCollection`, `KVAccess`, `HttpAccess`, `LogAccess` (`emdash/src/plugins/types.ts`).
 */

/**
 * Internal Dependencies
 */
import type { AddonCoreAccess, AddonFormToken, AddonSecrets, AddonSite } from './core-access';

/** Where clause value (same as EmDash `WhereValue`). */
export type AddonWhereValue =
  | string
  | number
  | boolean
  | null
  | { gt?: number | string; gte?: number | string; lt?: number | string; lte?: number | string }
  | { in: Array<string | number> }
  | { startsWith: string };

/** Query options; `where`/`orderBy` only on declared index fields, max 100 per page. */
export interface AddonQuery {
  /** Filter on declared index fields. */
  where?: Record<string, AddonWhereValue>;
  /** Sort on declared index fields. */
  orderBy?: Record<string, 'asc' | 'desc'>;
  /** Page size, max 100. */
  limit?: number;
  /** Cursor from the previous page. */
  cursor?: string;
}

/** One page of results. */
export interface AddonPage<T> {
  /** Docs with ids. */
  items: Array<{ id: string; data: T }>;
  /** Cursor for the next page. */
  cursor?: string;
  /** More pages exist. */
  hasMore: boolean;
}

/** Conditional write result. */
export type AddonWriteResult = { applied: true; revision: string } | { applied: false };

/** One add-on collection (subset of EmDash `StorageCollection`). */
export interface AddonCollection<T = unknown> {
  /** Reads one doc or null. */
  get(id: string): Promise<T | null>;
  /** Writes one doc. */
  put(id: string, data: T): Promise<void>;
  /** Deletes one doc. */
  delete(id: string): Promise<boolean>;
  /** Reads a doc with its revision. */
  getVersioned(id: string): Promise<{ value: T; revision: string } | null>;
  /** Writes only when the revision matches (null = only when absent). */
  compareAndSet(id: string, expectedRevision: string | null, data: T): Promise<AddonWriteResult>;
  /** Reads many docs by id. */
  getMany(ids: string[]): Promise<Map<string, T>>;
  /** Queries one page on declared indexes. */
  query(options?: AddonQuery): Promise<AddonPage<T>>;
  /** Guarded atomic update with integer deltas; never inserts. */
  updateIf(
    id: string,
    args: {
      where: Record<string, AddonWhereValue>;
      set?: Partial<T>;
      delta?: Record<string, { inc: number } | { dec: number }>;
    },
  ): Promise<{ applied: true; data: T } | { applied: false }>;
}

/** KV scoped to `addon:<id>:*`. */
export interface AddonKv {
  /** Reads a value. */
  get<T>(key: string): Promise<T | null>;
  /** Writes a value. */
  set(key: string, value: unknown): Promise<void>;
  /** Deletes a value. */
  delete(key: string): Promise<boolean>;
  /** Lists keys under a prefix (inside the add-on space). */
  list(prefix?: string): Promise<Array<{ key: string; value: unknown }>>;
}

/** Outbound HTTP through core `ctx.http` (host check + SSRF guard; 3 subrequests per call). */
export interface AddonHttp {
  /** Fetches an allowed URL. */
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

/** Logger; ids only, never answers, emails, IPs or tokens. */
export interface AddonLog {
  /** Dev-only detail. */
  debug(message: string, data?: Record<string, unknown>): void;
  /** Normal event. */
  info(message: string, data?: Record<string, unknown>): void;
  /** Retry, skip or late cron. */
  warn(message: string, data?: Record<string, unknown>): void;
  /** Unexpected failure. */
  error(message: string, data?: Record<string, unknown>): void;
}

/** The add-on's own settings (stored as `<addonId>.<key>` in core settings). */
export interface AddonSettingsAccess {
  /** Reads one setting. */
  get<T>(key: string): Promise<T | null>;
}

/** Caller identity on private routes (undefined on public routes). */
export interface AddonUser {
  /** User id. */
  id: string;
  /** EmDash role level (EDITOR 40, ADMIN 50). */
  role: number;
}

/** What the signed-in user may see (apiVersion 1.2). False on public routes, hooks and cron tasks. */
export interface AddonAccess {
  /** May see entry answers: Settings → "Who can see entries" and the user's role (same rule as the core inbox). */
  entries: boolean;
}

/** Context passed to add-on routes, hooks and cron tasks. */
export interface AddonContext<TInput = unknown> {
  /** Add-on id, e.g. `pro`. */
  addonId: string;
  /** Always `emforms`. */
  pluginId: string;
  /** Collections the add-on declared, by short name (`partials` → `pro_partials`). */
  storage: Record<string, AddonCollection>;
  /** Scoped KV. */
  kv: AddonKv;
  /** Own settings. */
  settings: AddonSettingsAccess;
  /** Logger. */
  log: AddonLog;
  /** Outbound HTTP, when the core has `network:request`. */
  http?: AddonHttp;
  /** Validated route input (routes only). */
  input: TInput;
  /** Raw request (routes only). */
  request?: Request;
  /** Signed-in user (private routes only). */
  user?: AddonUser;
  /** Read-only core data (apiVersion 1.1). */
  core: AddonCoreAccess;
  /** Vault-sealed secrets of this add-on (apiVersion 1.1). */
  secrets: AddonSecrets;
  /** Site facts (apiVersion 1.1). */
  site: AddonSite;
  /** What the signed-in user may see (apiVersion 1.2). */
  access: AddonAccess;
  /** Verified form token (routes with `token: 'required'` only; apiVersion 1.1). */
  token?: AddonFormToken;
}
