/**
 * core/scale
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of an opinion / linear scale. */
export interface ScaleSettings {
  /** First value, 0 or 1. */
  min: 0 | 1;
  /** Last value, up to 10. */
  max: number;
  /** Text under the first value. */
  lowLabel?: string;
  /** Text under the last value. */
  highLabel?: string;
}

/** Answer: integer from `min` to `max`. */
export type ScaleValue = number;

/** Zod schema of `core/scale` settings. */
export const scaleSettingsSchema = z.strictObject({
  min: z.union([z.literal(0), z.literal(1)]),
  max: z.int().min(2).max(10),
  lowLabel: shortTextSchema.exactOptional(),
  highLabel: shortTextSchema.exactOptional(),
});

/** Settings of a new scale field. */
export const SCALE_DEFAULTS: ScaleSettings = { min: 1, max: 5 };
