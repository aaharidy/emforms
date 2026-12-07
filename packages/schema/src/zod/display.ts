/**
 * Display, Ending and i18n Zod Schemas
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_LABEL_CHARS } from '../limits';
import { COLOR_SCHEMES, THEME_TOKENS, type Ending, type FormDisplay, type ThemeRef } from '../types/display';
import type { FormI18n } from '../types/i18n';
import { bodySchema, idSchema, redirectUrlSchema, shortTextSchema, textSchema, typeIdSchema } from './primitives';

/** One theme token value: a short CSS value, no braces, semicolons or angle brackets. */
const tokenValue = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[^{}<>;\\]*$/, { message: 'Use a plain CSS value (no ; { } < >).' });

/** Theme reference. */
export const themeRefSchema: z.ZodType<ThemeRef> = z.strictObject({
  id: typeIdSchema.describe('Theme id from defineTheme(), e.g. core/default.'),
  tokens: z.partialRecord(z.enum(THEME_TOKENS), tokenValue).exactOptional(),
  scheme: z.enum(COLOR_SCHEMES).exactOptional().describe('light (default), dark, or auto (follows the visitor).'),
});

/** Display settings. */
export const displaySchema: z.ZodType<FormDisplay> = z.strictObject({
  mode: z.enum(['classic', 'conversational']),
  layout: z.enum(['inline', 'fullpage']),
  theme: themeRefSchema,
  progress: z.enum(['none', 'bar', 'steps']),
  labels: z.strictObject({
    submit: textSchema(60, 1),
    next: textSchema(60, 1),
    back: textSchema(60, 1),
  }),
});

/** One ending screen. */
export const endingSchema: z.ZodType<Ending> = z.strictObject({
  id: idSchema,
  title: textSchema(MAX_LABEL_CHARS, 1),
  body: bodySchema,
  redirectUrl: redirectUrlSchema.exactOptional(),
});

/** Translation overlay (keys are checked against the form by the semantic check). */
export const i18nSchema: z.ZodType<FormI18n> = z.strictObject({
  default: z.string().min(2).max(35),
  translations: z.record(z.string().min(2).max(35), z.record(z.string().max(120), shortTextSchema.or(bodySchema))),
}) as z.ZodType<FormI18n>;
