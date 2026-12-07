/**
 * MCP Tool Inputs
 *
 * One Zod schema per tool, `.describe()` on every field. `TOOL_INPUTS` is what agents see (the definition shape is
 * typed); `ROUTE_INPUTS` is what the route parses (the definition stays `unknown`, so the handler can answer with
 * path-based issues and fix hints instead of a bare 400).
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { definitionShapeSchema, SLUG_PATTERN } from '@emforms/schema';

/** Max items per MCP page. */
export const MCP_PAGE_MAX = 50;

/** Max length of an answer in MCP output. */
export const MCP_ANSWER_CHARS = 500;

/** Max days in one entries window. */
export const MCP_WINDOW_MAX_DAYS = 93;

/** Max days in one report. */
export const MCP_REPORT_MAX_DAYS = 366;

const formId = z
  .string()
  .regex(/^frm_[0-9A-Za-z]{10,40}$/)
  .describe('Form id from list_forms, e.g. "frm_01JD…".');
const entryId = z
  .string()
  .regex(/^ent_[0-9A-Za-z_-]{6,80}$/)
  .describe('Entry id from list_entries, e.g. "ent_01JD…".');
const cursor = z.string().max(512).optional().describe('Cursor from the previous page; omit for the first page.');
const limit = z.number().int().min(1).max(MCP_PAGE_MAX).optional().describe('Page size, 1–50 (default 20).');
const title = z.string().trim().min(1).max(200).describe('Admin title, e.g. "Contact us".');
const slug = z
  .string()
  .regex(SLUG_PATTERN)
  .optional()
  .describe('URL slug: lower-case letters, digits and dashes, e.g. "contact-us". Made from the title when omitted.');
const isoTime = z.iso.datetime({ offset: false }).describe('UTC ISO time, e.g. "2026-11-01T00:00:00Z".');
const day = z.iso.date().describe('Day as YYYY-MM-DD (UTC), e.g. "2026-11-01".');
const status = z
  .enum(['new', 'read', 'spam', 'trash'])
  .optional()
  .describe('Inbox folder: "new" (default), "read", "spam" or "trash".');

/** Definition as agents see it: the full field shape. */
const toolDefinition = definitionShapeSchema.describe(
  'FormDefinition JSON: { fields, logic, endings, display }. Field ids match ^[a-z][a-z0-9_]{0,30}$ (e.g. "q_email").',
);

/** Definition as the route reads it (checked by the handler). */
const routeDefinition = z.unknown().describe('FormDefinition JSON.');

/** Builds the create/update shapes for one definition schema. */
function writeInputs<D extends z.ZodType>(definition: D) {
  return {
    create: z.strictObject({
      title,
      slug,
      definition: definition.optional().describe('Fields, logic and endings; an empty form when omitted.'),
    }),
    update: z.strictObject({
      formId,
      title: title.optional(),
      definition: definition.optional().describe('Replaces the whole draft definition.'),
    }),
  };
}

const toolWrites = writeInputs(toolDefinition);
const routeWrites = writeInputs(routeDefinition);

/** Inputs shared by the tool and the route. */
const shared = {
  list_forms: z.strictObject({ cursor, limit }),
  get_form: z.strictObject({ formId }),
  publish_form: z.strictObject({ formId }),
  list_entries: z.strictObject({
    formId,
    status,
    from: isoTime.describe('Window start (inclusive), UTC ISO time.'),
    to: isoTime.describe('Window end (exclusive), UTC ISO time; at most 93 days after `from`.'),
    cursor,
    limit,
    includePii: z
      .boolean()
      .optional()
      .describe('Show answers of personal-data fields (needs a role that may view entries). Default false.'),
  }),
  get_entry: z.strictObject({
    entryId,
    includePii: z.boolean().optional().describe('Show answers of personal-data fields. Default false.'),
  }),
  get_form_report: z.strictObject({
    formId,
    from: day.optional().describe('First day (UTC); default 29 days before `to`.'),
    to: day.optional().describe('Last day (UTC, inclusive); default today. At most 366 days in total.'),
  }),
  delete_entries: z.strictObject({
    ids: z.array(entryId).min(1).max(MCP_PAGE_MAX).describe('Entry ids to delete for good (1–50).'),
  }),
};

/** Tool names. */
export type McpToolName = keyof typeof shared | 'create_form' | 'update_form_draft';

/** Inputs agents see. */
export const TOOL_INPUTS = { ...shared, create_form: toolWrites.create, update_form_draft: toolWrites.update };

/** Inputs routes parse. */
export const ROUTE_INPUTS = { ...shared, create_form: routeWrites.create, update_form_draft: routeWrites.update };

/** Parsed route input of one tool. */
export type McpInput<N extends McpToolName> = z.output<(typeof ROUTE_INPUTS)[N]>;
