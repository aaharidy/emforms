/**
 * Entry Deliveries
 *
 * Where this entry was sent: the connection's name (then the app), a status badge, the reason in plain words and,
 * for admins, "Retry now" (the send runs during the call and its result shows here) or "Fix connection" when the
 * target waits for a broken connection. Error codes stay out of the text (they are in the tooltip).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { PageLink } from '@/admin/components';
import { useCaps } from '@/admin/hooks';
import { asSentence } from '@/admin/integrations/format';
import { useCatalog, useConnections } from '@/admin/integrations/hooks';
import { holdFocus } from '@/admin/lib/focus';
import { retryDelivery } from '@/admin/lib/api';
import { type MessageKey, t } from '@/admin/lib/i18n';
import type { DeliveryRetryResult, EntryDelivery } from '@/routes/admin/types';

/**
 * Entry Deliveries Props
 */
export interface EntryDeliveriesProps {
  /**
   * Entry id.
   */
  entryId: string;

  /**
   * The entry's delivery targets.
   */
  deliveries: EntryDelivery[];
}

/** Name of a target: the connection, else the app, else a generic word. */
export function targetLabel(kind: string, id: string, integrationLabel?: string, connectionLabel?: string): string {
  if (id === 'autoresponder') return t('drawer.target.autoresponder');
  if (kind === 'email') return t('drawer.target.team');
  if (connectionLabel) return connectionLabel;
  if (integrationLabel) return integrationLabel;
  return t(kind === 'webhook' ? 'drawer.target.webhook' : 'drawer.target.integration');
}

/** State words of a target. */
export function stateKey(d: EntryDelivery): MessageKey {
  if (d.state !== 'pending') return `drawer.state.${d.state}`;
  if (d.waitFor) return 'drawer.state.waiting';
  return d.attempt > 0 ? 'drawer.state.retrying' : 'drawer.state.pending';
}

/** Badge tone of a target. */
function tone(d: EntryDelivery): 'published' | 'danger' | 'warn' | 'draft' {
  if (d.state === 'done') return 'published';
  if (d.state === 'failed' || d.state === 'dead') return 'danger';
  return d.waitFor || d.attempt > 0 ? 'warn' : 'draft';
}

/** A target that "Retry now" can send again (paused ones wait for their connection instead). */
export function canRetry(d: EntryDelivery): boolean {
  return d.state === 'failed' || d.state === 'dead' || (d.state === 'pending' && d.attempt > 0 && !d.waitFor);
}

/** What happened after "Retry now", in words. */
function retryNote(r: DeliveryRetryResult, targetId: string): string {
  if (!r.queued) return t('drawer.retry.none');
  const out = r.results?.find((x) => x.targetId === targetId);
  if (!out) return t('drawer.retry.queued');
  if (out.state === 'done') return t('drawer.retry.sent');
  // the reason itself is on the line above (refetched)
  return out.lastError ? t('drawer.retry.failed') : t('drawer.retry.queued');
}

/** Renders the list. */
export function EntryDeliveries({ entryId, deliveries }: EntryDeliveriesProps): ReactElement {
  const caps = useCaps();
  const catalog = useCatalog();
  const connections = useConnections(caps.manageSettings && deliveries.some((d) => d.connectionId));
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const retry = useMutation({
    mutationFn: (targetId: string) => retryDelivery(entryId, targetId),
    onSuccess: async (r, targetId) => {
      setNotes((n) => ({ ...n, [targetId]: retryNote(r, targetId) }));
      await qc.invalidateQueries({ queryKey: ['emforms', 'entry', entryId] });
    },
    onError: (e, targetId) => setNotes((n) => ({ ...n, [targetId]: e instanceof Error ? e.message : '' })),
    // the button may go away once it sent: focus stays on this delivery (I3-06)
    onSettled: (_r, _e, targetId) =>
      holdFocus(
        () =>
          document.querySelector<HTMLElement>(
            `[data-dlv="${CSS.escape(targetId)}"] [data-testid="emforms-delivery-retry"]`,
          ) ?? document.querySelector<HTMLElement>(`[data-dlv="${CSS.escape(targetId)}"] .emf-admin-edlv__note`),
        20,
      ),
  });
  if (deliveries.length === 0) return <p className="emf-admin-muted">{t('drawer.deliveries.none')}</p>;
  return (
    <ul className="emf-admin-edlv">
      {deliveries.map((d) => {
        const app = catalog.data?.find((i) => i.id === d.integration)?.label;
        const conn = connections.data?.find((c) => c.id === d.connectionId)?.label;
        const name = targetLabel(d.kind, d.id, app, conn);
        const busy = retry.isPending && retry.variables === d.id;
        return (
          <li key={`${d.kind}:${d.id}`} className="emf-admin-edlv__row" data-dlv={d.id}>
            <div className="emf-admin-edlv__main">
              <p className="emf-admin-edlv__name">
                <span>{name}</span>
                {conn && app ? <span className="emf-admin-muted"> · {app}</span> : null}
              </p>
              <p className="emf-admin-edlv__state">
                <span className={`emf-admin-badge emf-admin-badge--${tone(d)}`}>{t(stateKey(d))}</span>
                {d.lastError && d.state !== 'done' ? (
                  <span title={d.lastError.code}>{asSentence(d.lastError.message)}</span>
                ) : null}
              </p>
              <p className="emf-admin-edlv__note emf-admin-muted" role="status" tabIndex={-1}>
                {notes[d.id] ?? ''}
              </p>
            </div>
            {caps.manageSettings && canRetry(d) ? (
              <Button
                variant="secondary"
                size="base"
                loading={busy}
                onClick={() => !retry.isPending && retry.mutate(d.id)}
                aria-label={t('drawer.retry.label', { target: name })}
                data-testid="emforms-delivery-retry"
              >
                {busy ? t('drawer.retry.sending') : t('drawer.retry')}
              </Button>
            ) : caps.manageSettings && d.state === 'pending' && d.waitFor ? (
              <PageLink to="/integrations" className="emf-admin-btn-link emf-admin-btn-link--secondary">
                {t('drawer.fixConnection')}
              </PageLink>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export default EntryDeliveries;
