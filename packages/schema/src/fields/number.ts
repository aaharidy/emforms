/**
 * core/number
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of a number field. */
export interface NumberSettings {
  /** Placeholder text. */
  placeholder?: string;
  /** Smallest allowed value. */
  min?: number;
  /** Largest allowed value. */
  max?: number;
  /** Step (1 = integers). */
  step?: number;
  /** Unit shown after the input, e.g. `kg`. */
  unit?: string;
}

/** Answer of a number field. */
export type NumberValue = number;

/** Finite number inside the safe integer range. */
const finite = z.number().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);

/** Zod schema of `core/number` settings. */
export const numberSettingsSchema = z
  .strictObject({
    placeholder: shortTextSchema.exactOptional(),
    min: finite.exactOptional(),
    max: finite.exactOptional(),
    step: z.number().positive().max(1_000_000).exactOptional(),
    unit: z.string().max(20).exactOptional(),
  })
  .refine((s) => s.min === undefined || s.max === undefined || s.min <= s.max, {
    message: 'min must not be larger than max.',
    path: ['min'],
  });

/** Settings of a new number field. */
export const NUMBER_DEFAULTS: NumberSettings = {};
