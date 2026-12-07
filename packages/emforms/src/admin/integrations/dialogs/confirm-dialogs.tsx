/**
 * Delete + Rotate Confirm Dialogs
 *
 * Kumo alert dialogs that name what changes. Rotation runs its steps from the browser and shows progress.
 */

/**
 * External Dependencies
 */
import { Button, Dialog } from '@cloudflare/kumo';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { ConnectionView, RotateStepView } from '@emforms/sdk';
import { deleteConnection, rotateStep } from '../api';
import { DialogCloseButton, DialogHeader } from '@/admin/components';
import { ti } from '../i18n';

/**
 * Delete Dialog Props
 */
export interface DeleteDialogProps {
  /**
   * Connection to delete; null = closed.
   */
  connection: ConnectionView | null;

  /**
   * Closes the dialog.
   */
  onClose: () => void;

  /**
   * Called after the delete.
   */
  onDeleted: (label: string) => void;
}

/** Confirms deleting a connection, naming the forms that use it. */
export function DeleteDialog({ connection, onClose, onDeleted }: DeleteDialogProps): ReactElement | null {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!connection) return null;
  const forms = connection.usedBy.map((f) => f.title).join(', ');

  /** Deletes. */
  const confirm = async () => {
    setBusy(true);
    try {
      await deleteConnection(connection.id);
      onDeleted(connection.label);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root role="alertdialog" open onOpenChange={(open: boolean) => !open && !busy && onClose()}>
      <Dialog className="emf-admin-dialog emf-admin-dialog--md emf-int-dialog" size="base">
        <DialogHeader
          title={ti('int.delete.title', { label: connection.label })}
          description={
            connection.usedBy.length
              ? ti('int.delete.used', { count: connection.usedBy.length, forms })
              : ti('int.delete.unused')
          }
        />
        {error ? (
          <p className="emf-int-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="emf-int-dialog__actions">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {ti('int.delete.keep')}
          </Button>
          <Button
            variant="destructive"
            loading={busy}
            disabled={busy}
            onClick={confirm}
            data-testid="emforms-delete-confirm"
          >
            {ti('int.delete.confirm')}
          </Button>
        </div>
        <DialogCloseButton disabled={busy} />
      </Dialog>
    </Dialog.Root>
  );
}

/**
 * Rotate Dialog Props
 */
export interface RotateDialogProps {
  /**
   * Open state.
   */
  open: boolean;

  /**
   * Connections that will be re-encrypted.
   */
  count: number;

  /**
   * Key id after the rotation.
   */
  nextKid: number;

  /**
   * Closes the dialog.
   */
  onClose: () => void;

  /**
   * Called when the rotation finished.
   */
  onDone: (kid: number) => void;
}

/** Confirms and runs a key rotation step by step. */
export function RotateDialog({ open, count, nextKid, onClose, onDone }: RotateDialogProps): ReactElement | null {
  const [step, setStep] = useState<RotateStepView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) return null;

  /** Runs steps until finished (each re-encrypts up to 20 connections). */
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      let last: RotateStepView | null = null;
      for (let i = 0; i < 100 && !last?.finished; i++) {
        last = await rotateStep();
        setStep(last);
      }
      if (last?.finished) {
        onDone(last.kid);
        setStep(null);
        onClose();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root role="alertdialog" open onOpenChange={(next: boolean) => !next && !busy && onClose()}>
      <Dialog className="emf-admin-dialog emf-admin-dialog--md emf-int-dialog" size="base">
        <DialogHeader title={ti('int.rotate.title')} description={ti('int.rotate.body', { count, next: nextKid })} />
        <p className="emf-int-progress" role="status">
          {step && !step.finished ? ti('int.rotate.progress', { done: step.done, total: step.total }) : ''}
        </p>
        {step && step.total > 0 ? <progress className="emf-int-meter" max={step.total} value={step.done} /> : null}
        {error ? (
          <p className="emf-int-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="emf-int-dialog__actions">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {ti('int.cancel')}
          </Button>
          <Button variant="primary" loading={busy} disabled={busy} onClick={run} data-testid="emforms-rotate-confirm">
            {ti('int.vault.rotate')}
          </Button>
        </div>
        <DialogCloseButton disabled={busy} />
      </Dialog>
    </Dialog.Root>
  );
}
