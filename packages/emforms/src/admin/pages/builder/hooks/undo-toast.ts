/**
 * Undo Toast
 *
 * A toast with one Undo that works once: the press closes the toast first, then restores only its own change. A
 * second press (the toast is still fading out) does nothing.
 */

/**
 * Internal Dependencies
 */
import { emformsToasts } from '@/admin/hooks';
import { t } from '@/admin/lib/i18n';

/** One undo toast. */
export interface UndoToastInput {
  /** What happened ("Deleted question 04."). */
  title: string;
  /** One more line, when needed. */
  description?: string;
  /** Restores the change; it must be safe to call when the change is already back. */
  onUndo: () => void;
}

/** Shows the toast; returns its id. */
export function showUndoToast({ title, description, onUndo }: UndoToastInput): string {
  let used = false;
  let id = '';
  // the test id rides along to the Kumo button (its props allow data attributes)
  const undo = {
    children: t('toast.undo'),
    variant: 'secondary' as const,
    'data-testid': 'emforms-toast-action',
    onClick: () => {
      if (used) return;
      used = true;
      emformsToasts.close(id);
      onUndo();
    },
  };
  id = emformsToasts.add({ title, ...(description ? { description } : {}), timeout: 6000, actions: [undo] });
  return id;
}

/** "06 is shown to everyone now." for questions a delete un-hid. */
export function unhiddenNote(ids: readonly string[], numbers: ReadonlyMap<string, string>): string {
  const list = ids.map((id) => numbers.get(id) ?? id).join(', ');
  return t(ids.length === 1 ? 'care.rule.unhidden.one' : 'care.rule.unhidden.other', { list });
}
