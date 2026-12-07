/**
 * Ids and Id Prefixes
 *
 * Field, option, rule and ending ids become counter keys, so they must stay JSON-field-name safe.
 */

/** Pattern for field, option, logic-rule and ending ids (frozen after first publish). */
export const ID_PATTERN = /^[a-z][a-z0-9_]{0,30}$/;

/** EmDash rule for JSON field names used in deltas and indexes (`core/database/validate.ts`). */
export const JSON_FIELD_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/** Ids no field, option, rule or ending may use (`end` is the jump target "submit"). */
export const RESERVED_IDS: readonly string[] = ['end'];

/** Pattern for add-on ids and `ext` keys (same rule as `@emforms/sdk` `ADDON_ID_PATTERN`). */
export const EXT_KEY_PATTERN = /^[a-z][a-z0-9]{1,15}$/;

/** Pattern for namespaced type ids: field types, integrations, templates (`core/email`, `pro/payment`). */
export const TYPE_ID_PATTERN = /^[a-z][a-z0-9]{1,15}\/[a-z][a-z0-9_]{0,30}$/;

/** Pattern for form slugs: lower-case letters, digits and inner dashes, max 64. */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

/** True when `value` is a usable field, option, rule or ending id. */
export function isId(value: unknown): value is Id {
  return typeof value === 'string' && ID_PATTERN.test(value) && !RESERVED_IDS.includes(value);
}

/** Prefix of builder-generated field ids (`q_` + 8 base32 chars). */
export const FIELD_ID_PREFIX = 'q_';

/** Prefixes of stored document ids. */
export const DOC_ID_PREFIX = {
  /** `forms` docs: `frm_<ulid>`. */
  form: 'frm_',
  /** `entries` docs: `ent_<...>` (ARCHITECTURE §6.2). */
  entry: 'ent_',
  /** Pending uploads: `upl_<ulid>`. */
  upload: 'upl_',
  /** `outbox` docs: `job_<entryId>`. */
  job: 'job_',
  /** `connections` docs: `con_<ulid>`. */
  connection: 'con_',
} as const;

/** One of the stored doc id prefixes. */
export type DocIdPrefix = (typeof DOC_ID_PREFIX)[keyof typeof DOC_ID_PREFIX];

/** Field, option, rule or ending id (matches `ID_PATTERN`). */
export type Id = string;

/** Namespaced field type id: `<vendor>/<type>`, e.g. `core/email`, `acme/signature`. */
export type FieldTypeId = `${string}/${string}`;

/** Form doc id (`frm_<ulid>`). */
export type FormId = string;

/** Entry doc id (`ent_<...>`). */
export type EntryId = string;

/** ISO 8601 UTC timestamp, e.g. `2026-11-15T10:00:00.000Z`. */
export type IsoDateTime = string;
