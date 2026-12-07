/**
 * Add-on Field Checks
 *
 * Answer validators of field types registered by active add-ons. Integrations run in `@/integrations/runner`.
 */

/**
 * Internal Dependencies
 */
import type { AddonDefinition } from '@emforms/sdk';
import type { AnswerValidators } from '@emforms/schema';

/** Answer validators of add-on field types (pure; no gate: a check writes nothing). */
export function createAnswerValidators(addons: AddonDefinition[]): AnswerValidators {
  const out: Record<string, AnswerValidators[string]> = {};
  for (const addon of addons) {
    for (const def of addon.fields ?? []) {
      /** Runs the field type's Zod value schema; empty input = no answer. */
      out[def.type] = (field, raw) => {
        const schema = def.value(field);
        if (!schema || raw === undefined || raw === null || raw === '') return { ok: true, value: null };
        const res = schema.safeParse(raw);
        return res.success ? { ok: true, value: res.data as never } : { ok: false, code: 'INVALID_TYPE' };
      };
    }
  }
  return out;
}
