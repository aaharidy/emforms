/**
 * core/long_text
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_LONG_TEXT_CHARS } from '../limits';
import { shortTextSchema } from '../zod/primitives';

/** Settings of a multi-line text field. */
export interface LongTextSettings {
  /** Placeholder text. */
  placeholder?: string;
  /** Maximum characters (hard cap 10,000). */
  maxLength?: number;
  /** Visible rows. */
  rows?: number;
}

/** Answer of a long text field. */
export type LongTextValue = string;

/** Zod schema of `core/long_text` settings. */
export const longTextSettingsSchema = z.strictObject({
  placeholder: shortTextSchema.exactOptional(),
  maxLength: z.int().min(1).max(MAX_LONG_TEXT_CHARS).exactOptional(),
  rows: z.int().min(2).max(20).exactOptional(),
});

/** Settings of a new long text field. */
export const LONG_TEXT_DEFAULTS: LongTextSettings = { rows: 4 };
