/**
 * Field Zod Schemas
 *
 * The base field shape. Settings are checked per type by the definition schema (core + add-on types),
 * which keeps one clear error path (`fields.<i>.settings.<name>`) for every type.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { CORE_FIELD_TYPES } from '../fields/catalog';
import { CORE_SETTINGS_SCHEMAS } from '../fields/registry';
import type { Field } from '../types/field';
import { bodySchema, extSchema, idSchema, labelSchema, typeIdSchema } from './primitives';

/** Shared field keys (everything except `type` and `settings`). */
const fieldKeys = {
  id: idSchema,
  typeVersion: z.int().min(1).max(1000),
  label: labelSchema,
  description: bodySchema.exactOptional(),
  required: z.boolean().exactOptional(),
  width: z.enum(['full', 'half']).exactOptional().describe('Classic mode only.'),
  hiddenByDefault: z.boolean().exactOptional().describe('Hidden until a logic rule shows it.'),
  pii: z.boolean().exactOptional().describe('Holds personal data (defaults from the type).'),
  ext: extSchema.exactOptional(),
};

/** Base field: any namespaced type, settings as an object. */
export const fieldSchema: z.ZodType<Field> = z.strictObject({
  ...fieldKeys,
  type: typeIdSchema,
  settings: z.record(z.string(), z.unknown()),
}) as z.ZodType<Field>;

/** One fully typed field per core type (for the JSON Schema export and AI tools). */
export function coreFieldVariants(): z.ZodType[] {
  return CORE_FIELD_TYPES.map((type) =>
    z
      .strictObject({ ...fieldKeys, type: z.literal(type), settings: CORE_SETTINGS_SCHEMAS[type] as z.ZodType })
      .describe(`A ${type} field.`),
  );
}
