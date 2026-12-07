/**
 * Edit Connection Dialog
 *
 * Rename, or replace the saved secret (also the "re-enter" step after the vault key was replaced). Saved secrets
 * show only their last 4 characters.
 */

/**
 * External Dependencies
 */
import { Button, Dialog, Input, SensitiveInput } from '@cloudflare/kumo';
import { type FormEvent, type ReactElement, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { ConnectionView, IntegrationSummary } from '@emforms/sdk';
import { updateConnection } from '../api';
import { DialogCloseButton, DialogHeader } from '@/admin/components';
import { ti } from '../i18n';
import { SecretOnce } from './secret-once';

/** What the dialog edits. */
export type EditMode = 'rename' | 'replace';

/**
 * Edit Dialog Props
 */
export interface EditDialogProps {
  /**
   * Connection being edited; null = closed.
   */
  connection: ConnectionView | null;

  /**
   * Its integration.
   */
  integration: IntegrationSummary | undefined;

  /**
   * Rename or replace.
   */
  mode: EditMode;

  /**
   * Closes the dialog.
   */
  onClose: () => void;

  /**
   * Called after a save.
   */
  onSaved: () => void;
}

/** Renders the dialog. */
export function EditDialog({ connection, integration, mode, onClose, onSaved }: EditDialogProps): ReactElement | null {
  const [label, setLabel] = useState(connection?.label ?? '');
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [once, setOnce] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  if (!connection) return null;

  /** After an error, focus the first field (Save lost focus while busy). */
  const focusProblem = () =>
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('input:not([type="hidden"])')?.focus());
  const fields = (integration?.fields ?? []).filter((f) => f.kind === 'secret');
  const isUrl = integration?.auth === 'url';
  const fieldName = isUrl ? 'URL' : 'secret';

  /** Closes and clears secrets. */
  const close = () => {
    setValues({});
    setOnce(null);
    setError(null);
    onClose();
  };

  /** Saves. */
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        mode === 'rename'
          ? await updateConnection({ id: connection.id, label })
          : await updateConnection({ id: connection.id, secrets: values });
      setValues({});
      if (!res.ok) {
        setError(res.message);
        focusProblem();
        return;
      }
      onSaved();
      if (res.generated.signingSecret) setOnce(res.generated.signingSecret);
      else close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      focusProblem();
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'rename'
      ? ti('int.rename.title', { label: connection.label })
      : ti('int.replace.title', { field: fieldName, label: connection.label });
  return (
    <Dialog.Root open onOpenChange={(open: boolean) => !open && !busy && close()}>
      <Dialog className="emf-admin-dialog emf-admin-dialog--md emf-int-dialog" size="base">
        <DialogHeader title={once ? ti('int.once.title') : title} />
        {once ? (
          <SecretOnce
            secret={once}
            label={integration?.signing?.label ?? ''}
            help={integration?.signing?.help ?? null}
            onDone={close}
          />
        ) : (
          <form ref={formRef} onSubmit={submit} className="emf-int-form" noValidate>
            <Dialog.Description className="emf-int-muted">
              {integration?.label ?? connection.integration}
            </Dialog.Description>
            {mode === 'rename' ? (
              <Input
                label={ti('int.connect.name')}
                value={label}
                maxLength={80}
                onChange={(e) => setLabel(e.target.value)}
              />
            ) : (
              fields.map((f) => (
                <div key={f.key} className="emf-int-form">
                  {connection.secretHints[f.key] ? (
                    <div className="emf-int-saved">
                      <span className="emf-int-saved__label">{ti('int.replace.saved')}</span>
                      <code className="emf-int-saved__value">••••••••{connection.secretHints[f.key]}</code>
                      <span className="emf-int-help">{ti('int.replace.savedHelp')}</span>
                    </div>
                  ) : null}
                  {isUrl ? (
                    <Input
                      label={ti('int.replace.new', { field: f.label })}
                      type="url"
                      autoComplete="off"
                      value={values[f.key] ?? ''}
                      {...(error ? { error, 'aria-invalid': true } : {})}
                      onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <SensitiveInput
                      label={ti('int.replace.new', { field: f.label })}
                      autoComplete="off"
                      value={values[f.key] ?? ''}
                      {...(error ? { error, 'aria-invalid': true } : {})}
                      onValueChange={(next: string) => setValues((v) => ({ ...v, [f.key]: next }))}
                    />
                  )}
                </div>
              ))
            )}
            {error && mode === 'rename' ? (
              <p className="emf-int-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="emf-int-dialog__actions">
              <Button type="button" variant="secondary" disabled={busy} onClick={close}>
                {ti('int.cancel')}
              </Button>
              <Button type="submit" variant="primary" loading={busy} disabled={busy}>
                {mode === 'rename' ? ti('int.rename.save') : ti('int.connect.save')}
              </Button>
            </div>
          </form>
        )}
        {once ? null : <DialogCloseButton disabled={busy} />}
      </Dialog>
    </Dialog.Root>
  );
}

export default EditDialog;
