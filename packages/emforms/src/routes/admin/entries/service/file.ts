/**
 * Entries: File Download
 *
 * Reads one stored file of an entry from the private file store, for the drawer's download button.
 */

/**
 * Internal Dependencies
 */
import { MAX_FILE_BYTES, type EntryFile } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { FilesDisabledError, FileTooLargeError } from '@/engine';
import { NotFoundError } from '@/routes/admin/shared/errors';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';

/** Types a raw plugin response may not carry; they download as plain bytes. */
const ACTIVE_TYPE = /html|javascript|ecmascript|css|svg|xml/i;

/** One file ready to send. */
export interface EntryFileDownload {
  /** The file record on the entry. */
  file: EntryFile;
  /** Bytes from the store. */
  bytes: Uint8Array;
  /** Content type to send (active types become `application/octet-stream`). */
  contentType: string;
}

/** Content type for the response; never one a browser could run. */
export function safeContentType(type: string): string {
  return !type || ACTIVE_TYPE.test(type) ? 'application/octet-stream' : type;
}

/**
 * Reads a file that belongs to the entry; a key not listed on the entry is "not found", so no other key is readable.
 * DB: 1 query (the entry) + 1 store read.
 */
export async function readEntryFile(
  repo: AdminRepository,
  deps: EngineDeps,
  id: string,
  key: string,
): Promise<EntryFileDownload> {
  if (!deps.files) throw new FilesDisabledError('No private file store is set up, so files cannot be downloaded.');
  const entry = await repo.entries.get(id);
  if (!entry) throw new NotFoundError('This entry no longer exists.');
  const file = entry.files.find((f) => f.key === key);
  if (!file) throw new NotFoundError('This file is not part of the entry.');
  if (file.size > MAX_FILE_BYTES) throw new FileTooLargeError('Files over 8 MiB cannot be downloaded here.');
  const stored = await deps.files.get(key);
  if (!stored) throw new NotFoundError('The file is no longer in the file store.');
  if (stored.bytes.byteLength > MAX_FILE_BYTES)
    throw new FileTooLargeError('Files over 8 MiB cannot be downloaded here.');
  return { file, bytes: stored.bytes, contentType: safeContentType(file.contentType || stored.contentType) };
}
