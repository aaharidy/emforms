/**
 * Entries API
 */

/**
 * Internal Dependencies
 */
import type {
  BatchResult,
  DeliveryRetryResult,
  EntryCounts,
  EntryDetail,
  EntryListResponse,
  ExportPage,
  SourceEntryDetail,
  UpdateResult,
} from '@/routes/admin/types';
import { post, postBlob } from './client';

/** Inbox folder. */
export type Folder = 'inbox' | 'spam' | 'trash';

/** Status and star actions. */
export type EntryAction = 'read' | 'unread' | 'star' | 'unstar' | 'spam' | 'not_spam' | 'trash' | 'restore';

/** Page query. */
export interface EntryQuery {
  /** Form id. */
  formId: string;
  /** Folder. */
  folder: Folder;
  /** From (ISO). */
  from?: string;
  /** To (ISO). */
  to?: string;
  /** Cursor. */
  cursor?: string;
  /** Page size. */
  limit?: number;
}

/** One inbox page. */
export function listEntries(q: EntryQuery): Promise<EntryListResponse> {
  return post<EntryListResponse>('entries/list', q);
}

/** Folder counts for a range (from the daily counters). */
export function entryCounts(formId: string, from: string, to: string): Promise<EntryCounts> {
  return post<EntryCounts>('entries/counts', { formId, from, to });
}

/** One entry. */
export function getEntry(id: string, markRead: boolean): Promise<EntryDetail> {
  return post<EntryDetail>('entries/get', { id, markRead });
}

/** One row of an add-on inbox source (ids that do not start with `ent_`). */
export function getSourceEntry(id: string): Promise<SourceEntryDetail> {
  return post<SourceEntryDetail>('entries/source-get', { id });
}

/** Sends one delivery of an entry again (admins; `deliveries/retry`). */
export function retryDelivery(entryId: string, targetId: string): Promise<DeliveryRetryResult> {
  return post<DeliveryRetryResult>('deliveries/retry', { items: [{ entryId, targetId }] });
}

/** True for an entry id; anything else in the inbox came from an add-on source. */
export function isEntryId(id: string): boolean {
  return id.startsWith('ent_');
}

/** Applies an action in batches of 20. */
export async function updateEntries(ids: string[], action: EntryAction, notify = false): Promise<UpdateResult> {
  let updated = 0;
  for (let i = 0; i < ids.length; i += 20) {
    const out = await post<UpdateResult>('entries/update', { ids: ids.slice(i, i + 20), action, notify });
    updated += out.updated;
  }
  return { updated };
}

/** Deletes entries for good, 100 per call. */
export async function deleteEntries(ids: string[]): Promise<number> {
  let removed = 0;
  for (let i = 0; i < ids.length; i += 100) {
    removed += (await post<BatchResult>('entries/delete', { ids: ids.slice(i, i + 100) })).removed;
  }
  return removed;
}

/** Empties one batch of Spam or Trash (call until `done`). */
export function emptyFolder(formId: string, folder: 'spam' | 'trash'): Promise<BatchResult> {
  return post<BatchResult>('entries/empty', { formId, folder });
}

/** One export page. */
export function exportPage(q: EntryQuery): Promise<ExportPage> {
  return post<ExportPage>('entries/export-page', { ...q, limit: 100 });
}

/** Downloads one stored file of an entry (raw route; `apiFetch` adds `X-EmDash-Request`, so no plain link works). */
export function downloadEntryFile(id: string, key: string): Promise<Blob> {
  return postBlob('entries/file', { id, key });
}
