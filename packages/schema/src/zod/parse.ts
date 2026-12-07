/**
 * Parse Functions
 *
 * The one way routes, MCP tools and AI checks validate input: shape first, then semantic checks.
 * Never throw; return every issue with a path, a stable code and a fix-it message.
 */

/**
 * External Dependencies
 */
import type { ZodType } from 'zod';

/**
 * Internal Dependencies
 */
import { type CheckIssue, checkFormSettings } from '../check';
import type { EntryDoc } from '../types/entry';
import type { FormDefinition, FormDoc, FormRevision } from '../types/form';
import type { ParseResult, SchemaIssue, ValidationMode } from '../types/issues';
import type { FormSettings } from '../types/settings';
import { type DefinitionOptions, definitionIssues, definitionShapeSchema, isBlocking } from './definition';
import { entryDocSchema, formDocSchema, formRevisionSchema } from './docs';
import { toSchemaIssues } from './issues';
import { formSettingsSchema } from './settings';

/** Drops the level. */
function plain(x: CheckIssue): SchemaIssue {
  return { path: x.path, code: x.code, message: x.message };
}

/** Splits leveled issues into a result. */
function finish<T>(value: T, issues: CheckIssue[], mode: ValidationMode): ParseResult<T> {
  const blocking = issues.filter((x) => isBlocking(x.level, mode)).map(plain);
  if (blocking.length > 0) return { ok: false, issues: blocking };
  return { ok: true, value, warnings: issues.filter((x) => !isBlocking(x.level, mode)).map(plain) };
}

/** Shape-only parse with a Zod schema. */
export function parseWith<T>(schema: ZodType<T>, input: unknown): ParseResult<T> {
  const r = schema.safeParse(input);
  return r.success ? { ok: true, value: r.data, warnings: [] } : { ok: false, issues: toSchemaIssues(r.error) };
}

/** Validates a form definition (default mode `publish`). */
export function parseFormDefinition(input: unknown, options: DefinitionOptions = {}): ParseResult<FormDefinition> {
  const shape = parseWith(definitionShapeSchema as unknown as ZodType<FormDefinition>, input);
  if (!shape.ok) return shape;
  return finish(shape.value, definitionIssues(shape.value, options), options.mode ?? 'publish');
}

/** Validates private settings against their (already valid) definition. */
export function parseFormSettings(
  input: unknown,
  definition: FormDefinition,
  options: DefinitionOptions = {},
): ParseResult<FormSettings> {
  const shape = parseWith(formSettingsSchema, input);
  if (!shape.ok) return shape;
  return finish(shape.value, checkFormSettings(shape.value, definition, options.fieldTypes), options.mode ?? 'publish');
}

/** Validates a `forms` doc: shape, draft definition in draft mode, settings against it. */
export function parseFormDoc(input: unknown, options: Omit<DefinitionOptions, 'mode'> = {}): ParseResult<FormDoc> {
  const shape = parseWith(formDocSchema, input);
  if (!shape.ok) return shape;
  const doc = shape.value;
  const prefix = (path: CheckIssue['path'], root: string) => [root, ...path];
  const issues: CheckIssue[] = [
    ...definitionIssues(doc.draft, options).map((x) => ({ ...x, path: prefix(x.path, 'draft') })),
    ...checkFormSettings(doc.settings, doc.draft, options.fieldTypes).map((x) => ({
      ...x,
      path: prefix(x.path, 'settings'),
    })),
  ];
  return finish(doc, issues, 'draft');
}

/** Validates a `form_revisions` doc (its definition must be publishable). */
export function parseFormRevision(
  input: unknown,
  options: Omit<DefinitionOptions, 'mode'> = {},
): ParseResult<FormRevision> {
  const shape = parseWith(formRevisionSchema, input);
  if (!shape.ok) return shape;
  const issues = definitionIssues(shape.value.definition, options).map((x) => ({
    ...x,
    path: ['definition', ...x.path],
  }));
  return finish(shape.value, issues, 'publish');
}

/** Validates an `entries` doc shape. */
export function parseEntryDoc(input: unknown): ParseResult<EntryDoc> {
  return parseWith(entryDocSchema, input);
}
