/**
 * Change List
 *
 * What a publish changes, compared with the live definition: added, removed and edited questions, then rules,
 * endings and design. Pure, so the publish dialog and tests share it.
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { buildSpine, labelText, spineNumbers } from '@/admin/lib/spine';

/** Same JSON (key order kept by the builder). */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Questions as the outline counts them (no page breaks, no hidden fields). */
export function questionCount(def: FormDefinition): number {
  return buildSpine(def.fields).filter((s) => s.number && s.number !== 'H').length;
}

/** Readable lines for the publish dialog (empty when nothing differs). */
export function changeList(live: FormDefinition, next: FormDefinition): string[] {
  const out: string[] = [];
  const nums = spineNumbers(next.fields);
  const before = new Map(live.fields.map((f) => [f.id, f]));
  const after = new Set(next.fields.map((f) => f.id));
  /** "03: Your email" for a field of the new draft. */
  const name = (id: string, label: string): string =>
    `${nums.get(id) ?? (label ? '' : 'H')}${nums.get(id) ? ': ' : ''}${labelText(label, nums) || t('outline.untitled')}`;
  for (const f of next.fields) {
    if (f.type === 'core/page_break') continue;
    const old = before.get(f.id);
    if (!old) out.push(t('publish.change.added', { what: name(f.id, f.label) }));
    else if (!same(old, f)) out.push(t('publish.change.edited', { what: name(f.id, f.label) }));
  }
  for (const f of live.fields) {
    if (f.type === 'core/page_break' || after.has(f.id)) continue;
    out.push(t('publish.change.removed', { what: labelText(f.label, nums) || t('outline.untitled') }));
  }
  const order = (d: FormDefinition): string[] =>
    d.fields.filter((f) => after.has(f.id) && before.has(f.id)).map((f) => f.id);
  if (!same(order(live), order(next))) out.push(t('publish.change.order'));
  if (!same(live.logic, next.logic)) out.push(t('publish.change.logic', { count: next.logic.length }));
  if (!same(live.endings, next.endings)) out.push(t('publish.change.endings'));
  if (!same(live.display, next.display)) out.push(t('publish.change.design'));
  return out;
}
