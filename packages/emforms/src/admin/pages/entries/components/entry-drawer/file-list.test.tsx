/**
 * Entry File List Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import type { EntryFile } from '@emforms/schema';
import { mockRoutes, renderAdmin } from '@/admin/test/harness';
import { FileList } from './file-list';

/** Made-up entry id and file. */
const ENTRY = 'ent_01ABCDEFGHJKMNPQRSTV';
const FILE: EntryFile = {
  fieldId: 'q_cv',
  key: 'emforms/frm_x/ent_x/01J.pdf',
  filename: 'cv.pdf',
  contentType: 'application/pdf',
  size: 2048,
  sha256: 'ab'.repeat(32),
};

let clicked: string[] = [];

beforeEach(() => {
  clicked = [];
  URL.createObjectURL = vi.fn(() => 'blob:emforms-test');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this.download);
  });
});

afterEach(() => vi.restoreAllMocks());

describe('FileList', () => {
  it('downloads a file through entries/file with the entry id and store key', async () => {
    const calls = mockRoutes({ 'entries/file': () => 'bytes' });
    renderAdmin(<FileList entryId={ENTRY} files={[FILE]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download cv.pdf' }));
    await waitFor(() => expect(clicked).toEqual(['cv.pdf']));
    expect(calls.list).toEqual([{ route: 'entries/file', body: { id: ENTRY, key: FILE.key } }]);
    // Node's fetch makes its own Blob class, so check the shape.
    expect(vi.mocked(URL.createObjectURL).mock.calls[0]?.[0]).toMatchObject({ size: 16 });
  });

  it('shows the server message when the download fails', async () => {
    mockRoutes({
      'entries/file': () => ({
        __status: 404,
        error: { code: 'NOT_FOUND', message: 'This file is not part of the entry.' },
      }),
    });
    renderAdmin(<FileList entryId={ENTRY} files={[FILE]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download cv.pdf' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'cv.pdf did not download: This file is not part of the entry.',
    );
    expect(clicked).toEqual([]);
  });
});
