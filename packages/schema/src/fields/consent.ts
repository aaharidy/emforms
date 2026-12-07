/**
 * core/consent
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_BODY_CHARS } from '../limits';
import { textSchema } from '../zod/primitives';

/** Settings of a consent checkbox (its text hash is stored with the entry). */
export interface ConsentSettings {
  /** Consent text (inline markup, links allowed). */
  text: string;
}

/** Answer: true when ticked (an unticked box stores no answer). */
export type ConsentValue = boolean;

/** Zod schema of `core/consent` settings. */
export const consentSettingsSchema = z.strictObject({ text: textSchema(MAX_BODY_CHARS, 1) });

/** Settings of a new consent field. */
export const CONSENT_DEFAULTS: ConsentSettings = { text: 'I agree to the privacy policy.' };
