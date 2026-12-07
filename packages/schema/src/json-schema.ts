/**
 * JSON Schema Export
 *
 * JSON Schema (draft 2020-12) of the v1 form definition and settings, with one typed variant per core field.
 * For AI output checks, MCP tool docs and third-party tools. Semantic rules (references, cycles) are not
 * expressible in JSON Schema; run `parseFormDefinition()` for those.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { type CoreFieldType, isCoreFieldType } from './fields/catalog';
import { CORE_SETTINGS_SCHEMAS } from './fields/registry';
import { CURRENT_SCHEMA_VERSION } from './migrations';
import { definitionShapeSchema } from './zod/definition';
import { coreFieldVariants } from './zod/field';
import { formSettingsSchema } from './zod/settings';

/** A JSON Schema document. */
export type JsonSchema = Record<string, unknown>;

/** Base id of exported schemas. */
const SCHEMA_ID_BASE = 'urn:emforms:schema';

/** Cached exports. */
const cache = new Map<string, JsonSchema>();

/** Converts and caches one schema. */
function exportSchema(key: string, title: string, build: () => z.ZodType): JsonSchema {
  const hit = cache.get(key);
  if (hit) return hit;
  const json = z.toJSONSchema(build(), { target: 'draft-2020-12', unrepresentable: 'any', io: 'input' }) as JsonSchema;
  const out: JsonSchema = { ...json, $id: `${SCHEMA_ID_BASE}:v${CURRENT_SCHEMA_VERSION}:${key}`, title };
  cache.set(key, out);
  return out;
}

/** JSON Schema of a form definition, fields typed per core type. */
export function formDefinitionJsonSchema(): JsonSchema {
  return exportSchema('form-definition', 'emforms form definition', () => {
    const [first, ...rest] = coreFieldVariants() as unknown as [z.ZodObject, ...z.ZodObject[]];
    return definitionShapeSchema.extend({
      fields: z
        .array(z.discriminatedUnion('type', [first, ...rest]))
        .describe('Ordered fields; core/page_break splits pages.'),
    });
  });
}

/** JSON Schema of private form settings. */
export function formSettingsJsonSchema(): JsonSchema {
  return exportSchema('form-settings', 'emforms form settings', () => formSettingsSchema);
}

/** JSON Schema of one core field type's settings, or null for other types. */
export function fieldSettingsJsonSchema(type: string): JsonSchema | null {
  if (!isCoreFieldType(type)) return null;
  const t: CoreFieldType = type;
  return exportSchema(`settings-${t.replace('/', '-')}`, `${t} settings`, () => CORE_SETTINGS_SCHEMAS[t] as z.ZodType);
}
