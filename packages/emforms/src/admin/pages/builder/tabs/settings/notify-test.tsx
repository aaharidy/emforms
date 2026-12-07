/**
 * Notification Test
 *
 * "Send a test email" for one notification: sends the site's test email to its first address and shows the result
 * inline. Admins only (the route needs the settings role).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { PaperPlaneTilt } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { useCaps } from '@/admin/hooks';
import { sendTestEmail } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';

/**
 * Notify Test Props
 */
export interface NotifyTestProps {
  /**
   * Recipient addresses (the first one gets the test).
   */
  to: readonly string[];
}

/** Renders the button and its result line. */
export function NotifyTest({ to }: NotifyTestProps): ReactElement | null {
  const caps = useCaps();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const first = to[0];
  if (!caps.manageSettings) return null;
  /** Sends and reports. */
  const run = async (): Promise<void> => {
    if (!first) return;
    setBusy(true);
    setResult(null);
    try {
      await sendTestEmail(first);
      setResult({ ok: true, text: t('formset.notify.test.sent', { to: first }) });
    } catch (e) {
      setResult({ ok: false, text: t('formset.notify.test.failed', { message: e instanceof Error ? e.message : '' }) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="emf-admin-inline">
      <Button
        variant="secondary"
        size="base"
        icon={<PaperPlaneTilt size={14} aria-hidden="true" />}
        loading={busy}
        disabled={busy || !first}
        onClick={() => void run()}
      >
        {t('formset.notify.test')}
      </Button>
      <span role="status" className={result?.ok === false ? 'emf-admin-error-text' : 'emf-admin-ok-text'}>
        {result?.text ?? ''}
      </span>
    </div>
  );
}

export default NotifyTest;
