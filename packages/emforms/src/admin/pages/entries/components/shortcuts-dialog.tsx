/**
 * Shortcuts Dialog
 *
 * Lists the inbox keyboard shortcuts ("?" opens it).
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { AdminDialog } from '@/admin/components';
import { type MessageKey, t } from '@/admin/lib/i18n';

/**
 * Shortcuts Dialog Props
 */
export interface ShortcutsDialogProps {
  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** Keys and what they do. */
const KEYS: ReadonlyArray<[string[], MessageKey]> = [
  [['j', 'k'], 'entries.keys.move'],
  [['Enter'], 'entries.keys.open'],
  [['x'], 'entries.keys.select'],
  [['s'], 'entries.keys.star'],
  [['e', '#'], 'entries.keys.trash'],
  [['Esc'], 'entries.keys.clear'],
  [['?'], 'entries.keys.help'],
];

/** Renders the list. */
export function ShortcutsDialog({ onClose }: ShortcutsDialogProps): ReactElement {
  return (
    <AdminDialog title={t('entries.keys')} onOpenChange={(open) => !open && onClose()} testId="emforms-keys">
      <dl className="emf-admin-keys">
        {KEYS.map(([keys, label]) => (
          <div key={label} className="emf-admin-keys__row">
            <dt>
              {keys.map((k) => (
                <kbd key={k} className="emf-admin-kbd">
                  {k}
                </kbd>
              ))}
            </dt>
            <dd>{t(label)}</dd>
          </div>
        ))}
      </dl>
    </AdminDialog>
  );
}

export default ShortcutsDialog;
