/**
 * Secret Shown Once
 *
 * The generated signing secret right after a save, with Copy. It is dropped from state when the dialog closes.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { type ReactElement, useEffect, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { ti } from '../i18n';

/**
 * Secret Once Props
 */
export interface SecretOnceProps {
  /**
   * The secret to show.
   */
  secret: string;

  /**
   * Its label ("Signing secret").
   */
  label: string;

  /**
   * How the receiver uses it.
   */
  help: string | null;

  /**
   * Closes the dialog.
   */
  onDone: () => void;
}

/** Renders the one-time secret. */
export function SecretOnce({ secret, label, help, onDone }: SecretOnceProps): ReactElement {
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // the step replaces the form that held focus: move focus to Copy so it is not lost
  useEffect(() => {
    requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>('button')?.focus());
  }, []);

  /** Copies to the clipboard. */
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="emf-int-form" ref={rootRef}>
      <p className="emf-int-muted">{ti('int.once.body')}</p>
      <div className="emf-int-once">
        <span className="emf-int-once__label">{label}</span>
        <div className="emf-int-once__row">
          <code className="emf-int-once__value" data-testid="emforms-signing-secret">
            {secret}
          </code>
          <Button variant="secondary" size="base" onClick={copy}>
            {copied ? ti('int.once.copied') : ti('int.once.copy')}
          </Button>
        </div>
        <span className="emf-int-sr" role="status">
          {copied ? ti('int.once.copied') : ''}
        </span>
      </div>
      {help ? <p className="emf-int-help">{help}</p> : null}
      <div className="emf-int-dialog__actions">
        <Button variant="primary" onClick={onDone} data-testid="emforms-secret-done">
          {ti('int.done')}
        </Button>
      </div>
    </div>
  );
}

export default SecretOnce;
