/**
 * Delete Question
 *
 * Confirm dialog that says what uses the question (rules, notifications, integrations), then deletes it and shows
 * a toast with Undo.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { Field, FormDefinition, FormSettings } from '@emforms/schema';
import { ConfirmDialog } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { labelText, spineNumbers } from '@/admin/lib/spine';

/** How many rules, notifications and integrations mention a field. */
export function fieldUses(id: string, def: FormDefinition, settings: FormSettings): { rules: number; other: number } {
  const needle = `"${id}"`;
  const token = `{{answer:${id}`;
  const rules = def.logic.filter((r) => JSON.stringify(r).includes(needle)).length;
  const other = [...settings.notify, ...settings.integrations, settings.autoresponder ?? null].filter((x) => {
    const json = JSON.stringify(x ?? '');
    return json.includes(needle) || json.includes(token);
  }).length;
  return { rules, other };
}

/**
 * Delete Question Dialog Props
 */
export interface DeleteQuestionDialogProps {
  /**
   * The field to delete (null: closed).
   */
  field: Field | null;

  /**
   * The draft.
   */
  def: FormDefinition;

  /**
   * Private settings (notifications, integrations).
   */
  settings: FormSettings;

  /**
   * The form has been published (old answers exist).
   */
  published: boolean;

  /**
   * Deletes the field.
   */
  onConfirm: () => void;

  /**
   * Closes without deleting.
   */
  onCancel: () => void;
}

/** Renders the confirm dialog. */
export function DeleteQuestionDialog(props: DeleteQuestionDialogProps): ReactElement {
  const { field, def, settings } = props;
  const numbers = spineNumbers(def.fields);
  const num = field ? (numbers.get(field.id) ?? '') : '';
  const label = field ? labelText(field.label, numbers) || t('outline.untitled') : '';
  const uses = field ? fieldUses(field.id, def, settings) : { rules: 0, other: 0 };
  const lines = [
    uses.rules ? t(uses.rules === 1 ? 'delete.q.rule' : 'delete.q.rules', { count: uses.rules }) : '',
    uses.other ? t('delete.q.other') : '',
    props.published ? t('delete.q.answers') : '',
  ].filter(Boolean);
  return (
    <ConfirmDialog
      open={field !== null}
      onOpenChange={(open) => !open && props.onCancel()}
      title={num ? t('delete.q.title', { num }) : t('delete.q.titleNoNum')}
      description={`“${label}”. ${lines.join(' ')}`.trim()}
      confirmLabel={t('delete.q.confirm')}
      cancelLabel={t('delete.q.keep')}
      destructive
      onConfirm={props.onConfirm}
    />
  );
}

export default DeleteQuestionDialog;
