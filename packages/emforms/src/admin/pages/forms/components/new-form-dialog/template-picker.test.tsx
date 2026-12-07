/**
 * Template Picker Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { createEmptyDefinition } from '@emforms/schema';
import { mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { CatalogFlags, CatalogTemplate } from '@/routes/admin/types';
import { TemplatePicker } from './template-picker';

/** One catalog template with the given gate flags. */
function tpl(id: string, label: string, flags: CatalogFlags): CatalogTemplate {
  return {
    id,
    label,
    description: 'A made-up template.',
    category: 'survey',
    suggestedTitle: label,
    definition: createEmptyDefinition('classic'),
    settings: null,
    ...flags,
  };
}

const CATALOG = {
  templates: [
    tpl('core/contact', 'Contact form', { source: 'core', available: true, gate: 'on', canApply: true }),
    tpl('acme/lapsed', 'Lapsed survey', { source: 'acme', available: true, gate: 'read-only', canApply: false }),
    tpl('acme/off', 'Off survey', { source: 'acme', available: false, gate: 'off', canApply: false }),
  ],
  themes: [],
};

describe('TemplatePicker', () => {
  it('renders unappliable add-on templates disabled with the reason, and usable ones as buttons', async () => {
    mockRoutes({ 'forms/catalog': () => CATALOG });
    const onPick = vi.fn();
    renderAdmin(<TemplatePicker onPick={onPick} />);
    const usable = await screen.findByRole('button', { name: 'Use Contact form' });
    const lapsed = screen.getByRole('button', { name: 'Lapsed survey (unavailable)' }) as HTMLButtonElement;
    const off = screen.getByRole('button', { name: 'Off survey (unavailable)' }) as HTMLButtonElement;
    expect([lapsed.disabled, off.disabled, (usable as HTMLButtonElement).disabled]).toEqual([true, true, false]);
    expect(lapsed.getAttribute('aria-describedby')).toBeTruthy();
    expect(lapsed.textContent).toContain('Needs an active licence for its add-on.');
    expect(off.textContent).toContain('Needs its add-on turned on and licensed.');
    fireEvent.click(lapsed);
    fireEvent.click(usable);
    expect(onPick.mock.calls).toEqual([['core/contact']]);
  });
});
