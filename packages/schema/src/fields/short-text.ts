/**
 * core/short_text
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_SHORT_TEXT_CHARS } from '../limits';
import { shortTextSchema } from '../zod/primitives';

/** Settings of a one-line text field. */
export interface ShortTextSettings {
  /** Placeholder text. */
  placeholder?: string;
  /** Minimum characters. */
  minLength?: number;
  /** Maximum characters (default 255). */
  maxLength?: number;
  /** Browser autocomplete token, e.g. `name`, `organization`. */
  autocomplete?: string;
}

/** Answer of a short text field. */
export type ShortTextValue = string;

/** Zod schema of `core/short_text` settings. */
export const shortTextSettingsSchema = z
  .strictObject({
    placeholder: shortTextSchema.exactOptional(),
    minLength: z.int().min(0).max(MAX_SHORT_TEXT_CHARS).exactOptional(),
    maxLength: z.int().min(1).max(MAX_SHORT_TEXT_CHARS).exactOptional(),
    autocomplete: z
      .string()
      .regex(/^[a-z][a-z0-9 -]{0,63}$/)
      .exactOptional(),
  })
  .refine((s) => s.minLength === undefined || s.maxLength === undefined || s.minLength <= s.maxLength, {
    message: 'minLength must not be larger than maxLength.',
    path: ['minLength'],
  });

/** Settings of a new short text field. */
export const SHORT_TEXT_DEFAULTS: ShortTextSettings = {};
