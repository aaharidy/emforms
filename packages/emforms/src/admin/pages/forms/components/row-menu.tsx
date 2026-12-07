/**
 * Form Row Menu
 *
 * "…" menu: entries, analytics, share, duplicate, close/reopen, delete.
 */

/**
 * External Dependencies
 */
import { Button, DropdownMenu } from '@cloudflare/kumo';
import { DotsThree } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { FORMS_KEY } from '@/admin/hooks';
import { duplicateForm, setFormStatus } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import { useGoTo } from '@/admin/lib/router';
import type { Capabilities, FormRow } from '@/routes/admin/types';
import { DeleteFormDialog } from './delete-form-dialog';

/**
 * Row Menu Props
 */
export interface RowMenuProps {
  /**
   * The form.
   */
  row: FormRow;

  /**
   * What the user may do.
   */
  caps: Capabilities;

  /**
   * Runs after the form is deleted.
   */
  onDeleted?: (() => void) | undefined;
}

/** Renders the menu and its dialogs. */
export function RowMenu({ row, caps, onDeleted }: RowMenuProps): ReactElement {
  const goTo = useGoTo();
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const [status, setStatus] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: FORMS_KEY });
  const dup = useMutation({
    mutationFn: () => duplicateForm(row.id),
    onSuccess: async () => {
      setStatus(t('forms.duplicated'));
      await refresh();
    },
  });
  const close = useMutation({
    mutationFn: (next: 'published' | 'closed') => setFormStatus(row.id, next),
    onSuccess: async (_d, next) => {
      setStatus(t(next === 'closed' ? 'forms.closed' : 'forms.reopened'));
      await refresh();
    },
  });
  const live = row.publishedRev !== null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <Button
              variant="ghost"
              size="base"
              shape="square"
              aria-label={t('forms.menu.label', { title: row.title })}
              data-testid="emforms-row-menu"
            >
              <DotsThree size={18} weight="bold" aria-hidden="true" />
            </Button>
          }
        />
        <DropdownMenu.Content>
          {caps.viewEntries ? (
            <DropdownMenu.Item onClick={() => goTo('/entries', { form: row.id })}>
              {t('forms.menu.entries')}
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Item onClick={() => goTo('/analytics', { form: row.id })}>
            {t('forms.menu.analytics')}
          </DropdownMenu.Item>
          {caps.editForms ? (
            <>
              <DropdownMenu.Item onClick={() => goTo('/edit', { form: row.id, tab: 'share' })}>
                {t('forms.menu.share')}
              </DropdownMenu.Item>
              <DropdownMenu.Item onClick={() => dup.mutate()}>{t('forms.menu.duplicate')}</DropdownMenu.Item>
              {live ? (
                <DropdownMenu.Item onClick={() => close.mutate(row.status === 'closed' ? 'published' : 'closed')}>
                  {t(row.status === 'closed' ? 'forms.menu.reopen' : 'forms.menu.close')}
                </DropdownMenu.Item>
              ) : null}
            </>
          ) : null}
          {caps.deleteEntries ? (
            <>
              <DropdownMenu.Separator />
              <DropdownMenu.Item variant="danger" onClick={() => setDeleting(true)} data-testid="emforms-row-delete">
                {t('forms.menu.delete')}
              </DropdownMenu.Item>
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu>
      <span className="emf-admin-sr" role="status">
        {status}
      </span>
      {deleting ? (
        <DeleteFormDialog
          row={row}
          onClose={() => setDeleting(false)}
          onDeleted={onDeleted}
          onCloseForm={live && row.status !== 'closed' ? () => close.mutate('closed') : undefined}
        />
      ) : null}
    </>
  );
}

export default RowMenu;
