/**
 * Stored Document Zod Schemas
 *
 * Shapes of `forms`, `form_revisions` and `entries` docs (after `migrate*()`), for reads and tests.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { isIsoTimestamp } from '../answers/formats';
import { SLUG_PATTERN } from '../ids';
import { MAX_LABEL_CHARS } from '../limits';
import type { EntryDoc } from '../types/entry';
import type { FormDefinition, FormDoc, FormRevision } from '../types/form';
import { definitionShapeSchema } from './definition';
import { idSchema, textSchema } from './primitives';
import { formSettingsSchema, spamSettingsSchema } from './settings';

/** UTC timestamp `2026-11-15T10:00:00.000Z`. */
export const timestampSchema = z.string().refine(isIsoTimestamp, { message: 'Use a UTC ISO timestamp.' });

/** Form slug. */
export const slugSchema = z.string().regex(SLUG_PATTERN, { message: 'Use lower-case letters, digits and dashes.' });

/** Definition shape typed as `FormDefinition`. */
const definition = definitionShapeSchema as unknown as z.ZodType<FormDefinition>;

/** `forms` doc. */
export const formDocSchema: z.ZodType<FormDoc> = z.strictObject({
  schemaVersion: z.literal(1),
  slug: slugSchema,
  title: textSchema(MAX_LABEL_CHARS, 1),
  status: z.enum(['draft', 'published', 'closed']),
  publishedRev: z.int().min(1).nullable(),
  draft: definition,
  settings: formSettingsSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  publishedAt: timestampSchema.nullable(),
});

/** `form_revisions` doc. */
export const formRevisionSchema: z.ZodType<FormRevision> = z.strictObject({
  schemaVersion: z.literal(1),
  formId: z.string().regex(/^frm_[0-9A-Za-z]{10,40}$/),
  rev: z.int().min(1),
  createdAt: timestampSchema,
  definition,
  spam: spamSettingsSchema,
});

/** One stored file ref. */
const fileRefSchema = z.strictObject({
  key: z.string().min(1).max(512),
  filename: z.string().max(255),
  contentType: z.string().max(255),
  size: z.int().min(0),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});

/** One stored answer value. */
export const answerValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.array(fileRefSchema),
  z.null(),
]);

/** `entries` doc. */
export const entryDocSchema: z.ZodType<EntryDoc> = z.strictObject({
  schemaVersion: z.int().min(1).exactOptional(),
  formId: z.string().regex(/^frm_[0-9A-Za-z]{10,40}$/),
  formRev: z.int().min(1),
  status: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
  spamReason: z.enum(['honeypot', 'too_fast', 'manual']).nullable(),
  starred: z.boolean(),
  createdAt: timestampSchema,
  expiresAt: timestampSchema.nullable(),
  subjectHash: z.string().max(128).nullable(),
  answers: z.record(idSchema, answerValueSchema),
  files: z.array(fileRefSchema.extend({ fieldId: idSchema })),
  meta: z.strictObject({
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .exactOptional(),
    device: z.enum(['mobile', 'tablet', 'desktop']).exactOptional(),
    durationMs: z.int().min(0).exactOptional(),
    source: z.enum(['block', 'component', 'page', 'import', 'api']).exactOptional(),
    lang: z.string().max(35).exactOptional(),
  }),
  consents: z.array(z.strictObject({ fieldId: idSchema, textHash: z.string().max(128), at: timestampSchema })),
  ext: z.record(z.string(), z.unknown()),
}) as unknown as z.ZodType<EntryDoc>;
