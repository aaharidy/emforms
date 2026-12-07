/**
 * Copy Button
 *
 * Copies text, then says "Copied" with a check for two seconds and tells screen readers ("Link copied."). Falls back
 * to a hidden textarea when the Clipboard API is missing or refused.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { Check, Copy } from '@phosphor-icons/react';
import { type ReactElement, useEffect, useState } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';

/** Copies with the Clipboard API, else with a selected textarea; resolves true when it worked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // refused (no permission, not focused): try the old way
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.className = 'emf-admin-sr';
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/**
 * Copy Button Props
 */
export interface CopyButtonProps {
  /**
   * Text to copy.
   */
  text: string;

  /**
   * Button text ("Copy link").
   */
  label: string;

  /**
   * What screen readers hear after it worked ("Link copied.").
   */
  done: string;

  /**
   * A square icon button (the label becomes its name).
   * @default false
   */
  iconOnly?: boolean;

  /**
   * Test id.
   */
  testId?: string;
}

/** Renders the button. */
export function CopyButton({ text, label, done, iconOnly = false, testId }: CopyButtonProps): ReactElement {
  const { announce } = useBuilder();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);
  const icon = copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />;
  const text2 = copied ? t('care.share.copied') : label;
  return (
    <Button
      variant={iconOnly ? 'ghost' : 'secondary'}
      {...(iconOnly
        ? { shape: 'square' as const, 'aria-label': text2, className: 'emf-admin-snippet__copy' }
        : { icon })}
      data-copied={copied || undefined}
      onClick={() => {
        void copyText(text).then((ok) => {
          if (!ok) return;
          setCopied(true);
          announce(done);
        });
      }}
      data-testid={testId}
    >
      {iconOnly ? icon : text2}
    </Button>
  );
}

export default CopyButton;
