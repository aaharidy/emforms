/**
 * Add Integration Dialog
 *
 * Picks where this form's entries go (Zapier, Make and Typeform "Connect" galleries): one search for everything, the
 * saved connections first as a compact list (marked "Added" when this form already uses them, "Needs attention"
 * when they are broken), then every tool by category in a grid. Header and footer stay put; only the list scrolls.
 * A new tool opens its connect form in place and is added to the form when it saves.
 */

/**
 * External Dependencies
 */
import { Button, Dialog } from '@cloudflare/kumo';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { type ReactElement, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { ConnectionView, IntegrationSummary } from '@emforms/sdk';
import { DialogCloseButton, DialogFooter, DialogHeader, Segmented } from '@/admin/components';
import { ConnectDialog } from '../dialogs/connect-dialog';
import { CATEGORY_ORDER, labelOf, providerReconnect, tileLetters } from '../format';
import { useRefreshIntegrations } from '../hooks';
import { type IntegrationMessageKey, ti } from '../i18n';
import { tb } from './i18n';

/**
 * Add Integration Dialog Props
 */
export interface AddIntegrationDialogProps {
  /**
   * Saved connections.
   */
  connections: readonly ConnectionView[];

  /**
   * Registered integrations (the catalog).
   */
  catalog: IntegrationSummary[] | undefined;

  /**
   * Connection ids this form already sends to.
   * @default empty
   */
  used?: ReadonlySet<string>;

  /**
   * Adds a use of this connection to the form.
   */
  onPick: (connection: ConnectionView) => void;

  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** True when the text matches the search (case-insensitive, every word). */
export function matches(q: string, ...texts: Array<string | null | undefined>): boolean {
  const hay = texts.filter(Boolean).join(' ').toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

/** True when a saved connection is broken (needs a fix before it sends). */
export function needsAttention(c: Pick<ConnectionView, 'status' | 'lastError'>): boolean {
  return c.status === 'error' || providerReconnect(c);
}

/** One button with a letter tile, a name, a line under it and optional badges. */
function Item({
  title,
  meta,
  tile,
  peers = [],
  badges,
  onClick,
  testId,
}: {
  title: string;
  meta: string;
  tile: string;
  /** Every tile label on screen, so tiles stay distinct (Make MK, Mailchimp MC). */
  peers?: readonly string[];
  badges?: ReactElement | null;
  onClick: () => void;
  testId?: string;
}): ReactElement {
  return (
    <button type="button" className="emf-int-card emf-int-card--button" onClick={onClick} data-testid={testId}>
      <span className="emf-int-tile" aria-hidden="true">
        {tileLetters(tile, peers)}
      </span>
      <span className="emf-int-card__text">
        <span className="emf-int-name__label">{title}</span>
        <span className="emf-int-name__meta">{meta}</span>
      </span>
      {badges}
    </button>
  );
}

/** Renders the picker, or the connect form for a new connection. */
export function AddIntegrationDialog({
  connections,
  catalog,
  used = new Set(),
  onPick,
  onClose,
}: AddIntegrationDialogProps): ReactElement {
  const [connect, setConnect] = useState<IntegrationSummary | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  const refresh = useRefreshIntegrations();
  const peers = useMemo(() => (catalog ?? []).map((i) => i.label), [catalog]);
  const cats = useMemo(() => CATEGORY_ORDER.filter((c) => catalog?.some((i) => i.category === c)), [catalog]);
  if (connect) {
    return (
      <ConnectDialog
        integration={connect}
        onClose={() => setConnect(null)}
        onSaved={(saved) => {
          void refresh();
          onPick(saved);
        }}
      />
    );
  }
  const saved = connections.filter((c) => matches(q, c.label, c.account, labelOf(catalog, c.integration)));
  const tools = (catalog ?? []).filter(
    (i) => (cat === 'all' || i.category === cat) && matches(q, i.label, i.summary, i.category),
  );
  return (
    <Dialog.Root open onOpenChange={(open: boolean) => !open && onClose()}>
      <Dialog className="emf-admin-dialog emf-admin-dialog--scroll emf-int-dialog emf-int-addpick" size="xl">
        <DialogHeader title={tb('intb.dialog.title')} description={tb('intb.dialog.desc')} />
        <div className="emf-int-addpick__tools">
          <label className="emf-int-addpick__search">
            <MagnifyingGlass size={16} aria-hidden="true" />
            <input
              type="search"
              className="emf-admin-input"
              value={q}
              placeholder={tb('intb.dialog.search')}
              aria-label={tb('intb.dialog.search')}
              onChange={(e) => setQ(e.currentTarget.value)}
              data-testid="emforms-add-integration-search"
            />
          </label>
        </div>
        <div className="emf-admin-dialog__body">
          {saved.length ? (
            <section aria-labelledby="emf-intb-saved" className="emf-admin-stack emf-admin-stack--group">
              <h3 id="emf-intb-saved" className="emf-int-group__title">
                {tb('intb.dialog.saved')}
              </h3>
              <ul className="emf-int-addpick__saved" data-testid="emforms-add-integration-saved">
                {saved.map((c) => (
                  <li key={c.id}>
                    <Item
                      title={c.label}
                      meta={labelOf(catalog, c.integration)}
                      tile={labelOf(catalog, c.integration)}
                      peers={peers}
                      onClick={() => onPick(c)}
                      testId="emforms-add-saved"
                      badges={
                        <span className="emf-int-addpick__badges">
                          {needsAttention(c) ? (
                            <span className="emf-admin-badge emf-admin-badge--warn">{tb('intb.dialog.attention')}</span>
                          ) : null}
                          {used.has(c.id) ? (
                            <span className="emf-admin-badge" data-testid="emforms-add-saved-added">
                              {tb('intb.dialog.added')}
                            </span>
                          ) : null}
                        </span>
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {catalog?.length ? (
            <section aria-labelledby="emf-intb-new" className="emf-admin-stack emf-admin-stack--group">
              <div className="emf-int-addpick__head">
                <h3 id="emf-intb-new" className="emf-int-group__title">
                  {tb('intb.dialog.new')}
                </h3>
                {cats.length > 1 ? (
                  <Segmented
                    small
                    label={tb('intb.dialog.category')}
                    value={cat}
                    onChange={setCat}
                    options={[
                      { value: 'all', label: tb('intb.dialog.all') },
                      ...cats.map((c) => ({ value: c, label: ti(`int.catalog.${c}` as IntegrationMessageKey) })),
                    ]}
                  />
                ) : null}
              </div>
              {tools.length ? (
                <ul className="emf-int-addpick__grid" data-testid="emforms-add-integration-catalog">
                  {tools.map((i) => (
                    <li key={i.id}>
                      <Item
                        title={i.label}
                        meta={i.summary ?? i.label}
                        tile={i.label}
                        peers={peers}
                        onClick={() => setConnect(i)}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
          {!saved.length && !tools.length ? (
            <p className="emf-int-muted" role="status">
              {tb('intb.dialog.none', { q })}
            </p>
          ) : null}
        </div>
        <DialogFooter
          start={
            <a className="emf-int-link" href="/_emdash/admin/plugins/emforms/integrations">
              {tb('intb.dialog.manage')}
            </a>
          }
        >
          <Button variant="secondary" onClick={onClose}>
            {tb('intb.dialog.cancel')}
          </Button>
        </DialogFooter>
        <DialogCloseButton />
      </Dialog>
    </Dialog.Root>
  );
}

export default AddIntegrationDialog;
