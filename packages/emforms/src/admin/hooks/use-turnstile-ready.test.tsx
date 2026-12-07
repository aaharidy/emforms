/**
 * Turnstile Ready Tests
 *
 * The form spam panel can tell whether the site's Turnstile keys are saved (V3-38).
 */

/**
 * External Dependencies
 */
import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { ADMIN_ME, EDITOR_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { useTurnstileReady } from './use-turnstile-ready';

/** Prints the hook's answer. */
function Probe(): ReactElement {
  const ready = useTurnstileReady();
  return <p data-testid="ready">{String(ready)}</p>;
}

/** Settings answer with or without keys. */
function settings(keys: boolean) {
  return {
    settings: { spam: { turnstileSiteKey: keys ? '1x00000000000000000000AA' : '' } },
    turnstileSecretHint: keys ? '00AA' : null,
  };
}

describe('useTurnstileReady', () => {
  it('is true when both keys are saved and false when one is missing', async () => {
    mockRoutes({ 'admin/me': () => ADMIN_ME, 'settings/get': () => settings(true) });
    const { unmount } = renderAdmin(<Probe />);
    expect((await screen.findByText('true')).textContent).toBe('true');
    unmount();
    mockRoutes({ 'admin/me': () => ADMIN_ME, 'settings/get': () => settings(false) });
    renderAdmin(<Probe />);
    expect((await screen.findByText('false')).textContent).toBe('false');
  });

  it('stays unknown for people who cannot read settings (no settings call)', async () => {
    const calls = mockRoutes({ 'admin/me': () => EDITOR_ME });
    renderAdmin(<Probe />);
    expect((await screen.findByTestId('ready')).textContent).toBe('null');
    expect(calls.list.some((c) => c.route === 'settings/get')).toBe(false);
  });
});
