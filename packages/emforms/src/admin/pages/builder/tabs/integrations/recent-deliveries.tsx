/**
 * Recent Deliveries
 *
 * The last 5 deliveries of the form in fixed columns: status, where it went (the connection's name), when, and Retry
 * for failed ones. A send that was removed from the form says so and has no Retry.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { IntegrationUse } from '@emforms/schema';
import type { ConnectionView, IntegrationSummary } from '@emforms/sdk';
import { PageLink, QueryView } from '@/admin/components';
import { useCaps } from '@/admin/hooks';
import { useCatalog, useConnections } from '@/admin/integrations/hooks';
import { recentDeliveries, retryDelivery } from '@/admin/lib/api';
import { formatDateTime, formatRelative } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';

/** "Slack #customer-voice": the connection name, else the integration name; null when the send was removed. */
export function deliveryTarget(
  useId: string,
  uses: readonly IntegrationUse[],
  connections: readonly ConnectionView[],
  catalog: readonly IntegrationSummary[],
): string | null {
  const use = uses.find((u) => u.id === useId);
  if (!use) return null;
  const conn = connections.find((c) => c.id === use.connectionId);
  return conn?.label ?? catalog.find((i) => i.id === use.integration)?.label ?? use.integration;
}

/** "Retry" for one failed delivery (sends it again; the list refreshes). */
function RetryButton({ formId, entryId, useId }: { formId: string; entryId: string; useId: string }): ReactElement {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const retry = useMutation({
    mutationFn: () => retryDelivery(entryId, useId),
    onSuccess: async (r) => {
      setNote(t(r.queued ? 'integrations.recent.queued' : 'integrations.recent.none'));
      await qc.invalidateQueries({ queryKey: ['emforms', 'deliveries', formId] });
    },
    onError: (e) => setNote(e instanceof Error ? e.message : ''),
  });
  return (
    <span className="emf-admin-dlv__action">
      <Button
        variant="secondary"
        size="base"
        loading={retry.isPending}
        disabled={retry.isPending}
        onClick={() => retry.mutate()}
        data-testid="emforms-recent-retry"
      >
        {t('integrations.recent.retry')}
      </Button>
      <span className="emf-admin-muted" role="status">
        {note}
      </span>
    </span>
  );
}

/**
 * Recent Deliveries Props
 */
export interface RecentDeliveriesProps {
  /**
   * Form id.
   */
  formId: string;

  /**
   * The form's sends (to name each delivery).
   */
  uses: readonly IntegrationUse[];
}

/** Renders the card. */
export function RecentDeliveries({ formId, uses }: RecentDeliveriesProps): ReactElement {
  const caps = useCaps();
  const connections = useConnections();
  const catalog = useCatalog();
  const deliveries = useQuery({
    queryKey: ['emforms', 'deliveries', formId],
    queryFn: () => recentDeliveries(formId),
  });
  return (
    <section className="emf-admin-card emf-admin-card--pad" aria-labelledby="emf-dlv-h">
      <h3 id="emf-dlv-h" className="emf-admin-h3">
        {t('integrations.recent')}
      </h3>
      <QueryView query={deliveries}>
        {(rows) =>
          rows.length ? (
            <ul className="emf-admin-dlv" data-testid="emforms-recent-deliveries">
              {rows.map((d) => {
                const target = deliveryTarget(d.useId, uses, connections.data ?? [], catalog.data ?? []);
                return (
                  <li key={`${d.useId}:${d.entryId}:${d.at}`} className="emf-admin-dlv__row">
                    <span className={`emf-admin-dlv__status ${d.ok ? 'emf-admin-ok-text' : 'emf-admin-error-text'}`}>
                      {d.ok ? (
                        <CheckCircle size={16} aria-hidden="true" />
                      ) : (
                        <WarningCircle size={16} aria-hidden="true" />
                      )}
                      {d.ok ? t('integrations.recent.ok') : t('care.dlv.failed')}
                    </span>
                    <span className="emf-admin-dlv__target">
                      <span className="emf-admin-dlv__name">{target ?? t('care.dlv.removed')}</span>
                      {!d.ok && d.error?.message ? (
                        <span className="emf-admin-muted emf-admin-dlv__why">{d.error.message}</span>
                      ) : null}
                    </span>
                    <span className="emf-admin-dlv__when">
                      <time dateTime={d.at} title={formatDateTime(d.at)} className="emf-admin-muted">
                        {formatRelative(d.at)}
                      </time>
                      {caps.viewEntries ? (
                        <PageLink to="/entries" query={{ form: formId, entry: d.entryId }}>
                          {t('care.dlv.entry')}
                        </PageLink>
                      ) : null}
                    </span>
                    {!d.ok && caps.manageSettings && target ? (
                      <RetryButton formId={formId} entryId={d.entryId} useId={d.useId} />
                    ) : (
                      <span className="emf-admin-dlv__action" />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="emf-admin-muted">{t('integrations.recent.empty')}</p>
          )
        }
      </QueryView>
    </section>
  );
}

export default RecentDeliveries;
