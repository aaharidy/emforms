/**
 * More Reports Note
 *
 * The one quiet, text-only line about more reports when no add-on fills the report cards (DESIGN §6 rule 2, §11
 * decision 2). Dismissed for this browser; no locked charts.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { ChartPieSlice, X } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';

/** Browser storage key of the dismissal. */
const KEY = 'emforms.analytics.moreReports.hidden';

/** Reads the dismissal (storage can be blocked). */
function isHidden(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Renders the note until it is dismissed. */
export function MoreReportsNote(): ReactElement | null {
  const [hidden, setHidden] = useState(isHidden);
  if (hidden) return null;
  return (
    <aside className="emf-admin-note" aria-label={t('reports.more.label')} data-testid="emforms-more-reports">
      <ChartPieSlice size={16} aria-hidden="true" />
      <p className="emf-admin-note__text">{t('reports.more.body')}</p>
      <Button
        variant="ghost"
        shape="square"
        aria-label={t('reports.more.hide')}
        onClick={() => {
          try {
            window.localStorage.setItem(KEY, '1');
          } catch {
            // blocked storage: hide for this visit only
          }
          setHidden(true);
        }}
      >
        <X size={16} aria-hidden="true" />
      </Button>
    </aside>
  );
}

export default MoreReportsNote;
