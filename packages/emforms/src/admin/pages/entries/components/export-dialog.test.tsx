/**
 * Export Dialog Tests (jsdom)
 *
 * Columns follow the form's order, files included where they sit (I3-15); the dialog uses the shared md width.
 */

/**
 * External Dependencies
 */
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createField } from '@emforms/schema';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { ExportDialog } from './export-dialog';

const FIELDS = [
  createField('core/short_text', 'q_name', 'Your name'),
  createField('core/file', 'q_cv', 'Your CV'),
  createField('core/email', 'q_email', 'Email'),
];

describe('ExportDialog', () => {
  it('lists columns in form order, with the file question in its place, in a 512 px dialog', async () => {
    mockRoutes({ 'admin/me': () => ADMIN_ME });
    renderAdmin(
      <ExportDialog
        formId="frm_1"
        title="Jobs"
        fields={FIELDS}
        folder="inbox"
        range="30"
        total={3}
        from={undefined}
        selected={[]}
        onClose={() => undefined}
      />,
    );
    const dialog = await screen.findByRole('dialog');
    const labels = [...dialog.querySelectorAll('.emf-admin-check-label')].map((l) => l.textContent?.trim());
    expect(labels.slice(0, 3)).toEqual(['Your name', 'Your CV', 'Email']);
    expect(dialog.className).toContain('emf-admin-dialog--md');
  });
});
