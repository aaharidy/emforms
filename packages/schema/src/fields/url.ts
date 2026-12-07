/**
 * core/url
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of a URL field. */
export interface UrlSettings {
  /** Placeholder text. */
  placeholder?: string;
}

/** Answer of a URL field (http or https only). */
export type UrlValue = string;

/** Zod schema of `core/url` settings. */
export const urlSettingsSchema = z.strictObject({ placeholder: shortTextSchema.exactOptional() });

/** Settings of a new URL field. */
export const URL_DEFAULTS: UrlSettings = {};
