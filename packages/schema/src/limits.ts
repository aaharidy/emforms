/**
 * Hard Limits
 *
 * Numbers every lane must share (ARCHITECTURE §2, §5, §6.5; BACKEND_STANDARDS Storage).
 */

/** 1 MiB in bytes. */
export const MIB = 1_048_576;

/** Max request body EmDash accepts: 8 MiB = 8,388,608 bytes. */
export const MAX_BODY_BYTES = 8 * MIB;

/** Max size of one uploaded file (same as the body cap). */
export const MAX_FILE_BYTES = 8 * MIB;

/** Parts our own submit parser reads (EmDash's 100-part rule does not apply to `bytes` routes); more → a draft. */
export const MAX_MULTIPART_PARTS = 1000;

/** Max filename length in bytes (EmDash rule, copied by our parser). */
export const MAX_FILENAME_BYTES = 255;

/** Max size of one entry doc. */
export const MAX_ENTRY_BYTES = 256 * 1024;

/** Max size of one form revision doc. */
export const MAX_REVISION_BYTES = 512 * 1024;

/** Max size of one no-JS draft in KV. */
export const MAX_DRAFT_BYTES = 256 * 1024;

/** Max characters of a `core/long_text` answer. */
export const MAX_LONG_TEXT_CHARS = 10_000;

/** Max page size of any storage query or list route. */
export const MAX_PAGE_SIZE = 100;

/** Max delta keys per `updateIf` call (3 bound params each; D1 allows 100). */
export const MAX_DELTA_KEYS = 30;

/** Max declared storage indexes for core + every add-on together (D34). */
export const INDEX_BUDGET = 5;

/** Token max age in milliseconds (24 h). */
export const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Default minimum fill time before a submit counts as human. */
export const DEFAULT_MIN_FILL_MS = 2000;

/** No-JS draft life in milliseconds (30 min). */
export const DRAFT_TTL_MS = 30 * 60 * 1000;

/** Pending upload life in milliseconds (24 h). */
export const UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

/** Max fields in one form definition (page breaks and statements included). */
export const MAX_FIELDS = 250;

/** Max logic rules in one form. */
export const MAX_RULES = 200;

/** Max characters of a rule name. */
export const MAX_RULE_NAME_CHARS = 80;

/** Max actions in one logic rule. */
export const MAX_RULE_ACTIONS = 20;

/** Max nesting depth of a logic condition (all / any / not). */
export const MAX_CONDITION_DEPTH = 6;

/** Max children of one `all` / `any` group. */
export const MAX_CONDITION_CHILDREN = 25;

/** Max ending screens. */
export const MAX_ENDINGS = 20;

/** Max options of one choice field. */
export const MAX_CHOICE_OPTIONS = 200;

/** Max characters of a label, option label or title. */
export const MAX_LABEL_CHARS = 1000;

/** Max characters of a description, statement body, ending body or email body. */
export const MAX_BODY_CHARS = 5000;

/** Max characters of a `core/short_text`, phone, url or hidden answer. */
export const MAX_SHORT_TEXT_CHARS = 1000;

/** Max characters of an email answer (RFC 5321 path limit). */
export const MAX_EMAIL_CHARS = 254;

/** Max recipients of one notification rule. */
export const MAX_NOTIFY_RECIPIENTS = 20;

/** Max notification rules per form. */
export const MAX_NOTIFY_RULES = 10;

/** Max integrations per form. */
export const MAX_INTEGRATIONS = 25;

/** Max files per file field. */
export const MAX_FILES_PER_FIELD = 10;

/** Max retention in days (10 years). */
export const MAX_RETENTION_DAYS = 3650;

/** Max languages in the i18n overlay. */
export const MAX_LANGUAGES = 30;
