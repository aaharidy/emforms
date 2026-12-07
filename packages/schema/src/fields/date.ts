/**
 * core/date
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { isIsoDate } from '../answers/formats';

/** Settings of a date field. */
export interface DateSettings {
  /** Date only or date and time. */
  format: 'date' | 'datetime';
  /** Earliest allowed, `YYYY-MM-DD`. */
  min?: string;
  /** Latest allowed, `YYYY-MM-DD`. */
  max?: string;
}

/** Answer: `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`. */
export type DateValue = string;

/** A real `YYYY-MM-DD` date. */
const isoDate = z.string().refine(isIsoDate, { message: 'Use a real date as YYYY-MM-DD.' });

/** Zod schema of `core/date` settings. */
export const dateSettingsSchema = z
  .strictObject({
    format: z.enum(['date', 'datetime']),
    min: isoDate.exactOptional(),
    max: isoDate.exactOptional(),
  })
  .refine((s) => s.min === undefined || s.max === undefined || s.min <= s.max, {
    message: 'min must not be after max.',
    path: ['min'],
  });

/** Settings of a new date field. */
export const DATE_DEFAULTS: DateSettings = { format: 'date' };
