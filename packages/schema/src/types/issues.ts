/**
 * Validation Issue Types
 *
 * One path-based issue shape for Zod and semantic checks (admin, MCP and AI output checks read it).
 */

/** Path from the validated root, e.g. `['fields', 2, 'settings', 'max']`. */
export type IssuePath = ReadonlyArray<string | number>;

/** One validation problem. */
export interface SchemaIssue {
  /** Where it is. */
  path: IssuePath;
  /** Stable UPPER_SNAKE code, e.g. `DUPLICATE_ID`, `LOGIC_CYCLE`. */
  code: string;
  /** Plain English: what is wrong and how to fix it. */
  message: string;
}

/** Result of a parse: the value, or every issue found. */
export type ParseResult<T> =
  | {
      /** Valid. */
      ok: true;
      /** The validated value (same data, typed). */
      value: T;
      /** Non-blocking issues (draft mode: unfinished rules). */
      warnings: SchemaIssue[];
    }
  | {
      /** Invalid. */
      ok: false;
      /** Blocking issues. */
      issues: SchemaIssue[];
    };

/** `draft` lets unfinished logic rules through as warnings (they are skipped); `publish` blocks them. */
export type ValidationMode = 'draft' | 'publish';
