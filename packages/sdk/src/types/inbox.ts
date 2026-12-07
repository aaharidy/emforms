/**
 * Inbox Sources (SDK 1.1, additive)
 *
 * An add-on can add its own rows (e.g. unfinished entries) to the core inbox list. The core asks each source for
 * the same bounded time window it reads entries in, merges newest first, and pages them with one cursor. Tab
 * counts stay entry-only (daily counters, never `count()`); CSV export and bulk actions cover entries only.
 */

/**
 * Internal Dependencies
 */
import type { Answers } from '@emforms/schema';
import type { AddonContext } from './context';

/** Inbox folder a source can add rows to. */
export type InboxFolder = 'inbox' | 'spam' | 'trash';

/** One row a source adds to the inbox. */
export interface InboxSourceRow {
  /** Row id; starts with the source's `idPrefix` (never `ent_`). */
  id: string;
  /** ISO time the window and the sort use (the source's indexed time, e.g. a partial's `updatedAt`). */
  at: string;
  /** Answers so far by field id (the core cuts long text and leaves files out). */
  answers: Answers;
  /** Add-on data, passed to the add-on's `inboxColumns` cells as `ext` (under `ext[addonId]` in the row). */
  ext?: Record<string, unknown>;
}

/** The window the core asks for: `at` in `[from, to)`, newest first. */
export interface InboxSourceQuery {
  /** Form id. */
  formId: string;
  /** Window start (ISO, inclusive). */
  from: string;
  /** Window end (ISO, exclusive). */
  to: string;
  /** Max rows, ≤ 100. */
  limit: number;
}

/** One page of a source. */
export interface InboxSourcePage {
  /** Rows, newest first. */
  items: InboxSourceRow[];
  /** More rows exist in the window below the last one. */
  hasMore: boolean;
}

/** One source row with what the entry drawer needs. */
export interface InboxSourceDetail extends InboxSourceRow {
  /** Form id. */
  formId: string;
  /** Revision the answers belong to (the drawer shows its questions). */
  formRev: number;
}

/** An inbox source, declared in `defineAddon({ inboxSources })`. Runs through the add-on gate as a read. */
export interface InboxSourceDef {
  /** Badge text on its rows, e.g. "Partial". */
  label: string;
  /** Id prefix of its rows, `[a-z]{2,8}_`, e.g. `prt_`; routes the drawer to `get`. */
  idPrefix: string;
  /** Folders it adds rows to (default `['inbox']`). */
  folders?: InboxFolder[];
  /** Gate feature (read); `off` shows no rows. */
  feature?: string;
  /** One page of the window; one bounded query. */
  list(c: AddonContext, query: InboxSourceQuery): Promise<InboxSourcePage>;
  /** One row for the entry drawer, or null when gone. */
  get?(c: AddonContext, id: string): Promise<InboxSourceDetail | null>;
}
