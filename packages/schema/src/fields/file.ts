/**
 * core/file
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_FILE_BYTES, MAX_FILES_PER_FIELD } from '../limits';
import type { FileRef } from '../types/entry';
import { REFUSED_FILE_TYPES } from './catalog';

/** Settings of a file upload field. Disabled when no private store is set. */
export interface FileSettings {
  /** Allowed MIME types or extensions (`application/pdf`, `.docx`). SVG/HTML/XML/JS are always refused. */
  accept: string[];
  /** Max bytes per file, up to 8 MiB (8,388,608). */
  maxBytes: number;
  /** Max files for this field. */
  maxFiles: number;
}

/** Answer: stored file references. */
export type FileValue = FileRef[];

/** One accept entry: `type/subtype`, `type/*` or `.ext`. */
const acceptEntry = z
  .string()
  .regex(/^(?:[a-z]+\/(?:\*|[a-z0-9.+-]+)|\.[a-z0-9]{1,10})$/, {
    message: 'Use a MIME type (image/png, image/*) or .ext.',
  })
  .refine((v) => !REFUSED_FILE_TYPES.includes(v), { message: 'SVG, HTML, XML, JS and EXE files are never accepted.' });

/** Zod schema of `core/file` settings. */
export const fileSettingsSchema = z.strictObject({
  accept: z.array(acceptEntry).min(1).max(30),
  maxBytes: z.int().min(1).max(MAX_FILE_BYTES),
  maxFiles: z.int().min(1).max(MAX_FILES_PER_FIELD),
});

/** Settings of a new file field (PDF and images, 8 MiB, one file). */
export const FILE_DEFAULTS: FileSettings = {
  accept: ['application/pdf', 'image/png', 'image/jpeg'],
  maxBytes: MAX_FILE_BYTES,
  maxFiles: 1,
};
