/**
 * Connect Dialog Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import type { IntegrationSummary } from '@emforms/sdk';
import { ConnectDialog } from './connect-dialog';

/** A URL-auth integration with setup steps and an optional code block. */
function summary(code?: { label: string; text: string }): IntegrationSummary {
  return {
    id: 'acme/sheet',
    label: 'Acme Sheet',
    icon: 'table',
    category: 'database',
    summary: null,
    auth: 'url',
    fields: [{ key: 'url', kind: 'secret', label: 'Web app URL' }],
    signing: null,
    setup: { steps: ['Paste the script.', 'Deploy it.'], ...(code ? { code } : {}) },
    actions: [],
    pickers: [],
    targetFields: false,
    source: 'acme',
  };
}

describe('ConnectDialog setup code', () => {
  it('shows the setup code read-only and copies the exact text', async () => {
    const text = "const SECRET = '';\nfunction doPost(e) {}\n";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ConnectDialog integration={summary({ label: 'Apps Script', text })} onClose={vi.fn()} onSaved={vi.fn()} />);
    const block = screen.getByRole('region', { name: 'Apps Script' });
    expect(block.textContent).toBe(text);
    fireEvent.click(screen.getByRole('button', { name: 'Copy Apps Script' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(text));
    expect(await screen.findByText('Apps Script copied')).toBeTruthy();
  });

  it('shows no code block when the integration has none', () => {
    render(<ConnectDialog integration={summary()} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByText('Deploy it.')).toBeTruthy();
    expect(screen.queryByTestId('emforms-setup-code-copy')).toBeNull();
  });
});

describe('ConnectDialog field errors', () => {
  it('keeps the URL hint and shows the error under it', async () => {
    const base = summary();
    const integration = {
      ...base,
      fields: [{ key: 'url', kind: 'secret' as const, label: 'Web app URL', help: 'Must start with https://.' }],
    };
    render(<ConnectDialog integration={integration} onClose={vi.fn()} onSaved={vi.fn()} />);
    const form = screen.getByTestId('emforms-connect-save').closest('form');
    if (!form) throw new Error('no form');
    fireEvent.submit(form);
    const error = await screen.findByTestId('emforms-connect-field-error');
    expect(error.textContent).toContain('Enter the web app URL.');
    expect(screen.getByText(/Must start with https:\/\//)).toBeTruthy();
    expect(screen.getByLabelText(/Web app URL/).getAttribute('aria-invalid')).toBe('true');
  });
});
