/**
 * Entry Deliveries Tests (jsdom): integration names, state words, Retry for admins only
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { ADMIN_ME, EDITOR_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { EntryDelivery } from '@/routes/admin/types';
import { EntryDeliveries } from './deliveries';

const ENTRY = 'ent_01ABCDEFGHJKMNPQRSTV';

/** Targets: a sent email, a failed CRM and a paused list. */
const TARGETS: EntryDelivery[] = [
  { kind: 'email', id: 'notify_0', attempt: 1, state: 'done', deferrals: 0, integration: null },
  {
    kind: 'integration',
    id: 'i_crm001',
    attempt: 1,
    state: 'failed',
    deferrals: 0,
    integration: 'pro/hubspot',
    connectionId: 'con_crm',
    lastError: { code: 'HUBSPOT_BAD_REQUEST', message: 'HubSpot refused the contact.' },
  },
  {
    kind: 'integration',
    id: 'i_list01',
    attempt: 0,
    state: 'pending',
    deferrals: 0,
    integration: 'pro/mailchimp',
    waitFor: 'con_01ABCDEFGHJKMNPQRSTVWXYZ0',
  },
];

/** Catalog with the two apps. */
const CATALOG = {
  integrations: [
    { id: 'pro/hubspot', label: 'HubSpot' },
    { id: 'pro/mailchimp', label: 'Mailchimp' },
  ],
};

/** Holds the targets and can mark the CRM one sent (as a refetch would). */
function Host() {
  const [list, setList] = useState(TARGETS);
  const sent = () => setList(TARGETS.map((d) => (d.id === 'i_crm001' ? { ...d, state: 'done' as const } : d)));
  return (
    <>
      <button type="button" onClick={sent}>
        mark sent
      </button>
      <EntryDeliveries entryId={ENTRY} deliveries={list} />
    </>
  );
}

describe('EntryDeliveries', () => {
  it('names a delivery by its connection, shows plain reasons, and Retry now reports what happened', async () => {
    const calls = mockRoutes({
      'admin/me': () => ADMIN_ME,
      'integrations/catalog': () => CATALOG,
      'integrations/connections': () => ({ connections: [{ id: 'con_crm', label: 'Sales pipeline' }] }),
      'deliveries/retry': () => ({
        queued: 1,
        skipped: 0,
        results: [{ entryId: ENTRY, targetId: 'i_crm001', state: 'done', lastError: null }],
      }),
    });
    renderAdmin(<Host />);
    expect(screen.getByText('Email to the team')).toBeTruthy();
    expect(await screen.findByText('Sales pipeline')).toBeTruthy();
    expect(screen.getByText('· HubSpot')).toBeTruthy();
    // the reason in words, the code only in the tooltip (I3-12)
    const reason = screen.getByText('HubSpot refused the contact.');
    expect(reason.getAttribute('title')).toBe('HUBSPOT_BAD_REQUEST');
    expect(document.body.textContent).not.toContain('HUBSPOT_BAD_REQUEST:');
    expect(screen.getByText('Waiting for the connection to be fixed')).toBeTruthy();
    // a paused delivery waits for its connection: Fix connection, not Retry (B13)
    expect(screen.getByRole('link', { name: 'Fix connection' })).toBeTruthy();
    const buttons = await screen.findAllByRole('button', { name: /^Retry / });
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Retry Sales pipeline now']);
    fireEvent.click(buttons[0] as HTMLElement);
    await waitFor(() => expect(screen.getByText('Sent.')).toBeTruthy());
    // the refetched entry no longer offers Retry; the note stays
    fireEvent.click(screen.getByRole('button', { name: 'mark sent' }));
    expect(screen.queryByRole('button', { name: /^Retry Sales/ })).toBeNull();
    expect(screen.getByText('Sent.')).toBeTruthy();
    expect(calls.list.find((c) => c.route === 'deliveries/retry')?.body).toEqual({
      items: [{ entryId: ENTRY, targetId: 'i_crm001' }],
    });
  });

  it('says honestly when the send failed again or was queued', async () => {
    let result: unknown = {
      queued: 1,
      skipped: 0,
      results: [
        {
          entryId: ENTRY,
          targetId: 'i_crm001',
          state: 'failed',
          lastError: { code: 'X', message: 'HubSpot is down' },
        },
      ],
    };
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'integrations/catalog': () => CATALOG,
      'integrations/connections': () => ({ connections: [] }),
      'deliveries/retry': () => result,
    });
    renderAdmin(<EntryDeliveries entryId={ENTRY} deliveries={TARGETS} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry HubSpot now' }));
    await waitFor(() => expect(screen.getByText('Tried again just now: not sent.')).toBeTruthy());
    result = { queued: 1, skipped: 0 };
    fireEvent.click(screen.getByRole('button', { name: 'Retry HubSpot now' }));
    await waitFor(() => expect(screen.getByText('Queued. It sends within a minute.')).toBeTruthy());
  });

  it('shows no Retry to editors', async () => {
    mockRoutes({ 'admin/me': () => EDITOR_ME, 'integrations/catalog': () => CATALOG });
    renderAdmin(<EntryDeliveries entryId={ENTRY} deliveries={TARGETS} />);
    expect(await screen.findByText('HubSpot')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Retry / })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Fix connection' })).toBeNull();
  });
});
