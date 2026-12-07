/**
 * Settings Tab Tests: add-on settings refused by the server (INVALID_SETTINGS) show in plain words (no internal paths)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen } from '@testing-library/react';
import type { BuilderPanelProps } from '@emforms/sdk/admin';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { BuilderContext } from '../../context';
import { fromDetail } from '../../state';
import { FormSettingsTab } from './index';

/** Issues the panel got. */
const got: Array<BuilderPanelProps['issues']> = [];

afterEach(() => {
  pluginAdmins.current = {};
  got.length = 0;
});

describe('FormSettingsTab issues', () => {
  it('lists refused add-on settings in plain words and hands them (with paths) to the panels', async () => {
    pluginAdmins.current = {
      'emforms-pro': {
        emforms: {
          builderPanels: [
            {
              id: 'pro-caps',
              label: 'Limits',
              icon: (p: { size?: number }) => <svg data-testid="panel-icon" width={p.size} />,
              component: (p: BuilderPanelProps) => {
                got.push(p.issues);
                return null;
              },
            },
          ],
        },
      },
    };
    mockRoutes({ 'admin/me': () => ADMIN_ME });
    const issues = [{ path: 'settings.ext.pro.caps.total', code: 'INVALID', message: 'Use a whole number above 0.' }];
    renderAdmin(
      <BuilderContext.Provider
        value={{ state: fromDetail(formDetail()), dispatch: () => {}, readOnly: false, announce: () => {}, issues }}
      >
        <FormSettingsTab />
      </BuilderContext.Provider>,
    );
    const box = screen.getByTestId('emforms-settings-issues');
    expect(box.getAttribute('role')).toBe('alert');
    expect(box.textContent).toContain('Use a whole number above 0.');
    // the message only: the internal path is for the panel, never shown
    expect(box.textContent).not.toContain('caps.total');
    fireEvent.click(await screen.findByRole('button', { name: 'Limits' }));
    expect(screen.getByTestId('panel-icon').getAttribute('width')).toBe('16');
    expect(got.at(-1)).toEqual([{ path: 'pro.caps.total', code: 'INVALID', message: 'Use a whole number above 0.' }]);
  });
});
