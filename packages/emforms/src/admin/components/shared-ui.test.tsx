/**
 * Shared UI Tests
 *
 * AdminDialog frame, toasts with an action, the leave guard and the layout primitives.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { useToast } from '@/admin/hooks';
import { leavesPage } from '@/admin/hooks/use-leave-guard';
import { renderAdmin } from '@/admin/test/harness';
import { AdminDialog, Card, Page, Row, Section, Stack, Toaster } from '@emforms/sdk/admin-ui';
import { LeaveGuard } from './leave-guard';

afterEach(() => {
  vi.restoreAllMocks();
});

/** Dialog that reports its open state. */
function DialogHost({ onChange }: { onChange: (open: boolean) => void }): ReactElement {
  const [open, setOpen] = useState(true);
  return (
    <AdminDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        onChange(next);
      }}
      title="Export entries"
      description="Pick the columns."
      footer={<Button>Export</Button>}
    >
      <p>Body</p>
    </AdminDialog>
  );
}

describe('AdminDialog', () => {
  it('has a title, a description, the body, the footer and a Close button that closes it', async () => {
    const onChange = vi.fn();
    renderAdmin(<DialogHost onChange={onChange} />);
    const dialog = await screen.findByRole('dialog', { name: 'Export entries' });
    expect(dialog.className).toContain('emf-admin-dialog');
    expect(screen.getByText('Pick the columns.')).toBeTruthy();
    expect(dialog.querySelector('.emf-admin-dialog__body')?.textContent).toBe('Body');
    expect(dialog.querySelector('.emf-admin-dialog__actions')?.textContent).toBe('Export');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(false));
  });
});

/** Button that shows a toast with Undo. */
function ToastHost({ onUndo }: { onUndo: () => void }): ReactElement {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() => toast({ title: 'Entry moved to trash', action: { label: 'Undo', onClick: onUndo } })}
    >
      Trash
    </button>
  );
}

describe('useToast', () => {
  it('shows a Kumo toast with its action', async () => {
    const onUndo = vi.fn();
    renderAdmin(
      <>
        <ToastHost onUndo={onUndo} />
        <Toaster />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
    expect(await screen.findByText('Entry moved to trash')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledOnce();
  });
});

describe('LeaveGuard', () => {
  it('knows which links leave the page', () => {
    const here = new URL('http://localhost/_emdash/admin/plugins/emforms/settings?x=1') as unknown as Location;
    expect(leavesPage('/_emdash/admin/plugins/emforms/entries', here)).toBe(true);
    expect(leavesPage('/_emdash/admin/plugins/emforms/settings?x=2', here)).toBe(false);
    expect(leavesPage('https://example.test/', here)).toBe(true);
  });

  it('holds a link click while dirty, then Stay keeps the page and Discard follows the link', async () => {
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
        <LeaveGuard dirty />
      </>,
      '/_emdash/admin/plugins/emforms/settings',
    );
    fireEvent.click(screen.getByText('Entries'));
    expect(followed).not.toHaveBeenCalled();
    expect(await screen.findByRole('alertdialog', { name: 'Leave without saving?' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('emforms-leave-stay'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    fireEvent.click(screen.getByText('Entries'));
    fireEvent.click(await screen.findByTestId('emforms-leave-discard'));
    expect(followed).toHaveBeenCalledOnce();
  });

  it('saves first when asked, and stays when the save fails', async () => {
    const onSave = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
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
        <LeaveGuard dirty onSave={onSave} />
      </>,
      '/_emdash/admin/plugins/emforms/settings',
    );
    fireEvent.click(screen.getByText('Entries'));
    await act(async () => fireEvent.click(await screen.findByTestId('emforms-leave-save')));
    expect(followed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Entries'));
    await act(async () => fireEvent.click(await screen.findByTestId('emforms-leave-save')));
    expect(followed).toHaveBeenCalledOnce();
  });

  it('lets links through when nothing is dirty', () => {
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
        <LeaveGuard dirty={false} />
      </>,
    );
    fireEvent.click(screen.getByText('Entries'));
    expect(followed).toHaveBeenCalledOnce();
  });
});

describe('layout primitives', () => {
  it('use the role classes, not ad-hoc spacing', () => {
    const { container } = renderAdmin(
      <Page testId="p">
        <Stack gap="section">
          <Section title="General" headingId="s-general" actions={<Button>Reset</Button>}>
            <Card>
              <Row justify="between">x</Row>
            </Card>
          </Section>
        </Stack>
      </Page>,
    );
    expect(container.querySelector('.emf-admin-page')).toBeTruthy();
    expect(container.querySelector('.emf-admin-stack.emf-admin-stack--section')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'General' })).toBeTruthy();
    expect(container.querySelector('.emf-admin-card.emf-admin-card--pad')).toBeTruthy();
    expect(container.querySelector('.emf-admin-row.emf-admin-row--between')).toBeTruthy();
    expect(container.querySelector('[style]')).toBeNull();
  });
});
