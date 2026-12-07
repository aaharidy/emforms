/**
 * Zod Issue Mapping
 *
 * Turns Zod issues into `SchemaIssue`s with stable UPPER_SNAKE codes and paths from the root.
 */

/**
 * External Dependencies
 */
import type { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { IssuePath, SchemaIssue } from '../types/issues';

/** Minimal view of a Zod issue (Zod 4 core shape). */
interface RawIssue {
  /** Zod issue code. */
  code: string;
  /** Path inside the parsed value. */
  path: ReadonlyArray<PropertyKey>;
  /** Zod message. */
  message: string;
  /** Custom params (our `code`). */
  params?: Record<string, unknown>;
  /** Union branch issues. */
  errors?: RawIssue[][];
  /** Unknown keys. */
  keys?: string[];
}

/** Path with symbols dropped. */
function cleanPath(path: ReadonlyArray<PropertyKey>): Array<string | number> {
  return path.filter((p): p is string | number => typeof p === 'string' || typeof p === 'number');
}

/** Maps one raw issue (unions: the branch with the fewest issues explains best). */
function mapIssue(raw: RawIssue, prefix: IssuePath): SchemaIssue[] {
  const path = [...prefix, ...cleanPath(raw.path)];
  if (raw.code === 'invalid_union' && raw.errors && raw.errors.length > 0) {
    const best = [...raw.errors].sort((a, b) => a.length - b.length)[0] ?? [];
    if (best.length > 0) return best.flatMap((i) => mapIssue(i, path));
  }
  const custom = typeof raw.params?.code === 'string' ? raw.params.code : null;
  const code =
    custom ??
    (raw.code === 'unrecognized_keys'
      ? 'UNKNOWN_KEY'
      : raw.code === 'custom'
        ? 'INVALID_VALUE'
        : raw.code.toUpperCase());
  const message =
    raw.code === 'unrecognized_keys' && raw.keys ? `Unknown key(s): ${raw.keys.join(', ')}. Remove them.` : raw.message;
  return [{ path, code, message }];
}

/** Maps a Zod error to issues, with an optional path prefix. */
export function toSchemaIssues(error: z.ZodError, prefix: IssuePath = []): SchemaIssue[] {
  return (error.issues as unknown as RawIssue[]).flatMap((i) => mapIssue(i, prefix));
}
