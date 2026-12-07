/**
 * Core Data, Secrets and Site Types (apiVersion 1.1)
 *
 * What `AddonContext` gives an add-on beyond its own collections: read-only core data, vault-sealed secrets, site
 * facts and the verified form token. Never raw `ctx.storage`.
 */

/**
 * Internal Dependencies
 */
import type { CounterDoc, EntryDoc, EntryStatus, FormDoc, FormRevision, IsoDateTime } from '@emforms/schema';
import type { AddonPage } from './context';

/** One bounded `createdAt` window read on the `entries [formId, status, createdAt]` index. */
export interface EntryWindowQuery {
  /** Form id. */
  formId: string;
  /** One entry status per query. */
  status: EntryStatus;
  /** Window start, inclusive. */
  from: IsoDateTime;
  /** Window end, exclusive; must be after `from`. */
  to: IsoDateTime;
  /** Page size, 1-100. */
  limit: number;
  /** Cursor from the previous page of the same window. */
  cursor?: string;
}

/** Read-only core data for add-ons (`c.core`). */
export interface AddonCoreAccess {
  /** Forms (few per site). */
  forms: {
    /** One form doc or null. DB: 1. */
    get(formId: string): Promise<FormDoc | null>;
    /** All forms with ids. DB: 1-2. */
    list(): Promise<Array<{ id: string; doc: FormDoc }>>;
  };
  /** Immutable revisions. */
  revisions: {
    /** One revision or null. DB: 0-1 (cached per isolate). */
    get(formId: string, rev: number): Promise<FormRevision | null>;
  };
  /** Entries. */
  entries: {
    /** One entry doc or null. DB: 1. */
    get(entryId: string): Promise<EntryDoc | null>;
    /** One page of a bounded window, oldest first (`createdAt` asc). DB: 1. */
    window(query: EntryWindowQuery): Promise<AddonPage<EntryDoc>>;
  };
  /** Daily counters. */
  counters: {
    /** Day docs by `yyyymmdd`; missing days are absent. DB: 1 per 100 days. */
    getMany(formId: string, days: string[]): Promise<Map<string, CounterDoc>>;
  };
}

/** Add-on secrets sealed by the core vault (`c.secrets`); AAD `emforms:addon:<addonId>:<name>`. */
export interface AddonSecrets {
  /** Opens one secret; null when missing or sealed by a key this site no longer has. */
  get(name: string): Promise<string | null>;
  /** Seals and stores one secret (write-only for the UI). */
  set(name: string, value: string): Promise<void>;
  /** Removes one secret; true when it existed. */
  delete(name: string): Promise<boolean>;
}

/** What the core knows about the site (`c.site`). */
export interface AddonSite {
  /** Public origin: `siteUrl` when set, else the request origin; null when unknown (cron without `siteUrl`). */
  origin: string | null;
}

/** The form token the core verified for a route declared with `token: 'required'` (`c.token`). */
export interface AddonFormToken {
  /** Form id signed into the token. */
  formId: string;
  /** Revision signed into the token. */
  rev: number;
  /** Issue time, unix ms. */
  issuedAt: number;
}

/** One sealed value (same shape as the vault's connection envelopes). */
export interface SealedSecret {
  /** Key id that sealed it. */
  kid: number;
  /** base64url IV. */
  iv: string;
  /** base64url ciphertext with tag. */
  ct: string;
}

/** Port the core vault implements for add-on secrets: AES-256-GCM with an explicit AAD. */
export interface SecretSealer {
  /** Seals plain text bound to `aad`. */
  seal(aad: string, plaintext: string): Promise<SealedSecret>;
  /** Opens a sealed value; throws when the AAD or key does not match. */
  open(aad: string, sealed: SealedSecret): Promise<string>;
}
