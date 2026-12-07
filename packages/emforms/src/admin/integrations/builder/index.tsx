/**
 * Builder Integrations (content of the builder's Integrations tab)
 *
 * The form's sends: add from saved connections or connect a new tool in place, turn on/off, pick the connection, leave out personal data, test
 * send. Free sends the full payload; Pro's mapper slot renders inside each row. The admin lane's tab shell keeps
 * the recent deliveries list.
 */

/**
 * External Dependencies
 */
import { Banner, Button } from '@cloudflare/kumo';
import { PlugsConnected } from '@phosphor-icons/react';
import { type ReactElement, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { Field, IntegrationUse } from '@emforms/schema';
import type { ConnectionView } from '@emforms/sdk';
import { useSlots } from '@/admin/hooks';
import { holdFocus } from '@/admin/lib/focus';
import { showUndoToast } from '@/admin/pages/builder/hooks/undo-toast';
import { asSentence, providerReconnect } from '../format';
import { useCatalog, useConnections } from '../hooks';
import { AddIntegrationDialog } from './add-dialog';
import { tb } from './i18n';
import { UseRow } from './use-row';

/** On Workers Free, about this many webhook sends fit in the submit request (D35). */
const FREE_BUDGET_SENDS = 4;

/**
 * Builder Integrations Props
 */
export interface BuilderIntegrationsProps {
  /**
   * Form id.
   */
  formId: string;

  /**
   * The form's integration uses (`settings.integrations`).
   */
  uses: IntegrationUse[];

  /**
   * Questions of the draft.
   */
  fields: readonly Field[];

  /**
   * Sends the new list (the builder reducer saves it with the form settings).
   */
  onChange: (uses: IntegrationUse[]) => void;

  /**
   * View only (no edit rights).
   * @default false
   */
  readOnly?: boolean;
}

/** A new per-form use id (`i_` + 6 base36 chars, matches the id pattern). */
function newUseId(taken: IntegrationUse[]): string {
  for (;;) {
    const id = `i_${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;
    if (!taken.some((u) => u.id === id)) return id;
  }
}

/** Renders the tab content. */
export function BuilderIntegrations({
  formId,
  uses,
  fields,
  onChange,
  readOnly = false,
}: BuilderIntegrationsProps): ReactElement {
  const catalog = useCatalog();
  const connections = useConnections();
  const mappers = useSlots('integrationMappers').flat();
  const [adding, setAdding] = useState(false);
  const all = connections.data ?? [];
  const broken = uses
    .map((u) => all.find((c) => c.id === u.connectionId))
    .filter((c): c is ConnectionView => c !== undefined && (c.status === 'error' || providerReconnect(c)));
  const on = uses.filter((u) => u.enabled).length;
  // the newest list, so Undo puts the send back into what is there now
  const latest = useRef(uses);
  latest.current = uses;

  /** Removes a send, moves focus to the next row (or Add integration) and offers Undo (WPForms/Fluent confirm; we undo). */
  const remove = (use: IntegrationUse, label: string) => {
    const index = uses.findIndex((u) => u.id === use.id);
    const next = uses[index + 1] ?? uses[index - 1];
    onChange(uses.filter((u) => u.id !== use.id));
    showUndoToast({
      title: tb('intb.row.removed', { label }),
      description: tb('intb.row.removedBody'),
      onUndo: () => {
        const now = latest.current;
        if (now.some((u) => u.id === use.id)) return;
        const list = [...now];
        list.splice(Math.min(index, list.length), 0, use);
        onChange(list);
        holdFocus(() => document.querySelector<HTMLElement>(`[data-use="${use.id}"] .emf-int-use__toggle`));
      },
    });
    holdFocus(
      () =>
        (next ? document.querySelector<HTMLElement>(`[data-use="${next.id}"] .emf-int-use__toggle`) : null) ??
        document.querySelector<HTMLElement>('[data-testid="emforms-add-integration"]'),
      30,
    );
  };

  /** Adds a use for a connection. */
  const add = (c: ConnectionView) => {
    const action = catalog.data?.find((i) => i.id === c.integration)?.actions[0]?.value ?? 'send';
    onChange([...uses, { id: newUseId(uses), integration: c.integration, connectionId: c.id, action, enabled: true }]);
    setAdding(false);
  };

  return (
    <section className="emf-int-builder" aria-labelledby="emf-intb-h" data-testid="emforms-builder-integrations">
      <header className="emf-int-header">
        <div>
          <h2 id="emf-intb-h" className="emf-int-group__title">
            {tb('intb.title')}
          </h2>
          <p className="emf-int-muted">{tb('intb.desc')}</p>
        </div>
        {!readOnly ? (
          <Button variant="secondary" onClick={() => setAdding(true)} data-testid="emforms-add-integration">
            {tb('intb.add')}
          </Button>
        ) : null}
      </header>
      {readOnly ? <p className="emf-int-help">{tb('intb.readOnly')}</p> : null}
      {[...new Map(broken.map((c) => [c.id, c])).values()].map((c) => (
        <Banner
          key={c.id}
          variant="error"
          title={tb(providerReconnect(c) ? 'intb.error' : 'intb.errorFailed', {
            label: c.label,
            message: asSentence(c.lastError?.message ?? ''),
          })}
          action={<a href="/_emdash/admin/plugins/emforms/integrations">{tb('intb.fix')}</a>}
        />
      ))}
      {uses.length === 0 ? (
        <div className="emf-int-empty">
          <PlugsConnected size={28} aria-hidden="true" />
          <h3 className="emf-int-group__title">{tb('intb.empty.title')}</h3>
          <p className="emf-int-muted">{tb('intb.empty.body')}</p>
        </div>
      ) : (
        <ul className="emf-int-uses">
          {uses.map((use) => (
            <UseRow
              key={use.id}
              formId={formId}
              use={use}
              fields={fields}
              integration={catalog.data?.find((i) => i.id === use.integration)}
              connections={all.filter((c) => c.integration === use.integration)}
              mappers={mappers}
              readOnly={readOnly}
              onChange={(patch) => onChange(uses.map((u) => (u.id === use.id ? { ...u, ...patch } : u)))}
              onRemove={(label) => remove(use, label)}
            />
          ))}
        </ul>
      )}
      {on > FREE_BUDGET_SENDS ? <p className="emf-int-help">{tb('intb.workersFree', { count: on })}</p> : null}
      {adding ? (
        <AddIntegrationDialog
          connections={all}
          catalog={catalog.data}
          used={new Set(uses.map((u) => u.connectionId ?? ''))}
          onPick={add}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </section>
  );
}

export default BuilderIntegrations;
