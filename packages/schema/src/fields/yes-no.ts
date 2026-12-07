/**
 * core/yes_no
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of a yes/no field. */
export interface YesNoSettings {
  /** Label of the yes button. */
  yesLabel?: string;
  /** Label of the no button. */
  noLabel?: string;
}

/** Answer of a yes/no field. */
export type YesNoValue = boolean;

/** Zod schema of `core/yes_no` settings. */
export const yesNoSettingsSchema = z.strictObject({
  yesLabel: shortTextSchema.exactOptional(),
  noLabel: shortTextSchema.exactOptional(),
});

/** Settings of a new yes/no field. */
export const YES_NO_DEFAULTS: YesNoSettings = {};
