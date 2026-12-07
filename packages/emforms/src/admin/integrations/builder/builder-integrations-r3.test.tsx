/**
 * Builder Integrations, round 3 (jsdom): Remove sits apart and offers Undo (I3-07, V3-21), focus never drops to the
 * page (I3-06), test-send errors are plain words (V3-21), the Add picker searches and marks used and broken
 * connections (V3-05, I3-19).
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { Field, IntegrationUse } from '@emforms/schema';
import { Toaster } from '@/admin/components';
import { FORM_ID } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { BuilderIntegrations } from '.';
import { matches, needsAttention } from './add-dialog';
import { failedText } from './use-row';

const CON = `con_${'A'.repeat(26)}`;
const BROKEN = `con_${'B'.repeat(26)}`;

/** One webhook use. */
const use: IntegrationUse = {
  id: 'i_abc123',
  integration: 'core/webhook',
  connectionId: CON,
  action: 'send',
  enabled: true,
};

/** One question. */
const fields = [{ id: 'q_email', type: 'core/email', label: 'Email' }] as unknown as Field[];

/** Routes of the tab. */
function routes() {
  mockRoutes({
    'admin/me': () => ADMIN_ME,
    'integrations/catalog': () => ({
      integrations: [
        {
          id: 'core/webhook',
          label: 'Webhooks',
          category: 'automation',
          summary: 'Webhook URL',
          actions: [{ value: 'send', label: 'Send' }],
          pickers: [],
          fields: [],
        },
      ],
    }),
    'integrations/connections': () => ({
      connections: [
        { id: CON, integration: 'core/webhook', label: 'Order desk', status: 'ok', usedBy: [], secretHints: {} },
        {
          id: BROKEN,
          integration: 'core/webhook',
          label: 'Legacy ATS',
          status: 'error',
          lastError: { code: 'WEBHOOK_404', message: 'Not found' },
          usedBy: [],
          secretHints: {},
        },
      ],
    }),
  });
}

/** The tab with real state, like the builder. */
function Harness({ start }: { start: IntegrationUse[] }) {
  const [uses, setUses] = useState(start);
  return (
    <>
      <BuilderIntegrations formId={FORM_ID} uses={uses} fields={fields} onChange={setUses} />
      <Toaster />
    </>
  );
}

describe('helpers', () => {
  it('test-send errors are plain sentences without the code', () => {
    expect(failedText('WEBHOOK_DNS_FAILED: The webhook host could not be found')).toBe(
      'Not sent: The webhook host could not be found.',
    );
    expect(failedText('')).toBe('Not sent. The tool gave no reason.');
  });

  it('search matches every word; broken connections need attention', () => {
    expect(matches('order hook', 'Order desk', 'Webhooks')).toBe(true);
    expect(matches('slack', 'Order desk', 'Webhooks')).toBe(false);
    expect(needsAttention({ status: 'error', lastError: null })).toBe(true);
    expect(needsAttention({ status: 'ok', lastError: null })).toBe(false);
  });
});

describe('remove and undo', () => {
  it('Remove is a separate danger button; it removes at once, focus lands on Add, Undo puts it back once', async () => {
    routes();
    renderAdmin(<Harness start={[use]} />);
    fireEvent.click(await screen.findByRole('button', { name: /Settings for/ }));
    const remove = await screen.findByTestId('emforms-remove-integration');
    expect(remove.textContent).toContain('Remove from form');
    expect(remove.closest('.emf-int-row--split')).not.toBeNull();
    fireEvent.click(remove);
    expect(screen.queryByRole('button', { name: /Settings for/ })).toBeNull();
    await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('emforms-add-integration'));
    const undo = await screen.findByTestId('emforms-toast-action');
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(await screen.findAllByRole('button', { name: /Settings for/ })).toHaveLength(1);
  });
});

describe('add picker', () => {
  it('lists saved connections with Added and Needs attention, and filters with one search', async () => {
    routes();
    renderAdmin(<Harness start={[use]} />);
    fireEvent.click(await screen.findByTestId('emforms-add-integration'));
    const saved = await screen.findByTestId('emforms-add-integration-saved');
    const rows = within(saved).getAllByTestId('emforms-add-saved');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Added');
    expect(rows[1]?.textContent).toContain('Needs attention');
    fireEvent.change(screen.getByTestId('emforms-add-integration-search'), { target: { value: 'legacy' } });
    expect(
      within(screen.getByTestId('emforms-add-integration-saved')).getAllByTestId('emforms-add-saved'),
    ).toHaveLength(1);
    expect(screen.queryByTestId('emforms-add-integration-catalog')).toBeNull();
  });
});
