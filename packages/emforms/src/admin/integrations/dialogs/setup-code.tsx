/**
 * Setup Code
 *
 * Read-only code from an integration's `setup.code` (e.g. the Google Sheets Apps Script) with a Copy button.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { type ReactElement, useId, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { IntegrationSetupCode } from '@emforms/sdk';
import { ti } from '../i18n';

/**
 * Setup Code Props
 */
export interface SetupCodeProps {
  /**
   * Heading and text to copy.
   */
  code: IntegrationSetupCode;
}

/** Renders the code block and its Copy button. */
export function SetupCode({ code }: SetupCodeProps): ReactElement {
  const [copied, setCopied] = useState(false);
  const id = useId();

  /** Copies the exact text. */
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code.text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="emf-int-setup-code">
      <div className="emf-int-setup-code__head">
        <span id={`${id}-label`}>{code.label}</span>
        <Button variant="secondary" size="base" onClick={copy} data-testid="emforms-setup-code-copy">
          {copied ? ti('int.once.copied') : ti('int.code.copy', { label: code.label })}
        </Button>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable code must be reachable by keyboard */}
      <section className="emf-int-setup-code__text" tabIndex={0} aria-labelledby={`${id}-label`}>
        <pre>
          <code>{code.text}</code>
        </pre>
      </section>
      <span className="emf-int-sr" role="status">
        {copied ? ti('int.code.copied', { label: code.label }) : ''}
      </span>
    </div>
  );
}

export default SetupCode;
