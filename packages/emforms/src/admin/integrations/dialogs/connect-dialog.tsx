/**
 * Connect Dialog
 *
 * Builds the connect form from the integration's `auth` (no per-integration React). Saves through verify; a
 * generated signing secret is shown once, then dropped from state.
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
import { createConnection } from '../api';
import { DialogCloseButton, DialogHeader } from '@/admin/components';
import { ti } from '../i18n';
import { SecretOnce } from './secret-once';
import { SetupCode } from './setup-code';

/**
 * Connect Dialog Props
 */
export interface ConnectDialogProps {
  /**
   * Integration to connect; null = closed.
   */
  integration: IntegrationSummary | null;

  /**
   * Closes the dialog.
   */
  onClose: () => void;

  /**
   * Called after a successful save.
   */
  onSaved: (connection: ConnectionView) => void;
}

/** Field problem shown under its input. */
interface FieldError {
  /** Field key, or null for the whole form. */
  field: string | null;
  /** Safe message. */
  message: string;
}

/** A field label inside a sentence: "Webhook URL" → "webhook URL"; acronyms ("API key") stay. */
export function inSentence(label: string): string {
  return /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;
}

/** Renders the dialog. */
export function ConnectDialog({ integration, onClose, onSaved }: ConnectDialogProps): ReactElement | null {
  const [label, setLabel] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<FieldError | null>(null);
  const [busy, setBusy] = useState(false);
  const [once, setOnce] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  /** After an error: focus the field to fix, else Save (it lost focus while busy). */
  const focusProblem = () =>
    requestAnimationFrame(() => {
      const form = formRef.current;
      (
        form?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
        form?.querySelector<HTMLElement>('[data-testid="emforms-connect-save"]')
      )?.focus();
    });

  /** Clears every value (secrets never outlive the dialog). */
  const reset = () => {
    setLabel('');
    setValues({});
    setError(null);
    setOnce(null);
    setBusy(false);
  };

  /** Closes and clears. */
  const close = () => {
    reset();
    onClose();
  };

  if (!integration) return null;
  const isUrl = integration.auth === 'url';

  /** Verifies and saves. */
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const missing = integration.fields.find((f) => f.kind === 'secret' && !values[f.key]?.trim());
    if (missing) {
      setError({ field: missing.key, message: ti('int.connect.required', { label: inSentence(missing.label) }) });
      focusProblem();
      return;
    }
    setBusy(true);
    setError(null);
    const secrets: Record<string, string> = {};
    const config: Record<string, string> = {};
    for (const f of integration.fields)
      if (values[f.key]) (f.kind === 'secret' ? secrets : config)[f.key] = values[f.key] ?? '';
    try {
      const res = await createConnection({ integration: integration.id, label, secrets, config });
      setValues({});
      if (!res.ok) {
        setError({ field: res.field, message: res.message });
        focusProblem();
        return;
      }
      onSaved(res.connection);
      if (res.generated.signingSecret) setOnce(res.generated.signingSecret);
      else close();
    } catch (e) {
      setError({ field: null, message: e instanceof Error ? e.message : String(e) });
      focusProblem();
    } finally {
      setBusy(false);
    }
  };

  const title =
    isUrl && integration.id === 'core/webhook'
      ? ti('int.connect.webhook.title')
      : ti('int.connect.title', { label: integration.label });
  return (
    <Dialog.Root open onOpenChange={(open: boolean) => !open && !busy && close()}>
      <Dialog className="emf-admin-dialog emf-admin-dialog--md emf-int-dialog" size="base">
        <DialogHeader title={once ? ti('int.once.title') : title} />
        {once ? (
          <SecretOnce
            secret={once}
            label={integration.signing?.label ?? ''}
            help={integration.signing?.help ?? null}
            onDone={close}
          />
        ) : (
          <form ref={formRef} onSubmit={submit} className="emf-int-form" data-testid="emforms-connect-form" noValidate>
            <Dialog.Description className="emf-int-muted">
              {isUrl ? ti('int.connect.webhook.desc') : ti('int.connect.key.desc')}
            </Dialog.Description>
            {integration.setup ? (
              <div className="emf-int-steps">
                <p className="emf-int-steps__title">{ti('int.connect.steps', { label: integration.label })}</p>
                <ol>
                  {integration.setup.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
                {integration.setup.code ? <SetupCode code={integration.setup.code} /> : null}
              </div>
            ) : null}
            <Input
              label={ti('int.connect.name')}
              description={ti('int.connect.name.help')}
              value={label}
              placeholder={integration.label}
              maxLength={80}
              onChange={(e) => setLabel(e.target.value)}
            />
            {integration.fields.map((f) => {
              const fieldError = error?.field === f.key ? error.message : undefined;
              // Kumo shows an error instead of the hint, so the error goes under the hint inside the description.
              const description =
                f.help || fieldError ? (
                  <>
                    {f.help}{' '}
                    {f.helpUrl ? (
                      <a href={f.helpUrl} target="_blank" rel="noreferrer noopener">
                        {ti('int.connect.where')}
                      </a>
                    ) : null}
                    {fieldError ? (
                      <span className="emf-int-field-error" role="alert" data-testid="emforms-connect-field-error">
                        {fieldError}
                      </span>
                    ) : null}
                  </>
                ) : undefined;
              const common = {
                label: f.label,
                ...(description ? { description } : {}),
                ...(fieldError ? { 'aria-invalid': true } : {}),
                required: f.kind === 'secret',
                autoComplete: 'off',
                spellCheck: false,
                ...(f.placeholder ? { placeholder: f.placeholder } : {}),
              };
              return isUrl ? (
                <Input
                  key={f.key}
                  {...common}
                  type="url"
                  inputMode="url"
                  value={values[f.key] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                />
              ) : (
                <SensitiveInput
                  key={f.key}
                  {...common}
                  value={values[f.key] ?? ''}
                  onValueChange={(next: string) => setValues((v) => ({ ...v, [f.key]: next }))}
                />
              );
            })}
            {error && error.field === null ? (
              <p className="emf-int-error" role="alert">
                {error.message}
              </p>
            ) : null}
            <div className="emf-int-dialog__actions">
              <Button type="button" variant="secondary" disabled={busy} onClick={close}>
                {ti('int.cancel')}
              </Button>
              <Button type="submit" variant="primary" loading={busy} disabled={busy} data-testid="emforms-connect-save">
                {busy ? ti('int.connect.saving') : isUrl ? ti('int.connect.saveWebhook') : ti('int.connect.save')}
              </Button>
            </div>
          </form>
        )}
        {once ? null : <DialogCloseButton disabled={busy} />}
      </Dialog>
    </Dialog.Root>
  );
}

export default ConnectDialog;
