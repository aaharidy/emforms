/**
 * Forms Health Widget
 *
 * Problems with a fix link; "Everything is working." when clean.
 */

/**
 * External Dependencies
 */
import { CheckCircle, Info, WarningCircle } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { PageLink, QueryView, SkeletonRows } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import type { HealthItem } from '@/routes/admin/types';
import { useDashboard } from './recent-entries';

/** One health problem with its fix link. */
function Item({ item }: { item: HealthItem }): ReactElement {
  const Icon = item.level === 'info' ? Info : WarningCircle;
  const link =
    item.id === 'spam-cap' ? (
      <PageLink to="/entries" query={{ form: item.formId ?? null, folder: 'spam' }}>
        {t('health.spam-cap.fix')}
      </PageLink>
    ) : (
      <PageLink
        to="/settings"
        query={{ section: item.id === 'email-missing' ? 'email' : item.id === 'files-missing' ? 'files' : 'system' }}
      >
        {t(`health.${item.id}.fix`)}
      </PageLink>
    );
  return (
    <li className={`emf-admin-health emf-admin-health--${item.level}`}>
      <Icon size={18} aria-hidden="true" />
      <div>
        <p className="emf-admin-health__title">{t(`health.${item.id}.title`, { form: item.formTitle ?? '' })}</p>
        <p className="emf-admin-muted">{t(`health.${item.id}.body`)}</p>
      </div>
      {link}
    </li>
  );
}

/** Renders the widget. */
export function FormsHealthWidget(): ReactElement {
  const query = useDashboard();
  return (
    <div className="emf-admin-widget" data-testid="emforms-widget-health">
      <QueryView query={query} loading={<SkeletonRows rows={3} height={48} />}>
        {(d) =>
          d.health.length ? (
            <div className="emf-admin-stack">
              <p className="emf-admin-muted">
                {d.health.length === 1
                  ? t('widget.health.countOne')
                  : t('widget.health.count', { count: d.health.length })}
              </p>
              <ul className="emf-admin-stack-sm">
                {d.health.map((h) => (
                  <Item key={`${h.id}:${h.formId ?? ''}`} item={h} />
                ))}
              </ul>
            </div>
          ) : (
            <p className="emf-admin-ok-text">
              <CheckCircle size={18} aria-hidden="true" /> {t('widget.health.ok')}
            </p>
          )
        }
      </QueryView>
    </div>
  );
}

export default FormsHealthWidget;
