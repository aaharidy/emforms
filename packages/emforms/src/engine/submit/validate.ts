/**
 * Submit Validate Step
 *
 * Builds file refs (inline no-JS files get their final key now, bytes are stored only on success; JS uploads are read
 * from KV), then runs the schema's single check `validateSubmission` (logic on the server, hidden answers dropped).
 */

/**
 * Internal Dependencies
 */
import {
  type Answers,
  type EntryFile,
  type FileRef,
  type FormDefinition,
  type Id,
  validateSubmission,
} from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { type ResolvedUploads, resolveUploads } from '@/engine/files';
import { dayKey } from '@/engine/time';
import { fileKey } from '@/files/keys';
import { cleanFilename, sniffFile } from '@/files/sniff';
import { newUploadId, sha256Hex } from '@/security';
import type { ParsedSubmit } from './parse';

/** An inline file with its final store key (bytes written only when the submit is accepted). */
export interface CheckedFile {
  /** Field id. */
  fieldId: Id;
  /** Upload id it gets. */
  uploadId: string;
  /** Entry file ref (final key). */
  file: EntryFile;
  /** Bytes. */
  bytes: Uint8Array;
}

/** Output of the validate step. */
export interface Validated {
  /** Visible, valid answers (file fields hold `FileRef[]`). */
  answers: Answers;
  /** Inline files of visible file fields. */
  files: CheckedFile[];
  /** Pending JS uploads of visible file fields. */
  uploads: ResolvedUploads;
  /** Field errors: field id → code. */
  errors: Record<Id, string>;
  /** Ending picked by logic, or null for the default. */
  ending: Id | null;
}

/** Upload ids a field carries (JS answers or no-JS `_kept.<id>`). */
function uploadIdsFor(parsed: ParsedSubmit, id: Id): string[] {
  const raw = parsed.js ? parsed.answers[id] : parsed.uploads[id];
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' && raw ? [raw] : [];
  return list.filter((x): x is string => typeof x === 'string' && /^upl_[0-9A-Z]{26}$/.test(x)).slice(0, 20);
}

/** Sniffs inline files; refused active types become a field error. */
async function inlineRefs(
  deps: EngineDeps,
  formId: string,
  fieldId: Id,
  parsed: ParsedSubmit,
  out: CheckedFile[],
): Promise<string | null> {
  const now = deps.clock.now();
  for (const f of parsed.files[fieldId] ?? []) {
    const filename = cleanFilename(f.filename);
    const sniff = sniffFile(f.bytes, filename, []);
    if (!sniff.ok) return 'FILE_TYPE_NOT_ALLOWED';
    const uploadId = newUploadId(now);
    const file: EntryFile = {
      fieldId,
      key: fileKey(formId, dayKey(now), uploadId),
      filename,
      contentType: sniff.type,
      size: f.bytes.byteLength,
      sha256: await sha256Hex(f.bytes),
    };
    out.push({ fieldId, uploadId, file, bytes: f.bytes });
  }
  return null;
}

/** Validates one submit against the published definition. DB: 1 per JS upload id. */
export async function validateSubmit(
  deps: EngineDeps,
  formId: string,
  def: FormDefinition,
  parsed: ParsedSubmit,
  entryId: string | null,
): Promise<Validated> {
  const raw: Record<string, unknown> = { ...parsed.answers };
  const pre: Record<Id, string> = {};
  const files: CheckedFile[] = [];
  const wanted: Record<Id, string[]> = {};
  for (const f of def.fields) {
    if (f.type !== 'core/file') continue;
    const ids = uploadIdsFor(parsed, f.id);
    if (ids.length) wanted[f.id] = ids;
    const err = await inlineRefs(deps, formId, f.id, parsed, files);
    if (err) pre[f.id] = err;
    const hasAny = ids.length > 0 || (parsed.files[f.id]?.length ?? 0) > 0;
    if (hasAny && !deps.files) pre[f.id] = 'FILES_DISABLED';
    if (parsed.badFiles.includes(f.id)) pre[f.id] = 'FILE_NAME_INVALID';
  }
  const uploads = await resolveUploads(deps, formId, wanted, entryId);
  for (const f of def.fields) {
    if (f.type !== 'core/file') continue;
    const refs: FileRef[] = [
      ...files.filter((x) => x.fieldId === f.id).map((x) => x.file),
      ...uploads.files.filter((x) => x.fieldId === f.id),
    ].map(({ key, filename, contentType, size, sha256 }) => ({ key, filename, contentType, size, sha256 }));
    raw[f.id] = refs.length ? refs : undefined;
  }
  for (const [id, text] of Object.entries(parsed.others)) {
    if (raw[id] === '_other' || (Array.isArray(raw[id]) && (raw[id] as unknown[]).includes('_other'))) {
      const v = raw[id];
      raw[id] = Array.isArray(v) ? v.map((x) => (x === '_other' ? `other:${text}` : x)) : `other:${text}`;
    }
  }
  const res = validateSubmission(def, raw, { validators: deps.validators });
  const errors: Record<Id, string> = {};
  for (const e of res.errors) errors[e.fieldId] = e.code;
  for (const [id, code] of Object.entries({ ...uploads.errors, ...pre }))
    if (res.state.visible.has(id)) errors[id] = code;
  const visible = (id: Id) => res.state.visible.has(id);
  return {
    answers: res.answers,
    files: files.filter((x) => visible(x.fieldId)),
    uploads: {
      files: uploads.files.filter((x) => visible(x.fieldId)),
      claims: uploads.claims.filter((c) => visible(c.fieldId)),
      errors: uploads.errors,
    },
    errors,
    ending: res.state.ending,
  };
}
