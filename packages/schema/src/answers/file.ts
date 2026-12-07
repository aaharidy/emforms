/**
 * File Answers: core/file
 *
 * The engine stores the bytes and checks magic bytes; this checks the refs it builds against the settings.
 */

/**
 * Internal Dependencies
 */
import { REFUSED_FILE_TYPES } from '../fields/catalog';
import type { FileSettings } from '../fields/file';
import { MAX_FILE_BYTES } from '../limits';
import type { FileRef } from '../types/entry';
import type { Field } from '../types/field';
import { type AnswerResult, failAnswer, isBlank, okAnswer } from './result';

/** Lower-cased extension with the dot (`.pdf`), or empty. */
function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot <= 0 ? '' : filename.slice(dot).toLowerCase();
}

/** True when a file name + type passes `accept` and is not an always-refused type. */
export function isFileAccepted(
  settings: Partial<Pick<FileSettings, 'accept'>>,
  file: Pick<FileRef, 'filename' | 'contentType'>,
): boolean {
  const type = file.contentType.toLowerCase().split(';')[0]?.trim() ?? '';
  const ext = extensionOf(file.filename);
  if (REFUSED_FILE_TYPES.includes(type) || (ext !== '' && REFUSED_FILE_TYPES.includes(ext))) return false;
  return (settings.accept ?? []).some((a) => {
    const rule = a.toLowerCase();
    if (rule.startsWith('.')) return rule === ext;
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return rule === type;
  });
}

/** True for a well-formed file ref. */
function isFileRef(value: unknown): value is FileRef {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.key === 'string' &&
    v.key !== '' &&
    typeof v.filename === 'string' &&
    typeof v.contentType === 'string' &&
    typeof v.size === 'number' &&
    Number.isInteger(v.size) &&
    v.size >= 0 &&
    typeof v.sha256 === 'string' &&
    /^[0-9a-f]{64}$/.test(v.sha256)
  );
}

/** `core/file`: refs within maxFiles, maxBytes (never above 8 MiB) and accept. */
export function validateFile(field: Field, raw: unknown): AnswerResult {
  const s = field.settings as Partial<FileSettings>;
  if (isBlank(raw)) return okAnswer(null);
  const list = Array.isArray(raw) ? raw : [raw];
  if (!list.every(isFileRef)) return failAnswer('INVALID_TYPE');
  if (list.length > (s.maxFiles ?? 1)) return failAnswer('TOO_MANY_FILES');
  const max = Math.min(s.maxBytes ?? MAX_FILE_BYTES, MAX_FILE_BYTES);
  for (const f of list) {
    if (f.size > max) return failAnswer('FILE_TOO_LARGE');
    if (!isFileAccepted(s, f)) return failAnswer('FILE_TYPE_NOT_ALLOWED');
  }
  return okAnswer(
    list.map((f) => ({ key: f.key, filename: f.filename, contentType: f.contentType, size: f.size, sha256: f.sha256 })),
  );
}
