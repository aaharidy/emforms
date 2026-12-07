/**
 * Official Forms Plugin Shapes (`@emdash-cms/plugin-forms` 0.2.x, plugin id `emdash-forms`)
 *
 * What its private `forms/list` and `submissions/list` routes return. Parsed loosely (unknown keys dropped), so a
 * newer version with extra keys still imports.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/** Plugin id of the official forms plugin. */
export const OFFICIAL_PLUGIN_ID = 'emdash-forms';

/** Field types the official plugin knows. */
export const OFFICIAL_FIELD_TYPES = [
  'text',
  'email',
  'textarea',
  'number',
  'tel',
  'url',
  'date',
  'select',
  'radio',
  'checkbox',
  'checkbox-group',
  'file',
  'hidden',
] as const;

const optionSchema = z.object({ label: z.string().max(1000), value: z.string().max(1000) });

const fieldSchema = z.object({
  id: z.string().max(200).optional(),
  type: z.string().max(40),
  label: z.string().max(1000).default(''),
  name: z.string().min(1).max(200),
  placeholder: z.string().max(1000).optional(),
  helpText: z.string().max(5000).optional(),
  required: z.boolean().default(false),
  validation: z
    .object({
      minLength: z.number().optional(),
      maxLength: z.number().optional(),
      min: z.number().optional(),
      max: z.number().optional(),
      pattern: z.string().max(1000).optional(),
      patternMessage: z.string().max(1000).optional(),
      accept: z.string().max(1000).optional(),
      maxFileSize: z.number().optional(),
    })
    .optional(),
  options: z.array(optionSchema).max(500).optional(),
  defaultValue: z.string().max(5000).optional(),
  width: z.enum(['full', 'half']).optional(),
  condition: z
    .object({ field: z.string().max(200), op: z.string().max(20), value: z.string().max(1000).optional() })
    .optional(),
});

const settingsSchema = z.object({
  confirmationMessage: z.string().max(5000).default(''),
  redirectUrl: z.string().max(2000).optional(),
  notifyEmails: z.array(z.string().max(320)).max(50).default([]),
  digestEnabled: z.boolean().default(false),
  digestHour: z.number().optional(),
  autoresponder: z.object({ subject: z.string().max(1000), body: z.string().max(10_000) }).optional(),
  webhookUrl: z.string().max(2000).optional(),
  retentionDays: z.number().default(0),
  spamProtection: z.enum(['none', 'honeypot', 'turnstile']).default('honeypot'),
  submitLabel: z.string().max(200).default('Submit'),
  nextLabel: z.string().max(200).optional(),
  prevLabel: z.string().max(200).optional(),
});

/** One official form (`forms/list` item). */
export const officialFormSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(1000),
  slug: z.string().max(200),
  pages: z.array(z.object({ title: z.string().max(1000).optional(), fields: z.array(fieldSchema).max(250) })).max(50),
  settings: settingsSchema,
  status: z.string().max(20).default('active'),
  submissionCount: z.number().default(0),
  createdAt: z.string().max(40).optional(),
});

/** One official submission (`submissions/list` item). */
export const officialSubmissionSchema = z.object({
  id: z.string().min(1).max(100),
  formId: z.string().min(1).max(100),
  data: z.record(z.string(), z.unknown()).default({}),
  files: z.array(z.object({ fieldName: z.string() }).loose()).optional(),
  status: z.string().max(20).default('new'),
  starred: z.boolean().default(false),
  notes: z.string().optional(),
  createdAt: z.string().max(40),
  meta: z.object({ country: z.string().nullable().optional() }).loose().optional(),
});

/** Official form. */
export type OfficialForm = z.output<typeof officialFormSchema>;

/** Official field. */
export type OfficialField = OfficialForm['pages'][number]['fields'][number];

/** Official submission. */
export type OfficialSubmission = z.output<typeof officialSubmissionSchema>;
