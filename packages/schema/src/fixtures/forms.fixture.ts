/**
 * Test Fixtures: small form definitions
 */

/**
 * Internal Dependencies
 */
import { createEmptyDefinition } from '@/defaults';
import { type CoreFieldType, createField } from '@/fields';
import type { FormMode } from '@/types/display';
import type { Field } from '@/types/field';
import type { FormDefinition } from '@/types/form';
import type { LogicRule } from '@/types/logic';

/** Shorthand: one core field with defaults. */
export function f(type: CoreFieldType, id: string, extra: Partial<Field> = {}): Field {
  const { settings, ...rest } = extra;
  return { ...createField(type, id, `Question ${id}`, settings ? { settings } : {}), ...rest };
}

/** Builds a definition from fields and rules. */
export function def(fields: Field[], logic: LogicRule[] = [], mode: FormMode = 'conversational'): FormDefinition {
  const base = createEmptyDefinition(mode);
  return {
    ...base,
    fields,
    logic,
    endings: [...base.endings, { id: 'e_alt', title: 'Other ending', body: '' }],
  };
}

/** A 2-option choice field (`o_a`, `o_b`). */
export function choice(id: string, extra: Partial<Field> = {}, multiple = false): Field {
  return f('core/choice', id, {
    ...extra,
    settings: {
      display: 'radio',
      multiple,
      options: [
        { id: 'o_a', label: 'A' },
        { id: 'o_b', label: 'B' },
      ],
    },
  });
}
