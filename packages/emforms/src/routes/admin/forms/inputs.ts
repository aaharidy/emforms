/**
 * Forms Route Inputs
 *
 * Zod inputs of the forms routes. Field settings stay loose here; publish runs the full checks.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormSettings } from '@emforms/schema';

/** Form doc id. */
export const formId = z.string().regex(/^frm_[A-Za-z0-9]{10,40}$/, 'Unknown form id.');

/** Storage revision of the doc the client edited. */
const revision = z.string().min(1).max(200);

/** Loose object (field settings, ext). */
const record = z.record(z.string(), z.unknown());

/** One field. */
const fieldInput = z.looseObject({
  id: z.string().max(31),
  type: z.string().regex(/^[a-z0-9-]+\/[a-z0-9_-]+$/),
  typeVersion: z.number().int().min(1),
  label: z.string().max(2000),
  description: z.string().max(4000).optional(),
  required: z.boolean().optional(),
  width: z.enum(['full', 'half']).optional(),
  hiddenByDefault: z.boolean().optional(),
  pii: z.boolean().optional(),
  settings: record,
  ext: record.optional(),
});

/** Public definition (max 300 fields, 100 rules). */
export const definitionInput = z.looseObject({
  fields: z.array(fieldInput).max(300),
  logic: z
    .array(z.looseObject({ id: z.string().max(31), when: z.unknown(), then: z.array(z.unknown()).max(20) }))
    .max(100),
  endings: z
    .array(
      z.looseObject({
        id: z.string().max(31),
        title: z.string().max(500),
        body: z.string().max(4000),
        redirectUrl: z.string().max(2000).optional(),
      }),
    )
    .max(20),
  display: z.looseObject({
    mode: z.enum(['classic', 'conversational']),
    layout: z.enum(['inline', 'fullpage']),
    theme: z.looseObject({ id: z.string().max(80), tokens: z.record(z.string(), z.string().max(100)).optional() }),
    progress: z.enum(['none', 'bar', 'steps']),
    labels: z.object({ submit: z.string().max(60), next: z.string().max(60), back: z.string().max(60) }),
  }),
}) as unknown as z.ZodType<FormDefinition>;

/** Private settings. */
export const settingsInput = z.looseObject({
  notify: z
    .array(
      z.looseObject({
        to: z.array(z.email()).max(20),
        subject: z.string().max(300),
        replyToField: z.string().max(31).optional(),
        includeAnswers: z.boolean(),
      }),
    )
    .max(10),
  autoresponder: z
    .looseObject({ toField: z.string().max(31), subject: z.string().max(300), body: z.string().max(8000) })
    .optional(),
  integrations: z.array(z.looseObject({ id: z.string().max(31), enabled: z.boolean() })).max(50),
  spam: z.object({ turnstile: z.boolean(), honeypot: z.boolean(), minFillMs: z.number().int().min(0).max(60_000) }),
  retentionDays: z.number().int().min(1).max(3650).nullable(),
  ext: record.optional(),
}) as unknown as z.ZodType<FormSettings>;

/** `forms/get`, `forms/versions`, `forms/duplicate`, `forms/delete`, `forms/deliveries`. */
export const idInput = z.object({ id: formId });

/** `forms/stats`. */
export const statsInput = z.object({ ids: z.array(formId).min(1).max(10) });

/** `forms/create`. */
export const createInput = z.object({
  title: z.string().trim().min(1).max(200),
  template: z.string().max(80).nullable(),
  mode: z.enum(['classic', 'conversational']).optional(),
});

/** `forms/save-draft`. */
export const saveDraftInput = z.object({
  id: formId,
  revision,
  title: z.string().trim().min(1).max(200).optional(),
  slug: z.string().max(63).optional(),
  draft: definitionInput.optional(),
  settings: settingsInput.optional(),
});

/** `forms/publish`. */
export const publishInput = z.object({ id: formId, revision });

/** `forms/restore-version`. */
export const restoreInput = z.object({ id: formId, revision, rev: z.number().int().min(1) });

/** `forms/set-status`. */
export const statusInput = z.object({ id: formId, status: z.enum(['published', 'closed']) });
