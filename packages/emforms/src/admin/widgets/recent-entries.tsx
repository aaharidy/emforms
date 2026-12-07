/**
 * Recent Entries Widget
 *
 * Today's completions (vs yesterday), a 7-day sparkline and the last 5 entries.
 */

/**
 * External Dependencies
 */
import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { PageLink, QueryView, SkeletonRows } from '@/admin/components';
import { dashboardSummary } from '@/admin/lib/api';
import { formatNumber, formatRelative } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';

/** Shared query of both widgets. */
export function useDashboard() {
  return useQuery({ queryKey: ['emforms', 'dashboard'], queryFn: dashboardSummary, staleTime: 60_000 });
}

/** Tiny 7-day line on a baseline, last point marked (the numbers are in the accessible name). */
function Spark({ values }: { values: number[] }): ReactElement {
  const max = Math.max(...values, 1);
  const px = (i: number) => (i / Math.max(values.length - 1, 1)) * 116 + 4;
  const py = (v: number) => 36 - (v / max) * 30;
  const pts = values.map((v, i) => `${px(i)},${py(v)}`).join(' ');
  const last = values.length - 1;
  return (
    <svg
      viewBox="0 0 124 40"
      className="emf-admin-spark"
      role="img"
      aria-label={t('widget.recent.spark', { values: values.join(', ') })}
    >
      <line x1={4} x2={120} y1={36} y2={36} className="emf-admin-spark__base" />
      <polyline points={pts} fill="none" stroke="var(--emf-admin-viz-1)" strokeWidth={2} strokeLinejoin="round" />
      {last >= 0 ? <circle cx={px(last)} cy={py(values[last] ?? 0)} r={3} fill="var(--emf-admin-viz-1)" /> : null}
    </svg>
  );
}

/** Renders the widget. */
export function RecentEntriesWidget(): ReactElement {
  const query = useDashboard();
  return (
    <div className="emf-admin-widget" data-testid="emforms-widget-recent">
      <QueryView query={query} loading={<SkeletonRows rows={4} height={40} />}>
        {(d) => {
          return (
            <div className="emf-admin-stack">
              <div className="emf-admin-row-between">
                <div>
                  <p className="emf-admin-big">
                    {formatNumber(d.today)} <span className="emf-admin-muted">{t('widget.recent.today')}</span>
                  </p>
                  <p className="emf-admin-muted">
                    {t('widget.recent.yesterday', { count: formatNumber(d.yesterday) })}
                  </p>
                </div>
                <Spark values={d.last7} />
              </div>
              {d.recent.length ? (
                <ul className="emf-admin-list">
                  {d.recent.map((e) => (
                    <li key={e.id} className="emf-admin-list__row">
                      <PageLink to="/entries" query={{ form: e.formId, entry: e.id }} className="emf-admin-recent">
                        <span className="emf-admin-dot-slot">
                          {e.unread ? (
                            <span className="emf-admin-dot" title={t('widget.recent.unread')}>
                              <span className="emf-admin-sr">{t('widget.recent.unread')}</span>
                            </span>
                          ) : null}
                        </span>
                        <span>
                          <strong>{e.title || t('widget.recent.noName')}</strong>
                          <span className="emf-admin-muted emf-admin-block">{e.formTitle}</span>
                        </span>
                      </PageLink>
                      <time dateTime={e.createdAt} className="emf-admin-muted">
                        {formatRelative(e.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="emf-admin-muted">{t('widget.recent.empty')}</p>
              )}
              <PageLink to="/entries">{t('widget.recent.viewAll')}</PageLink>
            </div>
          );
        }}
      </QueryView>
    </div>
  );
}

export default RecentEntriesWidget;
