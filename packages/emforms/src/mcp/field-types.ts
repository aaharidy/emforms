/**
 * Add-on Field Types for Definition Checks
 *
 * Maps the active add-ons' `defineField()` types to what `parseFormDefinition` needs, so agents can use them.
 */

/**
 * Internal Dependencies
 */
import {
  type AddonFieldType,
  type Field,
  type FormDefinition,
  parseFormDefinition,
  type SchemaIssue,
} from '@emforms/schema';
import type { AddonDefinition } from '@emforms/sdk';
import { ValidationFailedError } from './errors';

/** Add-on field types by type id. */
export function addonFieldTypes(addons: AddonDefinition[]): Record<string, AddonFieldType> {
  const out: Record<string, AddonFieldType> = {};
  for (const def of addons.flatMap((a) => a.fields ?? [])) {
    const probe = { id: 'q_probe', type: def.type, label: '', settings: def.defaults } as unknown as Field;
    out[def.type] = { takesAnswer: def.value(probe as never) !== null, settings: def.settings };
  }
  return out;
}

/** Checks a definition; throws `VALIDATION_FAILED` with paths, else returns it with the non-blocking warnings. */
export function checkDefinition(
  input: unknown,
  mode: 'draft' | 'publish',
  addons: AddonDefinition[],
): { definition: FormDefinition; warnings: SchemaIssue[] } {
  const r = parseFormDefinition(input, { mode, fieldTypes: addonFieldTypes(addons) });
  if (!r.ok) throw new ValidationFailedError(r.issues, 'definition');
  return { definition: r.value, warnings: r.warnings };
}
