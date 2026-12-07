/**
 * Versions Dialog
 *
 * The last 20 published versions; restoring copies one into the draft (nothing goes live until publish).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { useQuery } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { AdminDialog, QueryView } from '@/admin/components';
import { getForm, listVersions, restoreVersion } from '@/admin/lib/api';
import { formatDateTime } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';

/**
 * Versions Dialog Props
 */
export interface VersionsDialogProps {
  /**
   * Saves pending changes; resolves with the revision.
   */
  flush: () => Promise<string>;

  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** Renders the dialog. */
export function VersionsDialog({ flush, onClose }: VersionsDialogProps): ReactElement {
  const { state, dispatch, readOnly, announce } = useBuilder();
  const query = useQuery({
    queryKey: ['emforms', 'versions', state.formId],
    queryFn: () => listVersions(state.formId),
  });
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Saves, restores on the server, then loads the restored draft into the builder. */
  const restore = async (rev: number): Promise<void> => {
    setBusy(rev);
    setError(null);
    try {
      const revision = await flush();
      await restoreVersion(state.formId, revision, rev);
      const fresh = await getForm(state.formId);
      dispatch({ type: 'load', detail: fresh });
      announce(t('versions.restored', { rev }));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  };
  return (
    <AdminDialog
      onOpenChange={(open) => !open && busy === null && onClose()}
      closeDisabled={busy !== null}
      title={t('versions.title')}
      description={t('versions.desc')}
      footer={
        <Button variant="secondary" onClick={onClose} disabled={busy !== null}>
          {t('common.close')}
        </Button>
      }
    >
      <QueryView query={query}>
        {(rows) =>
          rows.length ? (
            <ul className="emf-admin-list">
              {rows.map((v) => (
                <li key={v.rev} className="emf-admin-list__row">
                  <div>
                    <strong>{t('versions.row', { rev: v.rev })}</strong>
                    <div className="emf-admin-muted">
                      {t('versions.meta', { date: formatDateTime(v.createdAt), count: v.questions })}
                    </div>
                  </div>
                  {!readOnly ? (
                    <Button
                      variant="secondary"
                      size="base"
                      loading={busy === v.rev}
                      disabled={busy !== null}
                      onClick={() => void restore(v.rev)}
                    >
                      {t('versions.restore', { rev: v.rev })}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="emf-admin-muted">{t('versions.empty')}</p>
          )
        }
      </QueryView>
      {error ? (
        <p className="emf-admin-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </AdminDialog>
  );
}

export default VersionsDialog;
