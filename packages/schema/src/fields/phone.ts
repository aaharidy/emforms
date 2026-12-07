/**
 * core/phone
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of a phone field (pii by default). */
export interface PhoneSettings {
  /** Placeholder text. */
  placeholder?: string;
  /** ISO 3166-1 alpha-2 country used for display hints. */
  defaultCountry?: string;
}

/** Answer of a phone field (as typed, trimmed). */
export type PhoneValue = string;

/** Zod schema of `core/phone` settings. */
export const phoneSettingsSchema = z.strictObject({
  placeholder: shortTextSchema.exactOptional(),
  defaultCountry: z
    .string()
    .regex(/^[A-Z]{2}$/, { message: 'Use a 2-letter country code, e.g. "EG".' })
    .exactOptional(),
});

/** Settings of a new phone field. */
export const PHONE_DEFAULTS: PhoneSettings = {};
