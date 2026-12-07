/**
 * Confirm Dialog
 *
 * Kumo alert dialog for destructive or important actions: names the count, the button names the action.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import type { ReactElement, ReactNode } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import { AdminDialog } from '@emforms/sdk/admin-ui';

/**
 * Confirm Dialog Props
 */
export interface ConfirmDialogProps {
  /**
   * Open state.
   */
  open: boolean;

  /**
   * Called when the dialog asks to close (Esc, Cancel).
   */
  onOpenChange: (open: boolean) => void;

  /**
   * Question, e.g. "Delete 3 entries?".
   */
  title: string;

  /**
   * Consequences.
   */
  description?: ReactNode;

  /**
   * Extra content (a switch, a progress line).
   */
  children?: ReactNode;

  /**
   * Confirm button label (names the action).
   */
  confirmLabel: string;

  /**
   * Cancel button label.
   * @default 'Cancel'
   */
  cancelLabel?: string;

  /**
   * Red confirm button.
   * @default false
   */
  destructive?: boolean;

  /**
   * Action running: buttons are disabled.
   * @default false
   */
  busy?: boolean;

  /**
   * Runs the action.
   */
  onConfirm: () => void;

  /**
   * A safer alternative on the start of the footer ("Close the form instead").
   */
  secondaryAction?: ReactNode;
}

/** Renders the confirm dialog. */
export function ConfirmDialog(props: ConfirmDialogProps): ReactElement {
  const { open, onOpenChange, title, description, children, confirmLabel, destructive = false, busy = false } = props;
  return (
    <AdminDialog
      open={open}
      onOpenChange={(next) => !busy && onOpenChange(next)}
      role="alertdialog"
      title={title}
      description={description}
      closeDisabled={busy}
      footerStart={props.secondaryAction}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={() => onOpenChange(false)}>
            {props.cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            loading={busy}
            disabled={busy}
            onClick={props.onConfirm}
            data-testid="emforms-confirm"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </AdminDialog>
  );
}

export default ConfirmDialog;
