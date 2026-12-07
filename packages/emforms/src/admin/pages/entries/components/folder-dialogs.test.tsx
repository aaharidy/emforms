/**
 * Folder Dialogs Tests (jsdom): singular and plural titles
 */

/**
 * External Dependencies
 */
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { renderAdmin } from '@/admin/test/harness';
import { FolderDialogs } from './folder-dialogs';

const FORM = `frm_${'A'.repeat(26)}`;

/** No-op handler. */
const noop = (): void => undefined;

describe('FolderDialogs', () => {
  it('says "1 entry" for one selected entry and "2 entries" for two (B11)', () => {
    const one = renderAdmin(
      <FolderDialogs
        state={{ kind: 'notSpam', ids: ['ent_1'] }}
        formId={FORM}
        counts={undefined}
        onClose={noop}
        onDone={noop}
      />,
    );
    expect(screen.getByText('Move 1 entry to the inbox?')).toBeTruthy();
    one.unmount();
    renderAdmin(
      <FolderDialogs
        state={{ kind: 'delete', ids: ['ent_1', 'ent_2'] }}
        formId={FORM}
        counts={undefined}
        onClose={noop}
        onDone={noop}
      />,
    );
    expect(screen.getByText('Delete 2 entries for good?')).toBeTruthy();
  });
});
