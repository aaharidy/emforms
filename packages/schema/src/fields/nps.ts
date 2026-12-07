/**
 * core/nps
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of a Net Promoter Score field (0-10). */
export interface NpsSettings {
  /** Text under 0. */
  lowLabel?: string;
  /** Text under 10. */
  highLabel?: string;
}

/** Answer: integer 0 to 10. */
export type NpsValue = number;

/** Zod schema of `core/nps` settings. */
export const npsSettingsSchema = z.strictObject({
  lowLabel: shortTextSchema.exactOptional(),
  highLabel: shortTextSchema.exactOptional(),
});

/** Settings of a new NPS field. */
export const NPS_DEFAULTS: NpsSettings = { lowLabel: 'Not likely', highLabel: 'Very likely' };
