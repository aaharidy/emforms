/**
 * Connections Table Tests (jsdom): "Not tested" after save and the inline test result
 */

/**
 * External Dependencies
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { ConnectionView } from '@emforms/sdk';
import { ConnectionsTable } from './connections-table';

/** A saved webhook connection. */
function conn(extra: Partial<ConnectionView> = {}): ConnectionView {
  return {
    id: 'con_1',
    integration: 'core/webhook',
    label: 'CRM sync',
    account: 'hooks.example.test',
    status: 'ok',
    secretHints: {},
    config: {},
    lastTestAt: null,
    lastError: null,
    usedBy: [],
    createdAt: '2026-11-16T10:00:00.000Z',
    ...extra,
  };
}

/** No-op handler. */
const noop = (): void => undefined;

describe('ConnectionsTable', () => {
  it('shows "Not tested" until a test ran, never "Connected"', () => {
    render(<ConnectionsTable connections={[conn()]} catalog={undefined} testing={null} onAction={noop} />);
    expect(screen.getByText('Not tested')).toBeTruthy();
    expect(screen.queryByText('Connected')).toBeNull();
  });

  it('shows the delivered status and time under the status', () => {
    render(
      <ConnectionsTable
        connections={[conn({ lastTestAt: '2026-11-16T10:01:00.000Z' })]}
        catalog={undefined}
        testing={null}
        results={{ con_1: { ok: true, account: 'hooks.example.test', status: 200, ms: 312 } }}
        onAction={noop}
      />,
    );
    expect(screen.getByTestId('emforms-conn-result').textContent).toBe('Delivered: 200 in 312 ms');
  });

  it('shows why a test failed', () => {
    render(
      <ConnectionsTable
        connections={[conn({ status: 'error' })]}
        catalog={undefined}
        testing={null}
        results={{
          con_1: {
            ok: false,
            code: 'WEBHOOK_DNS_FAILED',
            message: "Couldn't reach hooks.example.test: the host name doesn't resolve. Check the URL.",
          },
        }}
        onAction={noop}
      />,
    );
    expect(screen.getByTestId('emforms-conn-result').textContent).toBe(
      "Failed: Couldn't reach hooks.example.test: the host name doesn't resolve. Check the URL.",
    );
  });
});
