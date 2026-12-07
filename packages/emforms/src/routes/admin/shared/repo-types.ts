/**
 * Admin Repository Types
 *
 * What admin services read and write. A superset of `engine/ports.ts`.
 */

/**
 * Internal Dependencies
 */
import type {
  CounterDoc,
  EntryDoc,
  EntryStatus,
  FormDoc,
  FormRevision,
  OutboxJob,
  RecentDelivery,
} from '@emforms/schema';
import type { AdminLinksRepo } from './link-redirects';

/** A doc with its storage revision. */
export interface Versioned<T> {
  /** Stored doc. */
  doc: T;
  /** Opaque revision for compare-and-set. */
  revision: string;
}

/** One page of entries. */
export interface EntryPage {
  /** Entries, newest first. */
  items: Array<{ id: string; doc: EntryDoc }>;
  /** Cursor for the next page. */
  cursor: string | null;
  /** More pages exist. */
  hasMore: boolean;
}

/** Entry page query on the `[formId, status, createdAt]` index. */
export interface EntryPageQuery {
  /** Form id. */
  formId: string;
  /** Statuses (inbox = new + read); empty = any status. */
  statuses: EntryStatus[];
  /** Created at or after (ISO); every scan is a bounded window (engine review rule). */
  from: string;
  /** Created before (ISO). */
  to: string;
  /** Cursor from the previous page of the same window. */
  cursor?: string;
  /** Page size, max 100. */
  limit: number;
  /** `none` skips the sort (batch deletes; SQLite then avoids sorting the window). */
  order?: 'desc' | 'none';
}

/** Forms with optimistic writes. */
export interface AdminFormsRepo {
  /** Reads one form. */
  get(id: string): Promise<FormDoc | null>;
  /** Reads one form with its revision. */
  getVersioned(id: string): Promise<Versioned<FormDoc> | null>;
  /** Lists all forms (few per site). */
  listAll(): Promise<Array<{ id: string; doc: FormDoc }>>;
  /** Writes with a revision check (null = create); false on conflict. */
  save(id: string, doc: FormDoc, expectedRevision: string | null): Promise<boolean>;
  /** Deletes a form doc. */
  remove(id: string): Promise<void>;
  /** Resolves a slug through KV. */
  idForSlug(slug: string): Promise<string | null>;
  /** Claims a slug for a form; false when another form holds it. */
  claimSlug(slug: string, formId: string): Promise<boolean>;
  /** Frees a slug held by this form. */
  releaseSlug(slug: string, formId: string): Promise<void>;
}

/** Immutable revisions. */
export interface AdminRevisionsRepo {
  /** Reads one revision. */
  get(formId: string, rev: number): Promise<FormRevision | null>;
  /** Reads several revisions of one form. */
  getMany(formId: string, revs: number[]): Promise<FormRevision[]>;
  /** Inserts once; false when it exists. */
  insert(rev: FormRevision): Promise<boolean>;
  /** Deletes revisions 1..upTo of a form. */
  removeAll(formId: string, upTo: number): Promise<void>;
}

/** Entries. */
export interface AdminEntriesRepo {
  /** Reads one entry. */
  get(id: string): Promise<EntryDoc | null>;
  /** Reads several entries. */
  getMany(ids: string[]): Promise<Array<{ id: string; doc: EntryDoc }>>;
  /** One page, newest first. */
  page(query: EntryPageQuery): Promise<EntryPage>;
  /** Merges a patch; false when the entry is gone. */
  update(id: string, patch: Partial<EntryDoc>): Promise<boolean>;
  /** Deletes entries; returns the count. */
  deleteMany(ids: string[]): Promise<number>;
}

/** Daily counters. */
export interface AdminCountersRepo {
  /** Adds deltas (may be negative) to a day doc, creating it on first use. */
  increment(formId: string, day: string, delta: Record<string, number>): Promise<void>;
  /** Reads day docs (missing days are left out). */
  range(formId: string, days: string[]): Promise<CounterDoc[]>;
}

/** Outbox docs (one per entry). */
export interface AdminOutboxRepo {
  /** Reads the job of an entry. */
  get(entryId: string): Promise<OutboxJob | null>;
  /** Writes a job. */
  put(job: OutboxJob): Promise<void>;
  /** Deletes jobs of entries. */
  deleteForEntries(entryIds: string[]): Promise<void>;
}

/** Plain KV for state keys. */
export interface AdminKv {
  /** Reads a key. */
  get<T>(key: string): Promise<T | null>;
  /** Writes a key. */
  set(key: string, value: unknown): Promise<void>;
  /** Last 5 deliveries of a form. */
  recentDeliveries(formId: string): Promise<RecentDelivery[]>;
}

export type { AdminLinksRepo } from './link-redirects';

/** Everything the admin services use. */
export interface AdminRepository {
  /** Forms. */
  forms: AdminFormsRepo;
  /** Revisions. */
  revisions: AdminRevisionsRepo;
  /** Entries. */
  entries: AdminEntriesRepo;
  /** Counters. */
  counters: AdminCountersRepo;
  /** Outbox. */
  outbox: AdminOutboxRepo;
  /** KV. */
  kv: AdminKv;
  /** Redirects of renamed form links. */
  links: AdminLinksRepo;
}
