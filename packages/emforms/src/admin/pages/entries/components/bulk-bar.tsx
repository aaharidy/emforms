/**
 * Bulk Bar
 *
 * Replaces the tools row while rows are selected; announces the count; actions depend on the folder.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { EntryAction, Folder } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import type { Capabilities } from '@/routes/admin/types';

/** One bulk request. */
export type BulkRequest = EntryAction | 'delete' | 'not_spam_dialog';

/**
 * Bulk Bar Props
 */
export interface BulkBarProps {
  /**
   * Selected count.
   */
  count: number;

  /**
   * Folder.
   */
  folder: Folder;

  /**
   * What the user may do.
   */
  caps: Capabilities;

  /**
   * An action is running.
   */
  busy: boolean;

  /**
   * Runs an action.
   */
  onAction: (action: BulkRequest) => void;

  /**
   * Clears the selection.
   */
  onClear: () => void;
}

/** Buttons per folder. */
const ACTIONS: Record<Folder, Array<{ action: BulkRequest; label: Parameters<typeof t>[0] }>> = {
  inbox: [
    { action: 'read', label: 'entries.bulk.read' },
    { action: 'unread', label: 'entries.bulk.unread' },
    { action: 'spam', label: 'entries.bulk.spam' },
    { action: 'trash', label: 'entries.bulk.trash' },
  ],
  spam: [
    { action: 'not_spam_dialog', label: 'entries.bulk.notSpam' },
    { action: 'trash', label: 'entries.bulk.trash' },
  ],
  trash: [{ action: 'restore', label: 'entries.bulk.restore' }],
};

/** Renders the bar. */
export function BulkBar({ count, folder, caps, busy, onAction, onClear }: BulkBarProps): ReactElement {
  return (
    <div className="emf-admin-bulk" data-testid="emforms-bulk-bar">
      <p className="emf-admin-bulk__count" role="status" aria-atomic="true">
        {t('entries.bulk.selected', { count })}
      </p>
      {ACTIONS[folder].map((a) => (
        <Button
          key={a.action}
          variant="secondary"
          size="base"
          disabled={busy}
          onClick={() => onAction(a.action)}
          data-testid={`emforms-bulk-${a.action}`}
        >
          {t(a.label)}
        </Button>
      ))}
      {folder !== 'inbox' && caps.deleteEntries ? (
        <Button variant="secondary-destructive" size="base" disabled={busy} onClick={() => onAction('delete')}>
          {t('entries.bulk.delete')}
        </Button>
      ) : null}
      <Button variant="ghost" size="base" onClick={onClear} data-testid="emforms-bulk-clear">
        {t('entries.bulk.clear')}
      </Button>
    </div>
  );
}

export default BulkBar;
