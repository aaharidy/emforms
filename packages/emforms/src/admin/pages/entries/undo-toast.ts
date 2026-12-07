/**
 * Undo Toast
 *
 * The toast after a move to trash or spam: Undo moves the entries back and puts focus on the first restored row.
 */

/**
 * Internal Dependencies
 */
import type { ToastInput } from '@/admin/hooks';
import type { EntryAction } from '@/admin/lib/api';
import { holdFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';

/** Builds the toast for a trash or spam move of `ids`; `restore` runs the undo action. */
export function undoToast(
  title: string,
  ids: string[],
  req: 'trash' | 'spam',
  restore: (ids: string[], action: EntryAction) => void,
): ToastInput {
  return {
    title,
    action: {
      label: t('common.undo'),
      onClick: () => {
        restore(ids, req === 'trash' ? 'restore' : 'not_spam');
        const first = ids[0];
        if (first) holdFocus(() => document.querySelector<HTMLElement>(`tr[data-entry-id="${CSS.escape(first)}"]`));
      },
    },
  };
}
