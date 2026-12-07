/**
 * Connections Table
 *
 * One row per connection: tile + label, account, forms that use it, status (text + icon, never colour alone),
 * last test, and a row menu (test, rename, replace, delete). Broken connections get one verb, "Fix". Under 640 px
 * of width each row is a card (name and actions, status, then account, use and last test), never a sideways scroll.
 */

/**
 * External Dependencies
 */
import { Button, DropdownMenu } from '@cloudflare/kumo';
import { CheckCircle, Circle, DotsThree, Key, WarningCircle } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { CheckView, ConnectionView, IntegrationSummary } from '@emforms/sdk';
import { isUrlAuth, labelOf, shortDate, tileLetters } from '../format';
import { ti } from '../i18n';

/** Row actions. */
export type ConnectionAction = 'test' | 'rename' | 'replace' | 'delete';

/**
 * Connections Table Props
 */
export interface ConnectionsTableProps {
  /**
   * Rows.
   */
  connections: ConnectionView[];

  /**
   * Catalog (labels, auth types).
   */
  catalog: IntegrationSummary[] | undefined;

  /**
   * Connection ids whose test is running.
   */
  testing: string | null;

  /**
   * Last test answer per connection id (shown under the status).
   * @default {}
   */
  results?: Readonly<Record<string, CheckView>>;

  /**
   * Runs a row action.
   */
  onAction: (action: ConnectionAction, connection: ConnectionView) => void;
}

/** True for an account that is one token (an id, host or email), shown in mono; prose stays in the body font. */
export function isCodeLike(account: string): boolean {
  return !/\s/.test(account.trim());
}

/** One line about the last test of this page visit. */
export function resultText(r: CheckView): string {
  if (!r.ok) return ti('int.result.failed', { message: r.message });
  if (r.status !== undefined && r.ms !== undefined) return ti('int.result.delivered', { status: r.status, ms: r.ms });
  return ti('int.result.connected', { account: r.account ?? '' });
}

/** Status cell. */
function StatusCell({ c }: { c: ConnectionView }): ReactElement {
  if (c.status === 'reconnect') {
    return (
      <span className="emf-int-status emf-int-status--warn">
        <Key size={14} aria-hidden="true" /> {ti('int.status.reconnect')}
      </span>
    );
  }
  if (c.status === 'error') {
    return (
      <span className="emf-int-status emf-int-status--error">
        <WarningCircle size={14} aria-hidden="true" /> {ti('int.status.error')}
        {c.lastError ? <span className="emf-int-status__why">{c.lastError.message}</span> : null}
      </span>
    );
  }
  if (c.lastTestAt === null) {
    return (
      <span className="emf-int-status emf-int-status--muted">
        <Circle size={14} aria-hidden="true" /> {ti('int.status.untested')}
      </span>
    );
  }
  return (
    <span className="emf-int-status emf-int-status--ok">
      <CheckCircle size={14} aria-hidden="true" /> {ti('int.status.ok')}
    </span>
  );
}

/** Renders the table. */
export function ConnectionsTable({
  connections,
  catalog,
  testing,
  results = {},
  onAction,
}: ConnectionsTableProps): ReactElement {
  const labels = (catalog ?? []).map((i) => i.label);
  return (
    <div className="emf-int-table-wrap emf-int-table-wrap--cards">
      <table className="emf-int-table" data-testid="emforms-connections">
        <thead>
          <tr>
            <th scope="col">{ti('int.col.connection')}</th>
            <th scope="col" className="emf-int-col--account">
              {ti('int.col.account')}
            </th>
            <th scope="col" className="emf-int-col--used">
              {ti('int.col.used')}
            </th>
            <th scope="col">{ti('int.col.status')}</th>
            <th scope="col" className="emf-int-col--tested">
              {ti('int.col.tested')}
            </th>
            <th scope="col">
              <span className="emf-int-sr">{ti('int.col.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {connections.map((c) => {
            const integration = labelOf(catalog, c.integration);
            const used = c.usedBy.length;
            const last = results[c.id];
            // a failed test that says what the status line already says is shown once
            const result = last && !last.ok && c.lastError?.message === last.message ? undefined : last;
            return (
              <tr key={c.id} data-connection={c.id}>
                <td className="emf-int-col--name">
                  <div className="emf-int-name">
                    <span className="emf-int-tile" aria-hidden="true">
                      {tileLetters(integration, labels)}
                    </span>
                    <span>
                      <span className="emf-int-name__label">{c.label}</span>
                      <span className="emf-int-name__meta">{integration}</span>
                    </span>
                  </div>
                </td>
                <td className={`emf-int-col--account${c.account && isCodeLike(c.account) ? ' emf-int-mono' : ''}`}>
                  {c.account ?? '—'}
                </td>
                <td className="emf-int-col--used" title={c.usedBy.map((f) => f.title).join(', ')}>
                  {used === 0
                    ? ti('int.used.none')
                    : used === 1
                      ? ti('int.used.one')
                      : ti('int.used.other', { count: used })}
                </td>
                <td className="emf-int-col--status">
                  <StatusCell c={c} />
                  {result ? (
                    <span
                      className={`emf-int-result emf-int-result--${result.ok ? 'ok' : 'error'}`}
                      data-testid="emforms-conn-result"
                    >
                      {resultText(result)}
                    </span>
                  ) : null}
                </td>
                <td className="emf-int-muted emf-int-col--tested">
                  <span className="emf-int-card-label">{ti('int.col.tested')} </span>
                  {shortDate(c.lastTestAt) ?? ti('int.tested.never')}
                </td>
                <td className="emf-int-col--actions">
                  <div className="emf-int-actions">
                    {c.status === 'error' || c.status === 'reconnect' ? (
                      <Button
                        size="base"
                        variant="secondary"
                        onClick={() => onAction('replace', c)}
                        aria-label={ti('int.fix.label', { label: c.label })}
                      >
                        {ti('int.fix')}
                      </Button>
                    ) : null}
                    <DropdownMenu>
                      <DropdownMenu.Trigger
                        render={
                          <Button
                            variant="ghost"
                            size="base"
                            shape="square"
                            aria-label={ti('int.menu', { label: c.label })}
                            loading={testing === c.id}
                            data-emf-conn-menu={c.id}
                          >
                            <DotsThree size={18} weight="bold" aria-hidden="true" />
                          </Button>
                        }
                      />
                      <DropdownMenu.Content>
                        <DropdownMenu.Item onClick={() => onAction('test', c)}>{ti('int.menu.test')}</DropdownMenu.Item>
                        <DropdownMenu.Item onClick={() => onAction('rename', c)}>
                          {ti('int.menu.rename')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Item onClick={() => onAction('replace', c)}>
                          {isUrlAuth(catalog, c) ? ti('int.menu.replaceUrl') : ti('int.menu.replaceSecret')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Separator />
                        <DropdownMenu.Item variant="danger" onClick={() => onAction('delete', c)}>
                          {ti('int.menu.delete')}
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ConnectionsTable;
