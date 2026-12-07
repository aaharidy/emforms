/**
 * Builder Integrations Tests (jsdom): the `integrationMappers` slot props
 */

/**
 * External Dependencies
 */
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { Field, IntegrationUse } from '@emforms/schema';
import type { IntegrationMapperProps } from '@emforms/sdk/admin';
import { FORM_ID } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { BuilderIntegrations } from '.';

const CON = `con_${'A'.repeat(26)}`;

/** Props the fake mapper saw, last render first. */
const seen: IntegrationMapperProps[] = [];

/** Fake add-on mapper: records its props. */
function FakeMapper(props: IntegrationMapperProps) {
  seen.unshift(props);
  return <p>mapper for {props.use?.connectionId ?? 'none'}</p>;
}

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
        { id: 'core/webhook', label: 'Webhook', actions: [{ value: 'send', label: 'Send' }], pickers: [], fields: [] },
      ],
    }),
    'integrations/connections': () => ({
      connections: [{ id: CON, integration: 'core/webhook', label: 'Ops', status: 'ok', usedBy: [], secretHints: {} }],
    }),
  });
}

afterEach(() => {
  pluginAdmins.current = {};
  seen.length = 0;
});

describe('integrationMappers slot', () => {
  it('passes the live use, the draft questions and readOnly', async () => {
    routes();
    pluginAdmins.current = {
      'emforms-pro': { emforms: { integrationMappers: [{ id: 'pro-map', component: FakeMapper }] } },
    };
    renderAdmin(<BuilderIntegrations formId={FORM_ID} uses={[use]} fields={fields} onChange={() => {}} readOnly />);
    fireEvent.click(await screen.findByRole('button', { name: /Settings for/ }));
    expect(await screen.findByText(`mapper for ${CON}`)).toBeTruthy();
    expect(seen[0]).toMatchObject({ formId: FORM_ID, useId: 'i_abc123', use, readOnly: true });
    expect(seen[0]?.fields).toBe(fields);
  });

  it('renders no mapper on a Free install', async () => {
    routes();
    renderAdmin(<BuilderIntegrations formId={FORM_ID} uses={[use]} fields={fields} onChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Settings for/ }));
    expect(screen.queryByText(/mapper for/)).toBeNull();
    expect(seen).toHaveLength(0);
  });
});

describe('use rows (B2, B3)', () => {
  /** Catalog with a webhook (signed) and a Pro-like app. */
  function appRoutes() {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'integrations/catalog': () => ({
        integrations: [
          {
            id: 'core/webhook',
            label: 'Webhook',
            actions: [{ value: 'send', label: 'Send' }],
            pickers: [],
            fields: [],
            signing: { label: 'Signing secret', help: null },
          },
          {
            id: 'pro/hubspot',
            label: 'HubSpot',
            actions: [{ value: 'contact', label: 'Create or update contact' }],
            pickers: [],
            fields: [],
            signing: null,
          },
        ],
      }),
      'integrations/connections': () => ({
        connections: [
          { id: CON, integration: 'core/webhook', label: 'Ops', status: 'ok', usedBy: [], secretHints: {} },
          { id: `con_${'B'.repeat(26)}`, integration: 'pro/hubspot', label: 'CRM', status: 'ok', usedBy: [] },
        ],
      }),
    });
  }

  const app: IntegrationUse = {
    id: 'i_hub001',
    integration: 'pro/hubspot',
    connectionId: `con_${'B'.repeat(26)}`,
    action: 'contact',
    enabled: true,
    mapping: { email: { field: 'q_email' }, firstname: { field: 'q_name' } },
    when: { field: 'q_email', op: 'filled' } as never,
  };

  it('summarises each row by what it really sends', async () => {
    appRoutes();
    renderAdmin(<BuilderIntegrations formId={FORM_ID} uses={[use, app]} fields={fields} onChange={() => {}} />);
    expect(await screen.findByText('Sends every answer, keyed by question id')).toBeTruthy();
    expect(
      await screen.findByText('Create or update contact · 2 fields mapped · only when its conditions match'),
    ).toBeTruthy();
  });

  it('shows the signed JSON box and the personal-data switch only for webhook-style sends', async () => {
    appRoutes();
    renderAdmin(<BuilderIntegrations formId={FORM_ID} uses={[app]} fields={fields} onChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Settings for HubSpot/ }));
    expect(screen.queryByText('What gets sent')).toBeNull();
    expect(screen.queryByText('Leave out personal data')).toBeNull();
  });

  it('keeps the JSON box for a webhook', async () => {
    appRoutes();
    renderAdmin(<BuilderIntegrations formId={FORM_ID} uses={[use]} fields={fields} onChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Settings for Webhook/ }));
    expect(await screen.findByText('What gets sent')).toBeTruthy();
    expect(screen.getByText('Leave out personal data')).toBeTruthy();
  });
});

describe('Add integration', () => {
  it('lists saved connections and opens the connect form for a new tool (no dead end)', async () => {
    routes();
    const got: IntegrationUse[][] = [];
    renderAdmin(<BuilderIntegrations formId={FORM_ID} uses={[]} fields={fields} onChange={(u) => got.push(u)} />);
    fireEvent.click(await screen.findByTestId('emforms-add-integration'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Your connections');
    expect(dialog.textContent).toContain('Connect a new tool');
    fireEvent.click(await screen.findByRole('button', { name: /^Ops/ }));
    expect(got.at(-1)?.[0]).toMatchObject({ integration: 'core/webhook', connectionId: CON, enabled: true });
    fireEvent.click(await screen.findByTestId('emforms-add-integration'));
    const catalog = await screen.findByTestId('emforms-add-integration-catalog');
    fireEvent.click(catalog.querySelector('button') as HTMLButtonElement);
    expect(await screen.findByTestId('emforms-connect-save')).toBeTruthy();
  });
});
