/**
 * defineField
 */

/**
 * Internal Dependencies
 */
import type { AnswerValue } from '@emforms/schema';
import type { FieldTypeDef } from './types/field';

/** Declares a field type. Register it through `defineAddon({ fields: [...] })`; core types do the same. */
export function defineField<TSettings extends object, TValue = AnswerValue>(
  def: FieldTypeDef<TSettings, TValue>,
): FieldTypeDef<TSettings, TValue> {
  return def;
}
