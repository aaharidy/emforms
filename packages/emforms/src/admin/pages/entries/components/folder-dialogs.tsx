/**
 * Folder Dialogs
 *
 * "Not spam" (with "Send the notifications now"), "Delete for good" and "Empty spam / trash" (batched).
 */

/**
 * External Dependencies
 */
import { Switch } from '@cloudflare/kumo';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { ConfirmDialog } from '@/admin/components';
import { deleteEntries, emptyFolder, updateEntries } from '@/admin/lib/api';
import { formatNumber } from '@/admin/lib/format';
import { t, tn } from '@/admin/lib/i18n';
import type { EntryCounts } from '@/routes/admin/types';

/** Which dialog is open. */
export type FolderDialogState =
  | null
  | { kind: 'notSpam'; ids: string[] }
  | { kind: 'delete'; ids: string[] }
  | { kind: 'empty'; folder: 'spam' | 'trash' };

/**
 * Folder Dialogs Props
 */
export interface FolderDialogsProps {
  /**
   * Open dialog.
   */
  state: FolderDialogState;

  /**
   * Form id.
   */
  formId: string;

  /**
   * Folder counts (from counters).
   */
  counts: EntryCounts | undefined;

  /**
   * Closes the dialog.
   */
  onClose: () => void;

  /**
   * Reports the result.
   */
  onDone: (message: string) => void;
}

/** Renders the open dialog, if any. */
export function FolderDialogs({ state, formId, counts, onClose, onDone }: FolderDialogsProps): ReactElement | null {
  const qc = useQueryClient();
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!state) return null;
  /** Runs the job, refreshes lists and closes. */
  const go = async (job: () => Promise<string>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const message = await job();
      await qc.invalidateQueries({ queryKey: ['emforms', 'entries'] });
      await qc.invalidateQueries({ queryKey: ['emforms', 'entry-counts'] });
      onDone(message);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const errorLine = error ? (
    <p className="emf-admin-error-text" role="alert">
      {error}
    </p>
  ) : null;
  if (state.kind === 'notSpam') {
    const n = state.ids.length;
    return (
      <ConfirmDialog
        open
        busy={busy}
        onOpenChange={(o) => !o && onClose()}
        title={tn('entries.notSpam.titleOne', 'entries.notSpam.title', n)}
        description={t('entries.notSpam.body')}
        confirmLabel={t('entries.notSpam.confirm')}
        onConfirm={() =>
          void go(async () =>
            t('entries.done.not_spam', { count: (await updateEntries(state.ids, 'not_spam', notify)).updated }),
          )
        }
      >
        <Switch label={t('entries.notSpam.notify')} checked={notify} onCheckedChange={(v: boolean) => setNotify(v)} />
        <p className="emf-admin-help">{t('entries.notSpam.notify.help')}</p>
        {errorLine}
      </ConfirmDialog>
    );
  }
  if (state.kind === 'delete') {
    const n = state.ids.length;
    return (
      <ConfirmDialog
        open
        destructive
        busy={busy}
        onOpenChange={(o) => !o && onClose()}
        title={tn('entries.delete.titleOne', 'entries.delete.title', n)}
        description={t('entries.delete.body')}
        confirmLabel={t('entries.delete.confirm')}
        onConfirm={() => void go(async () => t('entries.done.delete', { count: await deleteEntries(state.ids) }))}
      >
        {errorLine}
      </ConfirmDialog>
    );
  }
  const count = state.folder === 'spam' && counts ? formatNumber(counts.spam) : '';
  return (
    <ConfirmDialog
      open
      destructive
      busy={busy}
      onOpenChange={(o) => !o && onClose()}
      title={
        state.folder === 'spam'
          ? t('entries.empty.confirmSpam', { count }).replace('  ', ' ')
          : t('entries.empty.confirmTrash', { count }).replace('  ', ' ')
      }
      description={t('entries.empty.confirmBody')}
      confirmLabel={t('entries.empty.confirm')}
      onConfirm={() =>
        void go(async () => {
          let removed = 0;
          for (let i = 0; i < 1000; i += 1) {
            const out = await emptyFolder(formId, state.folder);
            removed += out.removed;
            if (out.done) break;
          }
          return t('entries.done.delete', { count: removed });
        })
      }
    >
      {errorLine}
    </ConfirmDialog>
  );
}

export default FolderDialogs;
