/**
 * Error State
 *
 * What went wrong and a retry; a role refusal shows "ask an admin" and no retry.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { ArrowClockwise, LockSimple, WarningCircle } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { isForbidden } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';

/**
 * Error State Props
 */
export interface ErrorStateProps {
  /**
   * The error thrown by the query.
   */
  error: unknown;

  /**
   * Retries the query.
   */
  onRetry?: () => void;
}

/** Renders the error with a retry button. */
export function ErrorState({ error, onRetry }: ErrorStateProps): ReactElement {
  if (isForbidden(error)) {
    return (
      <div className="emf-admin-error" role="alert" data-testid="emforms-forbidden">
        <LockSimple size={20} aria-hidden="true" />
        <div>
          <p className="emf-admin-error__title">{t('common.forbidden.title')}</p>
          <p className="emf-admin-error__body">{t('common.forbidden.body')}</p>
        </div>
      </div>
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div className="emf-admin-error" role="alert" data-testid="emforms-error">
      <WarningCircle size={20} aria-hidden="true" />
      <div>
        <p className="emf-admin-error__title">{t('common.error.title')}</p>
        <p className="emf-admin-error__body">{t('common.error.body', { message })}</p>
      </div>
      {onRetry ? (
        <Button
          variant="secondary"
          size="base"
          icon={<ArrowClockwise size={16} aria-hidden="true" />}
          onClick={onRetry}
        >
          {t('common.retry')}
        </Button>
      ) : null}
    </div>
  );
}

export default ErrorState;
