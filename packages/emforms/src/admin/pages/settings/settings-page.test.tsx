/**
 * Settings Page Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { settingsSchema } from '@/routes/admin/shared/settings';
import { SettingsPage } from '.';

/** `settings/get` answer. */
function settingsResponse(hint: string | null) {
  return {
    settings: settingsSchema.parse({}),
    turnstileSecretHint: hint,
    system: { emailProvider: false, filesDriver: 'local', lastTick: null, version: '0.0.0' },
  };
}

/** Label of the spam retention field. */
const SPAM_DAYS = t('settings.spamRetention');

describe('SettingsPage', () => {
  it('holds an in-app link while changes are unsaved, and Save and leave saves first', async () => {
    const calls = mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'settings/get': () => settingsResponse(null),
      'settings/save': () => ({ saved: true, turnstileSecretHint: null }),
    });
    const followed = vi.fn();
    renderAdmin(
      <>
        <a
          href="/_emdash/admin/plugins/emforms/entries"
          onClick={(e) => {
            e.preventDefault();
            followed();
          }}
        >
          Entries
        </a>
        <SettingsPage />
      </>,
      '/_emdash/admin/plugins/emforms/settings?section=spam',
    );
    fireEvent.change(await screen.findByLabelText(SPAM_DAYS), { target: { value: '12' } });
    fireEvent.click(screen.getByText('Entries'));
    expect(followed).not.toHaveBeenCalled();
    expect(await screen.findByRole('alertdialog', { name: 'Leave without saving?' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('emforms-leave-save'));
    await waitFor(() => expect(followed).toHaveBeenCalledOnce());
    expect(calls.list.some((c) => c.route === 'settings/save')).toBe(true);
  });

  it('shows system health with a status badge per check', async () => {
    mockRoutes({ 'admin/me': () => ADMIN_ME, 'addons/list': () => [], 'settings/get': () => settingsResponse(null) });
    renderAdmin(<SettingsPage />, '/_emdash/admin/plugins/emforms/settings?section=system');
    const list = await screen.findByTestId('emforms-system-health');
    expect(list.textContent).toContain('Email provider');
    expect(list.textContent).toContain('Check');
    expect(list.textContent).toContain('OK');
    // an unreleased build says so instead of "0.0.0" (V3-23)
    expect(list.textContent).toContain('Development build');
    expect(list.textContent).not.toContain('0.0.0');
  });

  it('names add-ons by product name, not package id, and hides a 0.0.0 version (V3-23)', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [
        { id: 'acme', label: 'Acme tools', version: '0.0.0', enabled: true, skipped: null },
        { id: 'beta', label: 'Beta', version: '1.4.2', enabled: true, skipped: null },
      ],
      'settings/get': () => settingsResponse(null),
    });
    renderAdmin(<SettingsPage />, '/_emdash/admin/plugins/emforms/settings?section=addons');
    expect(await screen.findByText('Acme tools')).toBeTruthy();
    expect(screen.getByText('1.4.2')).toBeTruthy();
    expect(document.body.textContent).not.toContain('0.0.0');
  });

  it('saves a changed setting from the sticky bar', async () => {
    const calls = mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'settings/get': () => settingsResponse(null),
      'settings/save': () => ({ saved: true, turnstileSecretHint: null }),
    });
    renderAdmin(<SettingsPage />, '/_emdash/admin/plugins/emforms/settings?section=spam');
    fireEvent.change(await screen.findByLabelText(SPAM_DAYS), { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('emforms-settings-save'));
    await waitFor(() => expect(calls.list.some((c) => c.route === 'settings/save')).toBe(true));
    expect(calls.list.find((c) => c.route === 'settings/save')?.body).toMatchObject({
      settings: { spam: { spamRetentionDays: 12 } },
    });
    expect(JSON.stringify(calls.list.find((c) => c.route === 'settings/save')?.body)).not.toContain('turnstileSecret');
  });

  it('shows a saved secret only as its last 4 characters with Replace', async () => {
    mockRoutes({ 'admin/me': () => ADMIN_ME, 'addons/list': () => [], 'settings/get': () => settingsResponse('9xYz') });
    renderAdmin(<SettingsPage />, '/_emdash/admin/plugins/emforms/settings?section=spam');
    expect(await screen.findByText('Saved: ••••9xYz')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeTruthy();
  });

  it('warns when no email provider is set', async () => {
    mockRoutes({ 'admin/me': () => ADMIN_ME, 'addons/list': () => [], 'settings/get': () => settingsResponse(null) });
    renderAdmin(<SettingsPage />, '/_emdash/admin/plugins/emforms/settings?section=email');
    expect(await screen.findByText(/No email provider: notifications are off/)).toBeTruthy();
  });
});
