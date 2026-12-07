/**
 * Delete Form Dialog
 *
 * Names the entry count, offers "Close the form instead", deletes in batches with progress.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { ConfirmDialog } from '@/admin/components';
import { FORMS_KEY } from '@/admin/hooks';
import { deleteFormBatch, formStats } from '@/admin/lib/api';
import { rescueFocus } from '@/admin/lib/focus';
import { formatNumber } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import type { FormRow } from '@/routes/admin/types';

/**
 * Delete Form Dialog Props
 */
export interface DeleteFormDialogProps {
  /**
   * The form.
   */
  row: FormRow;

  /**
   * Closes the dialog.
   */
  onClose: () => void;

  /**
   * Closes the form instead (only for live forms).
   */
  onCloseForm?: (() => void) | undefined;

  /**
   * Runs after the delete (the row and this dialog unmount).
   */
  onDeleted?: (() => void) | undefined;
}

/** Renders the dialog. */
export function DeleteFormDialog({ row, onClose, onCloseForm, onDeleted }: DeleteFormDialogProps): ReactElement {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stats = useQuery({
    queryKey: ['emforms', 'form-stats', [row.id]],
    queryFn: () => formStats([row.id]),
    enabled: row.publishedRev !== null,
    staleTime: 30_000,
  });
  const entries = stats.data?.[0]?.entries ?? 0;
  /** Calls the delete route until it reports done. */
  const run = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      let total = 0;
      for (let i = 0; i < 10_000; i += 1) {
        const out = await deleteFormBatch(row.id);
        total += out.removed;
        setRemoved(total);
        if (out.done) break;
      }
      await qc.invalidateQueries({ queryKey: FORMS_KEY });
      onDeleted?.();
      // the row, its menu and this dialog are gone: keep focus on the page
      rescueFocus(
        () =>
          document.querySelector<HTMLElement>('[data-testid="emforms-new-form"]') ??
          document.querySelector<HTMLElement>('.emf-admin-search input'),
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <ConfirmDialog
      open
      destructive
      busy={busy}
      onOpenChange={(open) => !open && onClose()}
      title={
        entries > 0
          ? entries === 1
            ? t('forms.delete.titleEntry', { title: row.title })
            : entries === 1
              ? t('forms.delete.titleEntriesOne', { title: row.title })
              : t('forms.delete.titleEntries', { title: row.title, count: formatNumber(entries) })
          : t('forms.delete.title', { title: row.title })
      }
      description={row.publishedRev === null ? t('forms.delete.bodyEmpty') : t('forms.delete.bodyEntries')}
      confirmLabel={
        entries === 1
          ? t('forms.delete.confirmEntry')
          : entries > 0
            ? t('forms.delete.confirmEntries')
            : t('forms.delete.confirm')
      }
      onConfirm={() => void run()}
      secondaryAction={
        onCloseForm && !busy ? (
          <Button
            variant="secondary"
            onClick={() => {
              onCloseForm();
              onClose();
            }}
          >
            {t('forms.delete.closeInstead')}
          </Button>
        ) : undefined
      }
    >
      {busy ? (
        <p className="emf-admin-muted" role="status">
          {t('forms.delete.progress', { count: formatNumber(removed) })}
        </p>
      ) : null}
      {error ? (
        <p className="emf-admin-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}

export default DeleteFormDialog;
