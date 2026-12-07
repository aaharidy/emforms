/**
 * Removal
 *
 * Deletes and restores of questions and rules on the draft. Each delete also cleans the rules and shows questions no
 * rule can show any more; each restore puts exactly that back, once (a second Undo is a no-op).
 */

/**
 * Internal Dependencies
 */
import type { Field, FormDefinition, LogicRule } from '@emforms/schema';
import { logicWithout, unhideOrphans } from './logic-cleanup';
import type { FieldRestore } from './types';

/** Sets `hiddenByDefault` on the listed fields. */
function rehideFields(fields: readonly Field[], ids: readonly string[]): Field[] {
  return fields.map((f) => (ids.includes(f.id) ? ({ ...f, hiddenByDefault: true } as Field) : f));
}

/** Undo data for deleting field `id` (computed before the delete). */
export function fieldRestore(def: FormDefinition, id: string): FieldRestore | null {
  const index = def.fields.findIndex((f) => f.id === id);
  const field = def.fields[index];
  if (!field) return null;
  const { logic } = logicWithout(def.logic, id);
  const after = new Map(logic.map((r) => [r.id, r]));
  const rules = def.logic.flatMap((rule, i) =>
    JSON.stringify(after.get(rule.id)) === JSON.stringify(rule) ? [] : [{ rule, index: i }],
  );
  const rest = def.fields.filter((f) => f.id !== id);
  return { field, index, rules, rehide: unhideOrphans(rest, def.logic, logic).unhidden };
}

/** The draft without field `id`, its rules cleaned and orphaned hidden questions shown. */
export function removeFieldDraft(def: FormDefinition, id: string): FormDefinition {
  const rest = def.fields.filter((f) => f.id !== id);
  const { logic } = logicWithout(def.logic, id);
  return { ...def, fields: unhideOrphans(rest, def.logic, logic).fields, logic };
}

/** Puts a deleted field back with the rules it changed; null when it is already back. */
export function restoreFieldDraft(def: FormDefinition, r: FieldRestore): FormDefinition | null {
  if (def.fields.some((f) => f.id === r.field.id)) return null;
  const fields = rehideFields(def.fields, r.rehide);
  fields.splice(Math.min(Math.max(r.index, 0), fields.length), 0, r.field);
  const logic = [...def.logic];
  for (const { rule, index } of r.rules) {
    const at = logic.findIndex((x) => x.id === rule.id);
    if (at >= 0) logic[at] = rule;
    else logic.splice(Math.min(index, logic.length), 0, rule);
  }
  return { ...def, fields, logic };
}

/** The draft without rule `id`; questions only it could show are shown to everyone. */
export function removeRuleDraft(def: FormDefinition, id: string): { def: FormDefinition; unhidden: string[] } {
  const logic = def.logic.filter((r) => r.id !== id);
  const { fields, unhidden } = unhideOrphans(def.fields, def.logic, logic);
  return { def: { ...def, logic, fields }, unhidden };
}

/** Puts a deleted rule back at its place; null when it is already back. */
export function restoreRuleDraft(
  def: FormDefinition,
  rule: LogicRule,
  index: number,
  rehide: readonly string[],
): FormDefinition | null {
  if (def.logic.some((r) => r.id === rule.id)) return null;
  const logic = [...def.logic];
  logic.splice(Math.min(Math.max(index, 0), logic.length), 0, rule);
  return { ...def, logic, fields: rehideFields(def.fields, rehide) };
}
