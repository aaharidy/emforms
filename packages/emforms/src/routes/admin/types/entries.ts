/**
 * Admin Route Contract: entries
 */

/**
 * Internal Dependencies
 */
import type { Answers, EntryDoc, EntryStatus, FormDefinition, OutboxTarget, SpamReason } from '@emforms/schema';

/** One row of the inbox. */
export interface EntryRow {
  /** Entry id. */
  id: string;
  /** Status. */
  status: EntryStatus;
  /** Starred. */
  starred: boolean;
  /** Stored at. */
  createdAt: string;
  /** Spam reason. */
  spamReason: SpamReason | null;
  /** Same answers as the entry stored right before it (within 2 minutes). */
  possibleDuplicate: boolean;
  /** Answers, long text cut to 200 characters, files left out. */
  answers: Answers;
  /** Number of files. */
  fileCount: number;
  /** Add-on data (for inbox column slots). */
  ext: Record<string, unknown>;
  /** Set on rows an add-on inbox source added (not entries: no bulk actions, no star, no CSV). */
  source?: InboxRowSource;
}

/** Which add-on inbox source a row came from. */
export interface InboxRowSource {
  /** `<addonId>/<name>`, e.g. `acme/drafts`. */
  id: string;
  /** Badge text. */
  label: string;
}

/** `entries/source-get`: one add-on source row for the drawer. */
export interface SourceEntryDetail {
  /** Row id. */
  id: string;
  /** Its source. */
  source: InboxRowSource;
  /** Form id. */
  formId: string;
  /** Row time (ISO). */
  createdAt: string;
  /** Answers so far. */
  answers: Answers;
  /** Questions of the row's revision (else the draft). */
  definition: FormDefinition;
}

/** `entries/list`. */
export interface EntryListResponse {
  /** Rows, newest first. */
  items: EntryRow[];
  /** Next cursor. */
  cursor: string | null;
  /** More pages exist. */
  hasMore: boolean;
}

/** `entries/counts`: from the daily tab counters for a date range (never `count()`). */
export interface EntryCounts {
  /** Inbox (new + read). */
  inbox: number;
  /** Unread. */
  unread: number;
  /** Spam. */
  spam: number;
  /** Trash. */
  trash: number;
}

/** `entries/get`. */
export interface EntryDetail {
  /** Entry id. */
  id: string;
  /** Stored entry. */
  entry: EntryDoc;
  /** Questions as the visitor saw them (the entry's revision, else the draft). */
  definition: FormDefinition;
  /** Delivery targets of this entry. */
  deliveries: EntryDelivery[];
}

/**
 * One delivery target of an entry with the integration id and connection id of its use (null for emails and removed
 * uses); the admin names a delivery by its connection.
 */
export type EntryDelivery = OutboxTarget & { integration: string | null; connectionId?: string | null };

/** `entries/export-page`. */
export interface ExportPage {
  /** Entries, newest first. */
  rows: Array<{ id: string; doc: EntryDoc }>;
  /** Next cursor. */
  cursor: string | null;
  /** More pages exist. */
  hasMore: boolean;
}

/** `entries/update` and bulk actions. */
export interface UpdateResult {
  /** Entries changed. */
  updated: number;
}

/** `entries/empty` and `forms/delete` (browser loops until done). */
export interface BatchResult {
  /** Items removed in this call. */
  removed: number;
  /** All done. */
  done: boolean;
}
