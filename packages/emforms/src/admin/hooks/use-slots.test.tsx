/**
 * useSlots Tests: slots of add-ons that are off stay hidden (Pro QA F6)
 */

/**
 * External Dependencies
 */
import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { useSlotItems } from './use-slots';

/** Lists the builder panel ids it gets. */
function Panels(): ReactElement {
  const items = useSlotItems('builderPanels');
  return <p data-testid="panels">{items.map((p) => p.id).join(',') || 'none'}</p>;
}

/** Two add-on admin modules with one panel each. */
const ADMINS = {
  'emforms-acme': { emforms: { builderPanels: [{ id: 'acme-panel', label: 'Acme', component: () => null }] } },
  'emforms-pro': { emforms: { builderPanels: [{ id: 'pro-caps', label: 'Limits', component: () => null }] } },
};

afterEach(() => {
  pluginAdmins.current = {};
});

describe('useSlots', () => {
  it('drops the slots of an add-on that is off', async () => {
    pluginAdmins.current = ADMINS;
    mockRoutes({ 'admin/me': () => ({ ...ADMIN_ME, addons: { acme: true, pro: false } }) });
    renderAdmin(<Panels />);
    expect(await screen.findByText('acme-panel')).toBeTruthy();
  });

  it('shows nothing until admin/me answers, then every add-on without a state', async () => {
    pluginAdmins.current = ADMINS;
    mockRoutes({ 'admin/me': () => ADMIN_ME });
    renderAdmin(<Panels />);
    expect(screen.getByTestId('panels').textContent).toBe('none');
    expect(await screen.findByText('acme-panel,pro-caps')).toBeTruthy();
  });
});
