/**
 * Design Tab Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { DEFAULT_THEME_ID } from '@emforms/schema';
import { FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { CatalogFlags, CatalogTheme } from '@/routes/admin/types';
import { BuilderPage } from '../..';

/** Made-up theme tokens. */
const TOKENS = { accent: '#2f5ef0', bg: '#ffffff', text: '#111111', muted: '#666666', radius: '8px' } as never;

/** One catalog theme with the given gate flags. */
function theme(id: string, label: string, flags: CatalogFlags): CatalogTheme {
  return { id, label, tokens: TOKENS, ...flags };
}

describe('DesignTab themes', () => {
  it('tells same-name themes apart with the add-on badge', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'forms/get': () => formDetail(),
      'forms/deliveries': () => [],
      'forms/catalog': () => ({
        templates: [],
        themes: [
          theme('core/paper', 'Paper', { source: 'core', available: true, gate: 'on', canApply: true }),
          theme('acme/paper', 'Paper', {
            source: 'acme',
            sourceLabel: 'Acme',
            available: true,
            gate: 'on',
            canApply: true,
          }),
        ],
      }),
    });
    renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}&tab=design`);
    await screen.findByRole('radio', { name: 'Paper Acme' });
    expect(screen.getByRole('radio', { name: 'Paper' })).toBeTruthy();
  });

  it('disables an unappliable add-on theme with the reason and keeps usable ones enabled', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'forms/get': () => formDetail(),
      'forms/deliveries': () => [],
      'forms/catalog': () => ({
        templates: [],
        themes: [
          theme(DEFAULT_THEME_ID, 'Base', { source: 'core', available: true, gate: 'on', canApply: true }),
          theme('acme/ocean', 'Ocean', { source: 'acme', available: true, gate: 'read-only', canApply: false }),
          theme('acme/forest', 'Forest', { source: 'acme', available: true, gate: 'on', canApply: true }),
        ],
      }),
    });
    renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}&tab=design`);
    const ocean = (await screen.findByRole('radio', { name: /Ocean/ })) as HTMLInputElement;
    const forest = screen.getByRole('radio', { name: /Forest/ }) as HTMLInputElement;
    expect([ocean.disabled, forest.disabled]).toEqual([true, false]);
    expect(ocean.closest('label')?.textContent).toContain('Needs an active licence for its add-on.');
    expect(ocean.closest('label')?.hasAttribute('data-unavailable')).toBe(true);
  });

  it('sets the colour scheme, shows it in the preview and keeps it when the theme changes or resets', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'forms/get': () => formDetail(),
      'forms/deliveries': () => [],
      'forms/catalog': () => ({
        templates: [],
        themes: [
          theme(DEFAULT_THEME_ID, 'Base', { source: 'core', available: true, gate: 'on', canApply: true }),
          theme('acme/forest', 'Forest', { source: 'acme', available: true, gate: 'on', canApply: true }),
        ],
      }),
    });
    renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}&tab=design`);
    const dark = await screen.findByTestId('emforms-scheme-dark');
    expect(screen.getByTestId('emforms-scheme-light').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(dark);
    expect(dark.getAttribute('aria-pressed')).toBe('true');
    /** The rendered form root inside the preview's shadow root. */
    const root = () => screen.getByTestId('emforms-preview-host').shadowRoot?.querySelector('form.emf');
    await waitFor(() => expect(root()?.getAttribute('data-scheme')).toBe('dark'));
    fireEvent.click(screen.getByRole('radio', { name: /Forest/ }));
    expect(screen.getByTestId('emforms-scheme-dark').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('emforms-scheme-dark').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('DesignTab preview', () => {
  it('switches the preview between a question and the ending', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'forms/get': () => formDetail(),
      'forms/deliveries': () => [],
      'forms/catalog': () => ({ templates: [], themes: [] }),
    });
    renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}&tab=design`);
    const host = await screen.findByTestId('emforms-preview-host');
    await waitFor(() => expect(host.shadowRoot?.querySelector('[data-field]')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Ending' }));
    await waitFor(() => expect(host.shadowRoot?.querySelector('form.emf--done')).toBeTruthy());
    expect(host.shadowRoot?.querySelector('[data-field]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Question' }));
    await waitFor(() => expect(host.shadowRoot?.querySelector('[data-field]')).toBeTruthy());
  });
});
