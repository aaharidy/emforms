/**
 * Engine File Helpers
 *
 * Store inline (no-JS) files, resolve and claim JS uploads, and delete entry files. Files go only through `FileStore`.
 */

/**
 * Internal Dependencies
 */
import { type EntryFile, type Id, type PendingUploadValue, UPLOAD_TTL_MS } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { dayKey, iso } from '@/engine/time';
import type { CheckedFile } from '../submit/validate';

/** Code of a file over the form's daily upload byte cap. */
export const UPLOAD_QUOTA_CODE = 'UPLOAD_QUOTA_EXCEEDED';

/**
 * Charges inline no-JS files to the form's daily upload byte cap (same cap as the `upload` route).
 * False when over the cap. DB: 0 without files, else 1–4.
 */
export async function chargeInlineFiles(deps: EngineDeps, formId: string, files: CheckedFile[]): Promise<boolean> {
  const bytes = files.reduce((n, f) => n + f.bytes.byteLength, 0);
  if (bytes === 0) return true;
  const day = dayKey(deps.clock.now());
  return deps.repo.counters.incrementIfBelow(formId, day, 'ub', deps.config.uploadBytesPerDay, bytes);
}

/** One `UPLOAD_QUOTA_EXCEEDED` error per file field. */
export function quotaErrors(files: CheckedFile[]): Array<{ fieldId: Id; code: string }> {
  return [...new Set(files.map((f) => f.fieldId))].map((fieldId) => ({ fieldId, code: UPLOAD_QUOTA_CODE }));
}

/** Pending upload as stored in KV (contract value + the file facts an entry needs). */
export interface StoredUpload extends PendingUploadValue {
  /** Clean display name. */
  filename: string;
  /** Type from magic bytes. */
  contentType: string;
  /** Hex SHA-256. */
  sha256: string;
}

/** One stored inline file. */
export interface StoredFile {
  /** Upload id the file got. */
  uploadId: string;
  /** Entry file ref. */
  file: EntryFile;
}

/** Writes inline files (keys fixed at validate time); with `pending`, also as pending uploads (no-JS draft). */
export async function storeInlineFiles(
  deps: EngineDeps,
  formId: string,
  files: CheckedFile[],
  pending: boolean,
): Promise<StoredFile[]> {
  const store = deps.files;
  if (!store || files.length === 0) return [];
  const now = deps.clock.now();
  const out: StoredFile[] = [];
  for (const f of files) {
    await store.put(f.file.key, f.bytes, f.file.contentType);
    if (pending) {
      const value: StoredUpload = {
        formId,
        fieldId: f.fieldId,
        key: f.file.key,
        size: f.file.size,
        createdAt: iso(now),
        claimedBy: null,
        expiresAt: iso(now + UPLOAD_TTL_MS),
        filename: f.file.filename,
        contentType: f.file.contentType,
        sha256: f.file.sha256,
      };
      await deps.repo.shortLived.putUpload(f.uploadId, value);
    }
    out.push({ uploadId: f.uploadId, file: f.file });
  }
  return out;
}

/** Uploads resolved for one submit. */
export interface ResolvedUploads {
  /** Entry file refs. */
  files: EntryFile[];
  /** Claims to make after the entry insert. */
  claims: Array<{ uploadId: string; fieldId: Id; revision: string }>;
  /** Field errors (missing, foreign or already claimed uploads). */
  errors: Record<Id, string>;
}

/** Reads the pending uploads a submit names. DB: 1 per upload id. */
export async function resolveUploads(
  deps: EngineDeps,
  formId: string,
  uploads: Record<Id, string[]>,
  entryId: string | null,
): Promise<ResolvedUploads> {
  const out: ResolvedUploads = { files: [], claims: [], errors: {} };
  for (const [fieldId, ids] of Object.entries(uploads)) {
    for (const uploadId of ids) {
      const hit = await deps.repo.shortLived.getUpload(uploadId);
      const doc = hit?.doc as StoredUpload | undefined;
      const mine = doc && doc.formId === formId && doc.fieldId === fieldId;
      if (!hit || !doc || !mine || (doc.claimedBy !== null && doc.claimedBy !== entryId)) {
        out.errors[fieldId] = 'UPLOAD_NOT_FOUND';
        continue;
      }
      out.files.push({
        fieldId,
        key: doc.key,
        filename: doc.filename,
        contentType: doc.contentType,
        size: doc.size,
        sha256: doc.sha256,
      });
      if (doc.claimedBy === null) out.claims.push({ uploadId, fieldId, revision: hit.revision });
    }
  }
  return out;
}

/** Marks uploads as claimed by the entry. DB: 1 per claim. */
export async function claimUploads(
  deps: EngineDeps,
  claims: ResolvedUploads['claims'],
  entryId: string,
): Promise<void> {
  for (const c of claims) {
    const ok = await deps.repo.shortLived.claimUpload(c.uploadId, entryId, c.revision);
    if (!ok) deps.log.warn('upload claim lost', { entryId });
  }
}

/** Deletes the files of entries (entry delete, retention, GDPR). Missing files are ignored. */
export async function deleteEntryFiles(deps: EngineDeps, files: EntryFile[]): Promise<void> {
  if (!deps.files) return;
  for (const f of files) {
    try {
      await deps.files.delete(f.key);
    } catch {
      deps.log.warn('file delete failed', { code: 'FILE_DELETE' });
    }
  }
}
