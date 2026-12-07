/**
 * Integrations Tab
 *
 * The form's sends (`BuilderIntegrations` from the integrations framework, which renders the add-on mapper slot per
 * send) and the last 5 deliveries (free for every plan), with "Retry" on failed ones for admins. Sends are live
 * settings: they apply to new entries as soon as they save, without Publish.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { BuilderIntegrations } from '@/admin/integrations';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import { useRoutingLock } from '../../hooks/use-routing-lock';
import { RecentDeliveries } from './recent-deliveries';

/** Renders the tab. */
export function IntegrationsTab(): ReactElement {
  const { state, dispatch } = useBuilder();
  const lock = useRoutingLock();
  return (
    <div className="emf-admin-narrow emf-admin-stack">
      {lock.byRole ? (
        <p className="emf-admin-muted" data-testid="emforms-routing-locked">
          {t('formset.routing.locked')}
        </p>
      ) : null}
      <BuilderIntegrations
        formId={state.formId}
        uses={state.settings.integrations}
        fields={state.draft.fields}
        readOnly={lock.locked}
        onChange={(integrations) => dispatch({ type: 'setFormSettings', patch: { integrations } })}
      />
      <RecentDeliveries formId={state.formId} uses={state.settings.integrations} />
    </div>
  );
}

export default IntegrationsTab;
