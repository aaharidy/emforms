/**
 * Vault Banners + Key Card
 *
 * Banners: connection errors, "Reconnect needed", one-time "key restored", key unavailable. The card shows the key
 * id, fingerprint and backup state, and holds the Rotate key button.
 */

/**
 * External Dependencies
 */
import { Banner, Button } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { ConnectionView, VaultStatusView } from '@emforms/sdk';
import { asSentence, providerReconnect, shortDate } from '../format';
import { ti } from '../i18n';

/** Codes the unavailable banner explains. */
const VAULT_CODES = [
  'VAULT_NO_SITE_KEY',
  'VAULT_SITE_KEY_MALFORMED',
  'VAULT_SITE_KEY_CHANGED',
  'VAULT_KEY_UNREADABLE',
  'VAULT_UNAVAILABLE',
] as const;

/** Words for a vault code (unknown codes get the general sentence). */
function vaultText(code: string | null): string {
  const known = VAULT_CODES.find((c) => c === code) ?? 'VAULT_UNAVAILABLE';
  return ti(`int.vault.code.${known}`);
}

/**
 * Vault Banners Props
 */
export interface VaultBannersProps {
  /**
   * Vault status, when loaded.
   */
  vault: VaultStatusView | undefined;

  /**
   * Connections (for error banners).
   */
  connections: ConnectionView[];

  /**
   * Starts the re-enter flow.
   */
  onReenter: () => void;

  /**
   * Opens the fix dialog of one connection.
   */
  onFix: (connection: ConnectionView) => void;

  /**
   * Hides the restored notice.
   */
  onDismiss: () => void;
}

/** Renders the banners that apply. */
export function VaultBanners({ vault, connections, onReenter, onFix, onDismiss }: VaultBannersProps): ReactElement {
  const broken = connections.filter((c) => c.status === 'error' || providerReconnect(c));
  return (
    <div className="emf-int-banners">
      {vault?.state === 'unavailable' ? (
        <Banner variant="error" title={ti('int.banner.unavailable.title')} description={vaultText(vault.code)} />
      ) : null}
      {vault?.state === 'reconnect' ? (
        <Banner
          variant="alert"
          title={ti('int.banner.reconnect.title')}
          description={ti('int.banner.reconnect.body', { count: vault.needsReconnect })}
          action={
            <Button size="base" variant="secondary" onClick={onReenter}>
              {ti('int.banner.reconnect.action')}
            </Button>
          }
          data-testid="emforms-vault-reconnect"
        />
      ) : null}
      {vault?.state === 'healed' ? (
        <Banner
          title={ti('int.banner.healed.title')}
          description={ti('int.banner.healed.body')}
          action={
            <Button size="base" variant="ghost" onClick={onDismiss}>
              {ti('int.banner.dismiss')}
            </Button>
          }
        />
      ) : null}
      {broken.map((c) => (
        <Banner
          key={c.id}
          variant="error"
          title={ti('int.banner.error.title', { label: c.label })}
          description={ti(providerReconnect(c) ? 'int.banner.error.body' : 'int.banner.error.bodyFailed', {
            message: asSentence(c.lastError?.message ?? ''),
          })}
          action={
            <Button size="base" variant="secondary" onClick={() => onFix(c)}>
              {ti('int.fix')}
            </Button>
          }
        />
      ))}
    </div>
  );
}

/**
 * Vault Card Props
 */
export interface VaultCardProps {
  /**
   * Vault status.
   */
  vault: VaultStatusView;

  /**
   * Opens the rotate dialog.
   */
  onRotate: () => void;
}

/** Renders the key card. */
export function VaultCard({ vault, onRotate }: VaultCardProps): ReactElement | null {
  if (vault.kid === null) return null;
  return (
    <section className="emf-int-vault" aria-labelledby="emf-int-vault-h" data-testid="emforms-vault">
      <div>
        <h2 id="emf-int-vault-h" className="emf-int-group__title">
          {ti('int.vault.title')}
        </h2>
        <p className="emf-int-muted">{ti('int.vault.body')}</p>
        <dl className="emf-int-facts">
          <div>
            <dt>{ti('int.vault.key')}</dt>
            <dd>{ti('int.vault.keyValue', { kid: vault.kid, date: shortDate(vault.keyCreatedAt) ?? '—' })}</dd>
          </div>
          <div>
            <dt>{ti('int.vault.fingerprint')}</dt>
            <dd className="emf-int-mono">{vault.fingerprint}</dd>
          </div>
          <div>
            <dt>{ti('int.vault.backup')}</dt>
            <dd>{vault.backupMatches ? ti('int.vault.backup.ok') : ti('int.vault.backup.bad')}</dd>
          </div>
        </dl>
        {vault.rotation ? (
          <p className="emf-int-help">
            {ti('int.rotate.resume', { done: vault.rotation.done, total: vault.rotation.total })}
          </p>
        ) : null}
      </div>
      <Button variant="secondary" onClick={onRotate} data-testid="emforms-rotate">
        {ti('int.vault.rotate')}
      </Button>
    </section>
  );
}
