/**
 * Route entries/file: downloads one file of an entry (raw, attachment, ≤ 8 MiB).
 */

/**
 * EmDash / Astro Dependencies
 */
import { pluginResponse } from 'emdash';

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { fileInput } from '../inputs';
import { type EntryFileDownload, readEntryFile } from '../service';

/** `filename*` (RFC 5987) plus an ASCII fallback for old clients. */
export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]|["\\]/g, '_') || 'file';
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** The raw download response; never cached, never sniffed. */
export function downloadResponse(dl: EntryFileDownload): unknown {
  return pluginResponse({
    status: 200,
    headers: {
      'content-type': dl.contentType,
      'content-disposition': contentDisposition(dl.file.filename),
      'content-length': String(dl.bytes.byteLength),
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
    body: { kind: 'bytes', value: dl.bytes },
  });
}

/** Route entries/file (POST JSON, so the store key never sits in a URL). */
export const entriesFileRoute = defineAdminRoute({
  method: 'POST',
  input: fileInput,
  action: 'entries.view',
  raw: true,
  run: async ({ repo, deps, input }) => downloadResponse(await readEntryFile(repo, deps, input.id, input.key)),
});
