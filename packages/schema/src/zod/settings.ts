/**
 * Private Form Settings Zod Schemas
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { isEmail } from '../answers/formats';
import {
  MAX_BODY_CHARS,
  MAX_INTEGRATIONS,
  MAX_NOTIFY_RECIPIENTS,
  MAX_NOTIFY_RULES,
  MAX_RETENTION_DAYS,
} from '../limits';
import type { FormSettings, IntegrationUse, MapSource, NotifyRule, SpamSettings } from '../types/settings';
import { conditionSchema } from './logic';
import { extSchema, idSchema, textSchema, typeIdSchema } from './primitives';

/** One email address. */
const emailSchema = z.string().max(254).refine(isEmail, { message: 'Use a valid email address.' });

/** Subject line (recall tokens allowed). */
const subjectSchema = textSchema(200, 1);

/** One notification rule. */
export const notifyRuleSchema: z.ZodType<NotifyRule> = z.strictObject({
  to: z.array(emailSchema).min(1).max(MAX_NOTIFY_RECIPIENTS),
  subject: subjectSchema,
  replyToField: idSchema.exactOptional(),
  includeAnswers: z.boolean(),
});

/** Autoresponder. */
export const autoresponderSchema = z.strictObject({
  toField: idSchema,
  subject: subjectSchema,
  body: textSchema(MAX_BODY_CHARS, 1),
});

/** One mapping source (Pro mapping). */
const mapSourceSchema: z.ZodType<MapSource> = z.union([
  z.strictObject({ field: idSchema }),
  z.strictObject({ value: z.string().max(1000) }),
  z.strictObject({ template: textSchema(MAX_BODY_CHARS) }),
]);

/** One integration use. */
export const integrationUseSchema: z.ZodType<IntegrationUse> = z.strictObject({
  id: idSchema,
  integration: typeIdSchema,
  connectionId: z
    .string()
    .regex(/^con_[0-9A-Za-z]{10,40}$/)
    .nullable(),
  action: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/),
  resource: z.string().max(200).exactOptional(),
  mapping: z.record(z.string().max(120), mapSourceSchema).exactOptional(),
  when: conditionSchema.exactOptional(),
  excludePii: z.boolean().exactOptional(),
  enabled: z.boolean(),
});

/** Spam layers. */
export const spamSettingsSchema: z.ZodType<SpamSettings> = z.strictObject({
  turnstile: z.boolean(),
  honeypot: z.boolean(),
  minFillMs: z.int().min(0).max(120_000),
});

/** Private settings of one form. */
export const formSettingsSchema: z.ZodType<FormSettings> = z.strictObject({
  notify: z.array(notifyRuleSchema).max(MAX_NOTIFY_RULES),
  autoresponder: autoresponderSchema.exactOptional(),
  integrations: z.array(integrationUseSchema).max(MAX_INTEGRATIONS),
  spam: spamSettingsSchema,
  retentionDays: z.int().min(1).max(MAX_RETENTION_DAYS).nullable(),
  ext: extSchema.exactOptional().describe('Add-on settings keyed by add-on id (Pro: caps, schedule, partials).'),
});
