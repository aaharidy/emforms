/**
 * Logic as Sentences
 *
 * Reads rules aloud: "Shown when 03 is at most 6." Used by the field settings summary and the logic map.
 */

/**
 * Internal Dependencies
 */
import type { Condition, Field, FormDefinition, LogicRule, Operand } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';

/** Text of a right-hand value (choice option ids become labels). */
function valueText(right: Operand | undefined, left: Field | undefined): string {
  if (!right || !('value' in right)) return '';
  const v = right.value;
  const options = (left?.settings as { options?: Array<{ id: string; label: string }> } | undefined)?.options ?? [];
  const one = (x: string | number | boolean): string => {
    if (typeof x === 'boolean') return x ? t('logic.yes') : t('logic.no');
    return options.find((o) => o.id === x)?.label ?? String(x);
  };
  return Array.isArray(v) ? v.map(one).join(', ') : one(v);
}

/** One condition as text. */
export function conditionText(c: Condition, def: FormDefinition): string {
  const numbers = spineNumbers(def.fields);
  if ('all' in c) return c.all.map((x) => conditionText(x, def)).join(' and ');
  if ('any' in c) return c.any.map((x) => conditionText(x, def)).join(' or ');
  if ('not' in c) return `not (${conditionText(c.not, def)})`;
  const id = 'field' in c.left ? c.left.field : '';
  const left = def.fields.find((f) => f.id === id);
  return t('logic.summary.cond', {
    num: numbers.get(id) ?? '??',
    op: t(`logic.op.${c.op}`),
    value: valueText(c.right, left),
  }).trim();
}

/** Sentences about one field: shown when, hidden when, jumps after. */
export function fieldLogicText(fieldId: string, def: FormDefinition): string[] {
  const numbers = spineNumbers(def.fields);
  const out: string[] = [];
  for (const rule of def.logic as LogicRule[]) {
    const when = conditionText(rule.when, def);
    for (const a of rule.then) {
      if ('show' in a && a.show === fieldId) out.push(t('logic.summary.shownWhen', { when }));
      if ('hide' in a && a.hide === fieldId) out.push(t('logic.summary.hiddenWhen', { when }));
    }
    if (rule.at === fieldId && rule.then.some((a) => 'jump' in a || 'ending' in a)) {
      out.push(t('logic.summary.jump', { num: numbers.get(fieldId) ?? '', when }));
    }
  }
  return out;
}
