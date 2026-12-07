/**
 * Integrations Page (`/integrations`)
 *
 * Connections (add, test, rename, replace, delete), the catalog of registered integrations, vault banners and the
 * key card with Rotate key. Admins only; editors see why. Finishes OAuth returns (`?oauth=` / `?oauth_err=`).
 */

/**
 * External Dependencies
 */
import { Banner, Button, Loader, Tabs } from '@cloudflare/kumo';
import { PlugsConnected } from '@phosphor-icons/react';
import { type ReactElement, useEffect, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { CheckView, ConnectionView, IntegrationSummary } from '@emforms/sdk';
import { Page, PageHeader } from '@/admin/components';
import { focusWhenReady } from '@/admin/lib/focus';
import { claimOAuth, dismissVaultNotice, isForbidden, verifyConnection } from '../api';
import { ConnectDialog } from '../dialogs/connect-dialog';
import { DeleteDialog, RotateDialog } from '../dialogs/confirm-dialogs';
import { type EditMode, EditDialog } from '../dialogs/edit-dialog';
import { useCatalog, useConnections, useRefreshIntegrations, useVault } from '../hooks';
import { ti } from '../i18n';
import { CatalogList } from './catalog-list';
import { type ConnectionAction, ConnectionsTable } from './connections-table';
import { VaultBanners, VaultCard } from './vault-parts';

/** Reads and clears the OAuth return params. */
function takeOAuthParams(): { ref: string | null; error: string | null } {
  const url = new URL(window.location.href);
  const ref = url.searchParams.get('oauth');
  const error = url.searchParams.get('oauth_err');
  if (ref || error) {
    url.searchParams.delete('oauth');
    url.searchParams.delete('oauth_err');
    window.history.replaceState(null, '', url.toString());
  }
  return { ref, error };
}

/** The actions button of one connection row. */
function connectionMenu(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-emf-conn-menu="${CSS.escape(id)}"]`);
}

/** Renders the page. */
export function IntegrationsPage(): ReactElement {
  const vault = useVault();
  const denied = isForbidden(vault.error);
  const connections = useConnections();
  const catalog = useCatalog();
  const refresh = useRefreshIntegrations();
  const [tab, setTab] = useState<'connections' | 'catalog'>('connections');
  const [connect, setConnect] = useState<IntegrationSummary | null>(null);
  const [edit, setEdit] = useState<{ connection: ConnectionView; mode: EditMode } | null>(null);
  const [queue, setQueue] = useState<ConnectionView[]>([]);
  const [remove, setRemove] = useState<ConnectionView | null>(null);
  const [rotating, setRotating] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, CheckView>>({});
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const { ref, error } = takeOAuthParams();
    if (error) setNotice(ti('int.oauth.failed', { code: error }));
    if (ref) {
      claimOAuth(ref).then(
        (res) => {
          setNotice(ti('int.oauth.connected', { account: res.connection.account ?? res.connection.label }));
          void refresh();
        },
        (e: unknown) => setNotice(ti('int.oauth.failed', { code: (e as { code?: string }).code ?? 'CLAIM_FAILED' })),
      );
    }
  }, [refresh]);

  const list = connections.data ?? [];
  const cat = catalog.data;
  const webhook = cat?.find((i) => i.id === 'core/webhook') ?? null;

  /** Opens the catalog tab and moves focus to it, so the switch is heard. */
  const openCatalog = () => {
    setTab('catalog');
    focusWhenReady(() =>
      [...document.querySelectorAll<HTMLElement>('.emf-int-page [role="tab"]')].find(
        (el) => el.getAttribute('aria-selected') === 'true' && el.textContent?.startsWith(ti('int.tab.catalog')),
      ),
    );
  };

  /** Runs one row action. */
  const onAction = async (action: ConnectionAction, c: ConnectionView) => {
    if (action === 'rename' || action === 'replace') setEdit({ connection: c, mode: action });
    if (action === 'delete') setRemove(c);
    if (action !== 'test') return;
    setTesting(c.id);
    setNotice(ti('int.test.running', { label: c.label }));
    try {
      const r = await verifyConnection(c.id);
      setResults((prev) => ({ ...prev, [c.id]: r }));
      setNotice(
        !r.ok
          ? ti('int.test.failed', { label: c.label, message: r.message })
          : r.status !== undefined && r.ms !== undefined
            ? ti('int.test.delivered', { label: c.label, status: r.status, ms: r.ms })
            : ti('int.test.ok', { label: c.label, account: r.account ?? '' }),
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setResults((prev) => ({ ...prev, [c.id]: { ok: false, code: 'TEST_FAILED', message } }));
      setNotice(ti('int.test.failed', { label: c.label, message }));
    } finally {
      setTesting(null);
      void refresh();
      // the loading trigger lost focus; give it back once it is enabled again
      focusWhenReady(() => {
        const el = connectionMenu(c.id);
        return el && !el.hasAttribute('disabled') ? el : null;
      });
    }
  };

  /** Starts the one-by-one re-enter flow. */
  const reenter = () => {
    const todo = list.filter((c) => c.status === 'reconnect' || c.status === 'error');
    const [first, ...rest] = todo.length ? todo : list;
    setQueue(rest);
    if (first) setEdit({ connection: first, mode: 'replace' });
  };

  /** Closes the edit dialog and opens the next queued one; at the end, focus that connection (its opener may be gone). */
  const closeEdit = () => {
    const [next, ...rest] = queue;
    const last = edit?.connection.id;
    setQueue(rest);
    setEdit(next ? { connection: next, mode: 'replace' } : null);
    if (!next && last) focusWhenReady(() => connectionMenu(last));
  };

  if (denied) {
    return (
      <Page className="emf-int-page" testId="emforms-integrations-page">
        <PageHeader title={ti('int.title')} />
        <div className="emf-int-empty">
          <h2 className="emf-int-group__title">{ti('int.denied.title')}</h2>
          <p className="emf-int-muted">{ti('int.denied.body')}</p>
        </div>
      </Page>
    );
  }

  return (
    <Page className="emf-int-page" testId="emforms-integrations-page">
      <PageHeader
        title={ti('int.title')}
        description={ti('int.desc')}
        actions={
          // the page's one primary action, on the Connections tab only (on Catalog you are already there, V3-11);
          // the empty state has its own two actions
          list.length > 0 && tab === 'connections' ? (
            <Button variant="primary" onClick={openCatalog} data-testid="emforms-add-connection">
              {ti('int.add')}
            </Button>
          ) : null
        }
      >
        <div className="emf-int-tabs">
          <Tabs
            variant="segmented"
            value={tab}
            onValueChange={(v) => setTab(v === 'catalog' ? 'catalog' : 'connections')}
            tabs={[
              { value: 'connections', label: `${ti('int.tab.connections')} ${list.length}` },
              { value: 'catalog', label: `${ti('int.tab.catalog')} ${cat?.length ?? ''}`.trim() },
            ]}
          />
        </div>
      </PageHeader>
      <p className={notice ? 'emf-int-notice' : 'emf-int-sr'} role="status" data-testid="emforms-int-status">
        {notice}
      </p>
      {/* problems with saved connections belong to the Connections tab, not the catalog (V3-11) */}
      {tab === 'connections' ? (
        <VaultBanners
          vault={vault.data}
          connections={list}
          onReenter={reenter}
          onFix={(c) => setEdit({ connection: c, mode: 'replace' })}
          onDismiss={async () => {
            await dismissVaultNotice();
            void refresh();
          }}
        />
      ) : null}
      {tab === 'catalog' ? (
        cat ? (
          <CatalogList catalog={cat} onConnect={setConnect} />
        ) : (
          <Loader aria-label={ti('int.loading')} />
        )
      ) : connections.isPending ? (
        <p className="emf-int-muted">
          <Loader size="base" aria-label={ti('int.loading')} /> {ti('int.loading')}
        </p>
      ) : connections.isError ? (
        <Banner
          variant="error"
          title={ti('int.loadError.title')}
          description={ti('int.loadError.body')}
          action={
            <Button size="base" onClick={() => void connections.refetch()}>
              {ti('int.retry')}
            </Button>
          }
        />
      ) : list.length === 0 ? (
        <div className="emf-int-empty" data-testid="emforms-int-empty">
          <PlugsConnected size={28} aria-hidden="true" />
          <h2 className="emf-int-group__title">{ti('int.empty.title')}</h2>
          <p className="emf-int-muted">{ti('int.empty.body')}</p>
          <div className="emf-int-row">
            <Button variant="primary" disabled={!webhook} onClick={() => setConnect(webhook)}>
              {ti('int.empty.webhook')}
            </Button>
            <Button variant="secondary" onClick={openCatalog} data-testid="emforms-add-connection">
              {ti('int.browse')}
            </Button>
          </div>
        </div>
      ) : (
        <ConnectionsTable connections={list} catalog={cat} testing={testing} results={results} onAction={onAction} />
      )}
      {/* the key card is ops detail: only once there are saved secrets (problems show as banners above) */}
      {vault.data && list.length > 0 && tab === 'connections' ? (
        <VaultCard vault={vault.data} onRotate={() => setRotating(true)} />
      ) : null}
      <ConnectDialog
        integration={connect}
        onClose={() => setConnect(null)}
        onSaved={(saved) => {
          setTab('connections');
          void refresh();
          // the catalog button that opened the dialog is gone: land on the new connection
          focusWhenReady(() => connectionMenu(saved.id));
        }}
      />
      {edit ? (
        <EditDialog
          key={`${edit.connection.id}:${edit.mode}`}
          connection={edit.connection}
          integration={cat?.find((i) => i.id === edit.connection.integration)}
          mode={edit.mode}
          onClose={closeEdit}
          onSaved={() => {
            setNotice(ti('int.saved', { label: edit.connection.label }));
            void refresh();
          }}
        />
      ) : null}
      <DeleteDialog
        connection={remove}
        onClose={() => setRemove(null)}
        onDeleted={(label) => {
          setNotice(ti('int.deleted', { label }));
          // after the refetch: deleting the last one swaps the header button for the empty state's button
          void refresh().finally(() =>
            focusWhenReady(() => document.querySelector<HTMLElement>('[data-testid="emforms-add-connection"]')),
          );
        }}
      />
      <RotateDialog
        open={rotating}
        count={vault.data?.connections ?? 0}
        nextKid={(vault.data?.kid ?? 0) + 1}
        onClose={() => setRotating(false)}
        onDone={(kid) => {
          setNotice(ti('int.rotate.done', { kid }));
          void refresh();
        }}
      />
    </Page>
  );
}

export default IntegrationsPage;
