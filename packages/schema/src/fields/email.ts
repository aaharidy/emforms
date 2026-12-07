/**
 * core/email
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of an email field (pii by default). */
export interface EmailSettings {
  /** Placeholder text. */
  placeholder?: string;
}

/** Answer of an email field (trimmed; domain lower-cased). */
export type EmailValue = string;

/** Zod schema of `core/email` settings. */
export const emailSettingsSchema = z.strictObject({ placeholder: shortTextSchema.exactOptional() });

/** Settings of a new email field. */
export const EMAIL_DEFAULTS: EmailSettings = {};
