/**
 * Vault Banner Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { ConnectionView, VaultStatusView } from '@emforms/sdk';
import { VaultBanners } from './vault-parts';

/** An unavailable vault with a code. */
function unavailable(code: string | null): VaultStatusView {
  return {
    state: 'unavailable',
    code,
    kid: null,
    fingerprint: null,
    backupMatches: false,
    keyCreatedAt: null,
    healedAt: null,
    connections: 0,
    needsReconnect: 0,
    rotation: null,
  };
}

/** No-op handler. */
const noop = (): void => undefined;

describe('VaultBanners', () => {
  it('explains an unavailable vault in words, never as a raw code (WCAG 3.3.3)', () => {
    render(
      <VaultBanners
        vault={unavailable('VAULT_NO_SITE_KEY')}
        connections={[]}
        onReenter={noop}
        onFix={noop}
        onDismiss={noop}
      />,
    );
    expect(screen.getByText('Set EMDASH_ENCRYPTION_KEY on this site to store integration secrets.')).toBeTruthy();
    expect(screen.queryByText('VAULT_NO_SITE_KEY')).toBeNull();
  });

  it('falls back to a general sentence for an unknown code', () => {
    render(
      <VaultBanners
        vault={unavailable('SOMETHING_NEW')}
        connections={[]}
        onReenter={noop}
        onFix={noop}
        onDismiss={noop}
      />,
    );
    expect(screen.getByText('Saved secrets are not available right now. Try again in a moment.')).toBeTruthy();
  });

  it('ends a provider message with one full stop and says what happens to the deliveries', () => {
    const base: ConnectionView = {
      id: 'con_1',
      integration: 'pro/mailchimp',
      label: 'Mailchimp',
      account: null,
      status: 'reconnect',
      secretHints: {},
      config: {},
      lastTestAt: null,
      lastError: { code: 'MAILCHIMP_AUTH_FAILED', message: 'Mailchimp refused the API key. Reconnect Mailchimp.' },
      usedBy: [],
      createdAt: '2026-11-17T10:00:00Z',
    };
    const failed: ConnectionView = {
      ...base,
      id: 'con_2',
      label: 'Hook',
      status: 'error',
      lastError: { code: 'WEBHOOK_GONE', message: 'The receiver is gone' },
    };
    render(
      <VaultBanners vault={undefined} connections={[base, failed]} onReenter={noop} onFix={noop} onDismiss={noop} />,
    );
    expect(
      screen.getByText(
        'Mailchimp refused the API key. Reconnect Mailchimp. Deliveries that fail for this reason wait and are sent again once it is fixed.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'The receiver is gone. Deliveries that failed for this reason are not sent again by themselves. Fix it, then use Retry on them.',
      ),
    ).toBeTruthy();
  });
});
