/**
 * Engine Ports (contract between the engine lane and the storage lane)
 *
 * Interfaces only. The engine never imports EmDash; v1 has one adapter (plugin storage, `src/storage/`).
 * Every method documents its DB-query cost in the adapter's JSDoc.
 */

/**
 * Internal Dependencies
 */
import type {
  CounterDoc,
  DraftValue,
  EntryDoc,
  EntryStatus,
  FormDoc,
  FormRevision,
  JobDoc,
  OutboxJob,
  PendingUploadValue,
  RecentDelivery,
} from '@emforms/schema';

/** One page of a list. */
export interface Page<T> {
  /** Items with ids. */
  items: Array<{ id: string; doc: T }>;
  /** Cursor for the next page. */
  cursor: string | null;
  /** More pages exist. */
  hasMore: boolean;
}

/** A doc with the opaque revision it was read at. */
export interface Versioned<T> {
  /** The doc. */
  doc: T;
  /** Revision for compare-and-set. */
  revision: string;
}

/** Forms (no index; list all) + the KV slug map. */
export interface FormsRepo {
  /** Reads one form. */
  get(id: string): Promise<FormDoc | null>;
  /** Reads one form with its revision. */
  getVersioned(id: string): Promise<Versioned<FormDoc> | null>;
  /** Lists all forms (few per site). */
  listAll(): Promise<Array<{ id: string; doc: FormDoc }>>;
  /** Writes with a revision check (null = create only); false on conflict. */
  save(id: string, doc: FormDoc, expectedRevision: string | null): Promise<boolean>;
  /** Resolves a slug through KV `slug:<slug>`. */
  idForSlug(slug: string): Promise<string | null>;
  /** Claims a slug (compareAndSet); false when another form has it. */
  claimSlug(slug: string, formId: string): Promise<boolean>;
  /** Frees a slug the form owns. */
  releaseSlug(slug: string, formId: string): Promise<void>;
}

/** Immutable revisions (by id, cached per isolate). */
export interface RevisionsRepo {
  /** Reads `${formId}:${rev}`. */
  get(formId: string, rev: number): Promise<FormRevision | null>;
  /** Inserts once; false when it exists. */
  insert(rev: FormRevision): Promise<boolean>;
}

/** Bounded `createdAt` window; both ends are required (EmDash sorts the whole matching range). */
export interface CreatedWindow {
  /** Inclusive lower bound (ISO). */
  from: string;
  /** Exclusive upper bound (ISO). */
  to: string;
}

/** Fields of an entry an inbox action may change. */
export type EntryPatch = Partial<Pick<EntryDoc, 'status' | 'spamReason' | 'starred' | 'expiresAt' | 'ext'>>;

/** Entries on the `[formId, status, createdAt]` index. */
export interface EntriesRepo {
  /** Inserts once (compareAndSet null); false = duplicate. */
  insertOnce(id: string, doc: EntryDoc): Promise<boolean>;
  /** Reads one entry. */
  get(id: string): Promise<EntryDoc | null>;
  /** Reads one entry with its revision. */
  getVersioned(id: string): Promise<Versioned<EntryDoc> | null>;
  /** Reads many entries by id (≤ 100). */
  getMany(ids: string[]): Promise<Map<string, EntryDoc>>;
  /** One page for a status inside a bounded `createdAt` window, newest first (or oldest first with `order: 'asc'`). */
  page(
    input: CreatedWindow & {
      formId: string;
      status: EntryStatus;
      cursor?: string;
      limit: number;
      order?: 'asc' | 'desc';
    },
  ): Promise<Page<EntryDoc>>;
  /** Applies a patch when the revision still matches; false on conflict. */
  update(id: string, patch: EntryPatch, expectedRevision: string): Promise<boolean>;
  /** Deletes entries by id; returns the count. */
  deleteMany(ids: string[]): Promise<number>;
}

/** Daily counters (`updateIf` deltas, ≤ 30 keys per call). */
export interface CountersRepo {
  /** Adds deltas (negative = subtract) to a day doc, creating it on first use. */
  increment(formId: string, day: string, delta: Record<string, number>): Promise<void>;
  /** Guarded add: applies only while `key + by ≤ cap`. True when applied. */
  incrementIfBelow(formId: string, day: string, key: string, cap: number, by?: number): Promise<boolean>;
  /** Reads days with `getMany`. */
  range(formId: string, days: string[]): Promise<CounterDoc[]>;
}

/** Outbox on the `[state, runAt]` index; one doc per entry. */
export interface OutboxRepo {
  /** Writes the job for an entry. */
  put(id: string, job: OutboxJob): Promise<void>;
  /** Reads one job. */
  get(id: string): Promise<OutboxJob | null>;
  /** Pending jobs with `runAt` in the window, oldest first, bounded. */
  due(window: { from: string; to: string }, limit: number): Promise<Array<{ id: string; doc: OutboxJob }>>;
  /** Saves job progress. */
  save(id: string, job: OutboxJob): Promise<void>;
  /** Deletes jobs (entry delete). */
  deleteMany(ids: string[]): Promise<number>;
}

/** One KV item listed by a sweep. */
export interface KvItem<T> {
  /** Full key. */
  key: string;
  /** Value. */
  value: T;
}

/** Short-lived KV data (drafts, uploads, rate limits, recent deliveries). Approximate under races. */
export interface ShortLivedRepo {
  /** Writes a draft under `drf:<hour>:<draftId>`. */
  putDraft(draftId: string, value: DraftValue): Promise<void>;
  /** Reads a draft. */
  getDraft(draftId: string): Promise<DraftValue | null>;
  /** Deletes a draft. */
  deleteDraft(draftId: string): Promise<void>;
  /** Writes a pending upload under `upl:<day>:<uploadId>`. */
  putUpload(uploadId: string, value: PendingUploadValue): Promise<void>;
  /** Reads a pending upload with its revision. */
  getUpload(uploadId: string): Promise<Versioned<PendingUploadValue> | null>;
  /** Marks an upload claimed by an entry when the revision matches; false when another claim won. */
  claimUpload(uploadId: string, entryId: string, expectedRevision: string): Promise<boolean>;
  /** Deletes a pending upload key (not the file). */
  deleteUpload(uploadId: string): Promise<void>;
  /** Adds one submit hit; returns the new count for `rl:<hour>:<formId>:<ipHash>`. */
  hit(formId: string, ipHash: string, hour: string): Promise<number>;
  /** Adds one draft to the same bucket; returns the new draft count. */
  hitDraft(formId: string, ipHash: string, hour: string): Promise<number>;
  /** Lists one time bucket of a short-lived prefix (`rl:`, `drf:` or `upl:`). */
  listBucket<T>(prefix: 'rl:' | 'drf:' | 'upl:', bucket: string): Promise<Array<KvItem<T>>>;
  /** Deletes a raw key returned by `listBucket`. */
  deleteKey(key: string): Promise<void>;
  /** Prepends one delivery result to `dlv:<formId>` (keeps the last 5). */
  pushDelivery(formId: string, item: RecentDelivery): Promise<void>;
  /** Reads the last deliveries of a form, newest first. */
  recentDeliveries(formId: string): Promise<RecentDelivery[]>;
  /** Reads a core state value (`state:<name>`). */
  getState<T>(name: string): Promise<T | null>;
  /** Writes a core state value. */
  setState(name: string, value: unknown): Promise<void>;
}

/** Long admin jobs and watermarks (few; list all). */
export interface JobsRepo {
  /** Reads one job. */
  get(id: string): Promise<JobDoc | null>;
  /** Writes one job. */
  put(id: string, job: JobDoc): Promise<void>;
}

/** Everything the engine reads and writes. */
export interface FormsRepository {
  /** Forms. */
  forms: FormsRepo;
  /** Revisions. */
  revisions: RevisionsRepo;
  /** Entries. */
  entries: EntriesRepo;
  /** Counters. */
  counters: CountersRepo;
  /** Outbox. */
  outbox: OutboxRepo;
  /** KV data. */
  shortLived: ShortLivedRepo;
  /** Jobs. */
  jobs: JobsRepo;
}

export type * from './runtime-ports';
