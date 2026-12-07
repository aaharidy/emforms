/**
 * Logic Helpers
 *
 * The one evaluator is `evaluateForm` from `@emforms/schema/logic`; this file only adds what the renderer needs on top.
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormMode, Id } from '@emforms/schema';

/** Definition with the mode actually shown (the evaluator groups jumps per page in classic mode). */
export function withMode(definition: FormDefinition, mode: FormMode): FormDefinition {
  return definition.display.mode === mode ? definition : { ...definition, display: { ...definition.display, mode } };
}

/** Field ids a rule can show, hide or skip (they never get a static `required` attribute). */
export function logicTargets(definition: FormDefinition): Set<Id> {
  const out = new Set<Id>();
  const ids = definition.fields.map((f) => f.id);
  for (const rule of definition.logic) {
    const at = rule.at ? ids.indexOf(rule.at) : -1;
    for (const action of rule.then) {
      if ('show' in action) out.add(action.show);
      if ('hide' in action) out.add(action.hide);
      const target = 'jump' in action ? action.jump : 'ending' in action && at >= 0 ? 'end' : null;
      if (target === null || at < 0) continue;
      const to = target === 'end' ? ids.length : ids.indexOf(target);
      for (const id of ids.slice(at + 1, to < 0 ? ids.length : to)) out.add(id);
    }
  }
  for (const f of definition.fields) if (f.hiddenByDefault) out.add(f.id);
  return out;
}
