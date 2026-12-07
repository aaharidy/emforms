/**
 * Definition Checks
 *
 * Thin wrapper over `parseFormDefinition` / `parseFormSettings` from `@emforms/schema` (draft on save, publish on publish).
 */

/**
 * Internal Dependencies
 */
import { parseFormDefinition, parseFormSettings, type SchemaIssue, type ValidationMode } from '@emforms/schema';
import type { FormDefinition, FormSettings } from '@emforms/schema';
import type { PathError } from '../shared/errors';

/** Turns a schema issue into a path error (`fields.3.label`). */
export function toPathError(issue: SchemaIssue, prefix = ''): PathError {
  const path = issue.path.join('.');
  return { path: prefix && path ? `${prefix}.${path}` : prefix || path, code: issue.code, message: issue.message };
}

/** Result of checking a draft and its settings. */
export interface CheckResult {
  /** Blocking problems. */
  errors: PathError[];
  /** Non-blocking problems (draft: unfinished rules). */
  warnings: PathError[];
}

/** Checks a definition and its settings in one mode. */
export function checkForm(draft: FormDefinition, settings: FormSettings, mode: ValidationMode): CheckResult {
  const def = parseFormDefinition(draft, { mode });
  if (!def.ok) return { errors: def.issues.map((i) => toPathError(i)), warnings: [] };
  const set = parseFormSettings(settings, def.value, { mode });
  if (!set.ok)
    return {
      errors: set.issues.map((i) => toPathError(i, 'settings')),
      warnings: def.warnings.map((i) => toPathError(i)),
    };
  return {
    errors: [],
    warnings: [...def.warnings.map((i) => toPathError(i)), ...set.warnings.map((i) => toPathError(i, 'settings'))],
  };
}
