/**
 * core/hidden
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_SHORT_TEXT_CHARS } from '../limits';
import { textSchema } from '../zod/primitives';

/** Settings of a hidden field (UTM tags, campaign ids). */
export interface HiddenSettings {
  /** Fixed value, or the query parameter to read. */
  source: 'static' | 'query';
  /** Value when `source` is `static`. */
  defaultValue?: string;
  /** Query parameter name when `source` is `query`. */
  param?: string;
}

/** Answer of a hidden field. */
export type HiddenValue = string;

/** Zod schema of `core/hidden` settings. */
export const hiddenSettingsSchema = z
  .strictObject({
    source: z.enum(['static', 'query']),
    defaultValue: textSchema(MAX_SHORT_TEXT_CHARS).exactOptional(),
    param: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/, { message: 'Use a query parameter name like utm_source.' })
      .exactOptional(),
  })
  .refine((s) => s.source !== 'query' || s.param !== undefined, {
    message: 'A query hidden field needs param.',
    path: ['param'],
  });

/** Settings of a new hidden field. */
export const HIDDEN_DEFAULTS: HiddenSettings = { source: 'query', param: 'utm_source' };
