/**
 * acceptUpload (JS path, ARCHITECTURE §6.5)
 *
 * One file per call, ≤ 8 MiB, buffered. In-memory limiter before any write, magic-byte check, per-form daily byte
 * cap (guarded `updateIf`), then the private store + a pending KV record claimed later by `submit`.
 */

/**
 * Internal Dependencies
 */
import { type FileSettings, MAX_FILE_BYTES, UPLOAD_TTL_MS } from '@emforms/schema';
import type { EngineDeps, RequestInfo } from '@/engine/deps';
import {
  FileTooLargeError,
  FileTypeRefusedError,
  FilesDisabledError,
  FormNotFoundError,
  InvalidRequestError,
  RateLimitedError,
  TokenInvalidError,
  UploadQuotaError,
} from '@/engine/errors';
import type { StoredUpload } from '@/engine/files';
import { allowHit, callerKey } from '@/engine/limits/memory';
import { dayKey, iso, MINUTE_MS } from '@/engine/time';
import { fileKey } from '@/files/keys';
import { cleanFilename, sniffFile } from '@/files/sniff';
import { ipHash, newUploadId, sha256Hex, verifyToken } from '@/security';

/** Uploads per caller per minute (per isolate). */
const UPLOADS_PER_MINUTE = 20;

/** One upload call. */
export interface UploadInput {
  /** File bytes. */
  bytes: Uint8Array;
  /** Form token. */
  token: string;
  /** File field id. */
  fieldId: string;
  /** Original file name (header, URI-encoded). */
  filename: string;
}

/** Stores one file and returns its pending upload id. DB: ≤ 3 warm (revision cached, byte cap, KV record). */
export async function acceptUpload(
  deps: EngineDeps,
  input: UploadInput,
  request: RequestInfo,
): Promise<{ uploadId: string }> {
  const token = await verifyToken(deps.keys, input.token);
  if (!token) throw new TokenInvalidError('Invalid form token');
  const now = deps.clock.now();
  if (
    !allowHit(
      callerKey('upload', token.formId, await ipHash(deps.keys, request.ip)),
      UPLOADS_PER_MINUTE,
      MINUTE_MS,
      now,
    )
  ) {
    throw new RateLimitedError('Too many uploads, try again in a minute');
  }
  const store = deps.files;
  if (!store) throw new FilesDisabledError('File uploads are turned off on this site');
  if (input.bytes.byteLength === 0) throw new InvalidRequestError('Empty file');
  const rev = token.rev || (await deps.repo.forms.get(token.formId))?.publishedRev || 0;
  const revision = rev ? await deps.repo.revisions.get(token.formId, rev) : null;
  if (!revision) throw new FormNotFoundError('Form not found');
  const field = revision.definition.fields.find((f) => f.id === input.fieldId && f.type === 'core/file');
  if (!field) throw new InvalidRequestError('Not a file field');
  const settings = field.settings as unknown as FileSettings;
  const size = input.bytes.byteLength;
  if (size > Math.min(settings.maxBytes || MAX_FILE_BYTES, MAX_FILE_BYTES))
    throw new FileTooLargeError('File is too large');
  const filename = cleanFilename(input.filename);
  const sniff = sniffFile(input.bytes, filename, settings.accept ?? []);
  if (!sniff.ok) throw new FileTypeRefusedError('File type is not allowed');
  const day = dayKey(now);
  if (!(await deps.repo.counters.incrementIfBelow(token.formId, day, 'ub', deps.config.uploadBytesPerDay, size))) {
    throw new UploadQuotaError('Daily upload limit of this form is reached');
  }
  const uploadId = newUploadId(now);
  const key = fileKey(token.formId, day, uploadId);
  await store.put(key, input.bytes, sniff.type);
  const value: StoredUpload = {
    formId: token.formId,
    fieldId: field.id,
    key,
    size,
    createdAt: iso(now),
    claimedBy: null,
    expiresAt: iso(now + UPLOAD_TTL_MS),
    filename,
    contentType: sniff.type,
    sha256: await sha256Hex(input.bytes),
  };
  await deps.repo.shortLived.putUpload(uploadId, value);
  return { uploadId };
}
