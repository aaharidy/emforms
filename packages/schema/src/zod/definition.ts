/**
 * Form Definition Zod Schemas
 *
 * Shape check (Zod) + per-type settings + semantic checks (`check/`). `publish` blocks unfinished rules;
 * `draft` lets them through as warnings so the builder can save work in progress.
 */

/**
 * External Dependencies
 */
import { type ZodType, z } from 'zod';

/**
 * Internal Dependencies
 */
import { type CheckIssue, checkDefinition, type FieldTypeInfo, issue } from '../check';
import { isCoreFieldType } from '../fields/catalog';
import { CORE_SETTINGS_SCHEMAS } from '../fields/registry';
import { MAX_ENDINGS, MAX_FIELDS, MAX_RULES } from '../limits';
import type { FormDefinition } from '../types/form';
import type { ValidationMode } from '../types/issues';
import { displaySchema, endingSchema, i18nSchema } from './display';
import { fieldSchema } from './field';
import { toSchemaIssues } from './issues';
import { logicRuleSchema } from './logic';
import { extSchema } from './primitives';

/** An add-on field type as the definition check sees it (from the SDK registry). */
export interface AddonFieldType extends FieldTypeInfo {
  /** Zod schema of its settings; without it settings are not checked. */
  settings?: ZodType;
}

/** Options of a definition check. */
export interface DefinitionOptions {
  /** `publish` (default) or `draft`. */
  mode?: ValidationMode;
  /** Add-on field types by type id; any other non-core type is refused. */
  fieldTypes?: Readonly<Record<string, AddonFieldType>>;
}

/** Shape of a definition (no cross-field checks). */
export const definitionShapeSchema = z.strictObject({
  fields: z
    .array(fieldSchema)
    .max(MAX_FIELDS)
    .describe('Ordered fields; core/page_break splits pages in classic mode.'),
  logic: z.array(logicRuleSchema).max(MAX_RULES).describe('Rules run in list order.'),
  endings: z.array(endingSchema).min(1).max(MAX_ENDINGS).describe('The first ending is the default.'),
  display: displaySchema,
  i18n: i18nSchema.exactOptional(),
  ext: extSchema.exactOptional(),
});

/** Settings issues of every field, by its type's schema. */
function settingsIssues(def: FormDefinition, options: DefinitionOptions): CheckIssue[] {
  const out: CheckIssue[] = [];
  def.fields.forEach((f, i) => {
    const schema: ZodType | undefined = isCoreFieldType(f.type)
      ? CORE_SETTINGS_SCHEMAS[f.type]
      : options.fieldTypes?.[f.type]?.settings;
    if (!isCoreFieldType(f.type) && !options.fieldTypes?.[f.type]) {
      out.push(
        issue(
          'error',
          ['fields', i, 'type'],
          'UNKNOWN_FIELD_TYPE',
          `Field type "${f.type}" is not installed. Turn its add-on on or remove the field.`,
        ),
      );
      return;
    }
    if (!schema) return;
    const r = schema.safeParse(f.settings);
    if (!r.success)
      for (const x of toSchemaIssues(r.error, ['fields', i, 'settings'])) out.push({ ...x, level: 'error' });
  });
  return out;
}

/** Every issue of a shape-valid definition, with levels. */
export function definitionIssues(def: FormDefinition, options: DefinitionOptions = {}): CheckIssue[] {
  return [...settingsIssues(def, options), ...checkDefinition(def, options.fieldTypes)];
}

/** True when an issue blocks in this mode. */
export function isBlocking(level: CheckIssue['level'], mode: ValidationMode): boolean {
  return level === 'error' || (level === 'draft' && mode === 'publish');
}

/** Builds a definition schema for a mode and a set of add-on field types. */
export function createDefinitionSchema(options: DefinitionOptions = {}): z.ZodType<FormDefinition> {
  const mode = options.mode ?? 'publish';
  return definitionShapeSchema.superRefine((def, ctx) => {
    for (const x of definitionIssues(def as FormDefinition, options)) {
      if (!isBlocking(x.level, mode)) continue;
      ctx.addIssue({ code: 'custom', path: [...x.path], message: x.message, params: { code: x.code } });
    }
  }) as unknown as z.ZodType<FormDefinition>;
}

/** Strict schema of a definition that may be published (core types only). */
export const formDefinitionSchema = createDefinitionSchema({ mode: 'publish' });

/** Schema of a draft definition (unfinished rules allowed; core types only). */
export const draftDefinitionSchema = createDefinitionSchema({ mode: 'draft' });
