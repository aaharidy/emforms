/**
 * Integration Use Row
 *
 * One send of the form: on/off, connection, Test send with an inline result, and the add-on mapper slot (Pro mapping
 * + conditions) when one is installed. Only webhook-style sends (signed full entry) show the JSON payload and the
 * personal-data switch; app integrations send what their mapping says.
 */

/**
 * External Dependencies
 */
import { Button, Switch } from '@cloudflare/kumo';
import { CaretDown, CaretRight, Trash } from '@phosphor-icons/react';
import { type ReactElement, useId, useState } from 'react';

/**
 * Internal Dependencies
 */
import { type Field, type IntegrationUse, isPiiByDefault } from '@emforms/schema';
import type { ConnectionView, IntegrationSummary } from '@emforms/sdk';
import type { IntegrationMapperProps, SlotItem } from '@emforms/sdk/admin';
import { SelectField } from '@/admin/components';
import { testSend } from '../api';
import { asSentence, tileLetters } from '../format';
import { tb } from './i18n';

/**
 * Use Row Props
 */
export interface UseRowProps {
  /**
   * Form id.
   */
  formId: string;

  /**
   * The use.
   */
  use: IntegrationUse;

  /**
   * Questions of the form (for the payload preview and the PII list).
   */
  fields: readonly Field[];

  /**
   * Its integration.
   */
  integration: IntegrationSummary | undefined;

  /**
   * Connections of the same integration.
   */
  connections: ConnectionView[];

  /**
   * Add-on mapper slot items.
   */
  mappers: SlotItem<IntegrationMapperProps>[];

  /**
   * Sends a patch of this use.
   */
  onChange: (patch: Partial<IntegrationUse>) => void;

  /**
   * Removes this use.
   */
  onRemove: (label: string) => void;

  /**
   * View only.
   */
  readOnly: boolean;
}

/** Test send state. */
type TestState =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; text: string; ok: boolean; code?: string | undefined };

/** Plain words for a failed test send; the code stays out of the sentence (it goes in the tooltip). */
export function failedText(message: string): string {
  const m = asSentence(message.replace(/^[A-Z][A-Z0-9_]{2,}: */, ''));
  return m ? tb('intb.test.failed', { message: m }) : tb('intb.test.failedNoMessage');
}

/** True for webhook-style sends: the core signs and sends the whole entry (Webhooks, Zapier, Make, n8n). */
export function sendsFullEntry(integration: IntegrationSummary | undefined): boolean {
  return integration?.signing != null;
}

/** One line under the row name that says what this send does. */
export function rowSummary(use: IntegrationUse, integration: IntegrationSummary | undefined): string {
  const mapped = Object.keys(use.mapping ?? {}).length;
  const parts: string[] = [];
  if (sendsFullEntry(integration)) {
    parts.push(mapped ? tb('intb.row.fullMapped', { count: mapped }) : tb('intb.row.full'));
    if (use.excludePii) parts.push(tb('intb.row.noPii'));
  } else {
    const action = integration?.actions.find((a) => a.value === use.action)?.label;
    if (action) parts.push(action);
    if (mapped) parts.push(tb(mapped === 1 ? 'intb.row.mapped.one' : 'intb.row.mapped', { count: mapped }));
  }
  if (use.when) parts.push(tb('intb.row.when'));
  return parts.join(' · ');
}

/** Two-digit spine number of a question. */
function num(fields: readonly Field[], id: string): string {
  return String(fields.findIndex((f) => f.id === id) + 1).padStart(2, '0');
}

/** Renders the row. */
export function UseRow(props: UseRowProps): ReactElement {
  const { formId, use, fields, integration, connections, mappers, onChange, readOnly } = props;
  const [open, setOpen] = useState(false);
  const [test, setTest] = useState<TestState>({ kind: 'idle' });
  const panelId = useId();
  const conn = connections.find((c) => c.id === use.connectionId);
  const label = `${integration?.label ?? use.integration} · ${conn?.label ?? '—'}`;
  const fullEntry = sendsFullEntry(integration);
  const pii = fields.filter((f) => f.pii ?? isPiiByDefault(f.type));
  const answers = Object.fromEntries(
    fields
      .filter(
        (f) => f.type !== 'core/statement' && f.type !== 'core/page_break' && !(use.excludePii && pii.includes(f)),
      )
      .map((f) => [f.id, '…']),
  );
  const preview = JSON.stringify(
    { type: 'entry.completed', form: formId, formRev: 1, entry: 'ent_…', answers, labels: '{…}' },
    null,
    2,
  );

  /** Sends one test delivery with the use as it is now. */
  const runTest = async () => {
    setTest({ kind: 'running' });
    try {
      const r = await testSend(formId, use);
      setTest(
        r.ok
          ? {
              kind: 'done',
              ok: true,
              text: r.sample
                ? tb('intb.test.okSample', { ref: r.ref ?? 'OK' })
                : tb('intb.test.ok', { ref: r.ref ?? 'OK' }),
            }
          : { kind: 'done', ok: false, text: failedText(r.message ?? ''), code: r.code },
      );
    } catch (e) {
      setTest({
        kind: 'done',
        ok: false,
        text: failedText(e instanceof Error ? e.message : ''),
        code: 'REQUEST_FAILED',
      });
    }
  };

  return (
    <li className="emf-int-use" data-use={use.id}>
      <div className="emf-int-use__head">
        <button
          type="button"
          className="emf-int-use__toggle"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={tb('intb.row.expand', { label })}
          onClick={() => setOpen(!open)}
        >
          {open ? <CaretDown size={16} aria-hidden="true" /> : <CaretRight size={16} aria-hidden="true" />}
        </button>
        <span className="emf-int-tile" aria-hidden="true">
          {tileLetters(integration?.label ?? use.integration)}
        </span>
        <span className="emf-int-card__text">
          <span className="emf-int-name__label">{label}</span>
          <span className="emf-int-name__meta">{rowSummary(use, integration)}</span>
        </span>
        <Switch
          label={<span className="emf-int-sr">{tb('intb.row.toggle', { label })}</span>}
          checked={use.enabled}
          disabled={readOnly}
          onCheckedChange={(enabled: boolean) => onChange({ enabled })}
        />
      </div>
      {open ? (
        <div id={panelId} className="emf-int-use__body">
          {!conn ? <p className="emf-int-error">{tb('intb.row.missing')}</p> : null}
          <div className="emf-int-field">
            <SelectField
              label={tb('intb.connection')}
              showLabel
              value={use.connectionId ?? null}
              placeholder="—"
              disabled={readOnly}
              onChange={(v) => onChange({ connectionId: v || null })}
              options={[
                ...connections.map((c) => ({
                  value: c.id,
                  label: c.account ? `${c.label} (${c.account})` : c.label,
                })),
                // a deleted connection reads as such, never as its raw id
                ...(use.connectionId && !conn ? [{ value: use.connectionId, label: tb('intb.row.deletedConn') }] : []),
              ]}
            />
          </div>
          {fullEntry ? (
            <>
              <div>
                <p className="emf-int-field__label">{tb('intb.what')}</p>
                <p className="emf-int-muted">{tb('intb.what.body')}</p>
                <pre className="emf-int-code">{preview}</pre>
              </div>
              <Switch
                label={tb('intb.pii')}
                checked={use.excludePii === true}
                disabled={readOnly}
                onCheckedChange={(excludePii: boolean) => onChange({ excludePii })}
              />
              <p className="emf-int-help">
                {pii.length
                  ? tb('intb.pii.help', { list: pii.map((f) => num(fields, f.id)).join(', ') })
                  : tb('intb.pii.none')}
              </p>
            </>
          ) : null}
          {mappers.map((m) => (
            <m.component
              key={m.id}
              formId={formId}
              useId={use.id}
              use={use}
              fields={fields}
              readOnly={readOnly}
              onChange={(patch) => onChange(patch as Partial<IntegrationUse>)}
            />
          ))}
          <div className="emf-int-row emf-int-row--split">
            <Button
              variant="secondary"
              size="base"
              disabled={!conn || test.kind === 'running'}
              loading={test.kind === 'running'}
              onClick={runTest}
              data-testid="emforms-test-send"
            >
              {tb('intb.test')}
            </Button>
            {!readOnly ? (
              <Button
                variant="secondary-destructive"
                size="base"
                icon={<Trash size={16} aria-hidden="true" />}
                onClick={() => props.onRemove(label)}
                data-testid="emforms-remove-integration"
              >
                {tb('intb.row.remove')}
              </Button>
            ) : null}
          </div>
          <p className="emf-int-help">{tb('intb.test.help')}</p>
          <p
            className={test.kind === 'done' && !test.ok ? 'emf-int-error' : 'emf-int-ok'}
            role="status"
            data-testid="emforms-test-result"
            title={test.kind === 'done' && test.code ? tb('intb.test.code', { code: test.code }) : undefined}
          >
            {test.kind === 'running' ? tb('intb.test.running') : test.kind === 'done' ? test.text : ''}
          </p>
        </div>
      ) : null}
    </li>
  );
}

export default UseRow;
