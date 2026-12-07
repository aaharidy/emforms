/**
 * Zod Primitives
 *
 * Small building blocks shared by every definition schema. Codes go in `params.code` (see `issues.ts`).
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { EXT_KEY_PATTERN, ID_PATTERN, RESERVED_IDS, TYPE_ID_PATTERN } from '../ids';
import { MAX_BODY_CHARS, MAX_LABEL_CHARS } from '../limits';
import { hasControlChars, isHttpUrl, isRelativePath, isSafeLinkUrl } from '../answers/formats';

/** Field, option, rule or ending id. */
export const idSchema = z
  .string()
  .regex(ID_PATTERN, { message: 'Use 1-31 lower-case letters, digits or _ and start with a letter.' })
  .refine((v) => !RESERVED_IDS.includes(v), { message: '"end" is reserved for jumps to the end.' })
  .describe('Stable id: ^[a-z][a-z0-9_]{0,30}$, frozen after the first publish.');

/** Namespaced type id (`core/email`, `pro/payment`). */
export const typeIdSchema = z
  .string()
  .regex(TYPE_ID_PATTERN, { message: 'Use "<vendor>/<name>", e.g. "core/email".' })
  .describe('Namespaced id "<vendor>/<name>".');

/** Plain text with no control characters, trimmed length checked. */
export function textSchema(max: number, min = 0): z.ZodString {
  return z
    .string()
    .min(min)
    .max(max)
    .refine((v) => !hasControlChars(v), { message: 'Remove control characters.' });
}

/** Label text: inline markup + recall tokens, never raw HTML (it is escaped on output). */
export const labelSchema = textSchema(MAX_LABEL_CHARS, 1).describe(
  'Question text. Inline markup: **bold**, _italic_, [link](https://...), {{answer:<fieldId>}}.',
);

/** Optional short text such as a placeholder or button label. */
export const shortTextSchema = textSchema(200);

/** Longer body text (descriptions, statements, endings). */
export const bodySchema = textSchema(MAX_BODY_CHARS);

/** Add-on data keyed by add-on id; core never reads it. */
export const extSchema = z
  .record(z.string().regex(EXT_KEY_PATTERN), z.unknown())
  .describe('Add-on data keyed by add-on id. Core never reads it.');

/** Absolute http(s) URL. */
export const httpUrlSchema = z.string().refine(isHttpUrl, { message: 'Use a full http:// or https:// address.' });

/** Redirect target: same-site path or http(s) URL. */
export const redirectUrlSchema = z
  .string()
  .max(2048)
  .refine((v) => isRelativePath(v) || isHttpUrl(v), { message: 'Use a path like /thanks or a full https:// address.' });

/** Image URL for cards: http(s) or same-site path. */
export const imageUrlSchema = z
  .string()
  .max(2048)
  .refine((v) => isRelativePath(v) || isHttpUrl(v), { message: 'Use an https:// image address or a site path.' });

/** Link URL inside markup (http(s), mailto, relative). */
export const linkUrlSchema = z.string().refine(isSafeLinkUrl, { message: 'Links must be http(s), mailto or a path.' });
