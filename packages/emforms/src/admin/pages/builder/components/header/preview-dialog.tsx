/**
 * Preview Dialog
 *
 * Full-screen preview of the draft (same renderer as the site), with display mode and device size. Esc closes.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { AdminDialog } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import { Preview } from '../../tabs/build/preview';

/**
 * Preview Dialog Props
 */
export interface PreviewDialogProps {
  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** Renders the dialog. */
export function PreviewDialog({ onClose }: PreviewDialogProps): ReactElement {
  const { state } = useBuilder();
  return (
    <AdminDialog
      onOpenChange={(open) => !open && onClose()}
      size="xl"
      className="emf-admin-preview-dialog"
      title={t('builder.preview.title', { title: state.title })}
      description={t('builder.preview.help')}
      testId="emforms-preview-dialog"
    >
      <Preview draft={state.draft} selectedId={null} slug={state.slug} large />
    </AdminDialog>
  );
}

export default PreviewDialog;
