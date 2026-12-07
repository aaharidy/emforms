/**
 * Status Badge
 *
 * Shows draft / published / closed for a form (text, never colour alone).
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { FormStatus } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';

/**
 * Status Badge Props
 */
export interface StatusBadgeProps {
  /**
   * Current form status.
   */
  status: FormStatus;
}

/** Renders the status as a subtle badge (Kumo's filled green is 3.65:1; this pair passes AA). */
export function StatusBadge({ status }: StatusBadgeProps): ReactElement {
  return (
    <span className={`emf-admin-badge emf-admin-badge--${status}`}>
      <span className="emf-admin-badge__dot" aria-hidden="true" />
      {t(`common.status.${status}`)}
    </span>
  );
}

export default StatusBadge;
