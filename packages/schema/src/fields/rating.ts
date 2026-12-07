/**
 * core/rating
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/** Settings of a rating field. */
export interface RatingSettings {
  /** Highest rating, 3 to 10. */
  max: number;
  /** Icon shape. */
  icon: 'star' | 'heart' | 'thumb';
}

/** Answer: 1 to `max`. */
export type RatingValue = number;

/** Zod schema of `core/rating` settings. */
export const ratingSettingsSchema = z.strictObject({
  max: z.int().min(3).max(10),
  icon: z.enum(['star', 'heart', 'thumb']),
});

/** Settings of a new rating field. */
export const RATING_DEFAULTS: RatingSettings = { max: 5, icon: 'star' };
