/**
 * MCP Tool Errors
 *
 * Agents read only `[CODE] message`, so messages carry the paths and the fix (never personal data).
 */

/**
 * Internal Dependencies
 */
import type { SchemaIssue } from '@emforms/schema';
import { DomainError } from '@/engine/errors';

/** Issues shown in one message. */
const SHOWN = 5;

/** Formats a path like `fields[3].id`. */
export function formatPath(path: ReadonlyArray<string | number>): string {
  return path.reduce<string>((out, p) => (typeof p === 'number' ? `${out}[${p}]` : out ? `${out}.${p}` : p), '');
}

/** The definition or input did not pass the schema checks. */
export class ValidationFailedError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly status = 422;

  /** Builds one message from the first issues; all issues go to `details.errors`. */
  constructor(issues: SchemaIssue[], root = '') {
    const lines = issues
      .slice(0, SHOWN)
      .map((i) => `\`${formatPath([...(root ? [root] : []), ...i.path]) || '(root)'}\`: ${i.message}`);
    const more = issues.length > SHOWN ? ` (+${issues.length - SHOWN} more)` : '';
    super(`Fix ${issues.length} problem${issues.length === 1 ? '' : 's'}: ${lines.join('; ')}${more}`, {
      errors: issues.map((i) => ({ path: formatPath(i.path), code: i.code, message: i.message })),
    });
  }
}

/** The input is valid JSON but asks for something the tool cannot do. */
export class McpInputError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly status = 400;
}

/** The thing asked for does not exist. */
export class McpNotFoundError extends DomainError {
  readonly status = 404;

  /** Builds the error with a stable code (`FORM_NOT_FOUND`, `ENTRY_NOT_FOUND`). */
  constructor(
    readonly code: 'FORM_NOT_FOUND' | 'ENTRY_NOT_FOUND',
    message: string,
  ) {
    super(message);
  }
}

/** A concurrent change won; the caller should read again and retry. */
export class McpConflictError extends DomainError {
  readonly code = 'CONFLICT';
  readonly status = 409;
}
