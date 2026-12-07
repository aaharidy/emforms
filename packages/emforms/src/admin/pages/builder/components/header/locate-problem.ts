/**
 * Locate Problem
 *
 * Turns a server error path (`fields.3.label`, `settings.notify.0.to`) into a readable place and the tab to fix it.
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '@emforms/schema';
import type { ApiPathError } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';

/** A readable place and its tab. */
export interface ProblemPlace {
  /** "03: Your email", "Notification 1". */
  where: string;
  /** Builder tab id. */
  tab: string;
}

/** Where a problem lives. */
export function locateProblem(e: Pick<ApiPathError, 'path'>, def: FormDefinition): ProblemPlace {
  const parts = e.path.split('.');
  // save-draft paths start at the input root (`draft.fields.0`, `settings.notify.0`)
  if (parts[0] === 'draft') parts.shift();
  const [head, index, sub] = parts;
  const i = Number(index);
  if (head === 'fields' && Number.isInteger(i)) {
    const f = def.fields[i];
    const num = f ? spineNumbers(def.fields).get(f.id) : undefined;
    return { where: `${num ?? i + 1}: ${f?.label || t('outline.untitled')}`, tab: 'build' };
  }
  if (head === 'logic' && Number.isInteger(i)) return { where: t('logic.rule', { n: i + 1 }), tab: 'logic' };
  if (head === 'endings') return { where: t('endings.title'), tab: 'build' };
  if (head === 'slug') return { where: t('share.slug'), tab: 'share' };
  if (head === 'display') return { where: t('design.labels'), tab: 'design' };
  if (head === 'settings' && index === 'notify' && Number.isInteger(Number(sub)))
    return { where: t('formset.notify.item', { n: Number(sub) + 1 }), tab: 'settings' };
  if (head === 'notify' && Number.isInteger(i))
    return { where: t('formset.notify.item', { n: i + 1 }), tab: 'settings' };
  if (head === 'settings' && index === 'integrations')
    return { where: t('builder.tab.integrations'), tab: 'integrations' };
  if (head === 'integrations') return { where: t('builder.tab.integrations'), tab: 'integrations' };
  if (head === 'settings' || head === 'autoresponder') return { where: t('builder.tab.settings'), tab: 'settings' };
  return { where: t('builder.tab.build'), tab: 'build' };
}
