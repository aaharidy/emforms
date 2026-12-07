/**
 * Leave Guard Dialog
 *
 * "Leave without saving?" for pages with unsaved changes: Stay, Discard changes, or Save and leave.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { useLeaveGuard } from '@/admin/hooks/use-leave-guard';
import { t } from '@/admin/lib/i18n';
import { AdminDialog } from '@emforms/sdk/admin-ui';

/**
 * Leave Guard Props
 */
export interface LeaveGuardProps {
  /**
   * The page has unsaved changes.
   */
  dirty: boolean;

  /**
   * Saves; resolves true when the save worked (then the user leaves).
   */
  onSave?: () => Promise<boolean>;
}

/** Holds in-app links and reloads while `dirty`, and asks what to do. */
export function LeaveGuard({ dirty, onSave }: LeaveGuardProps): ReactElement | null {
  const guard = useLeaveGuard(dirty);
  const [saving, setSaving] = useState(false);
  if (!guard.pending) return null;
  /** Saves, then leaves when the save worked. */
  const saveAndLeave = async (): Promise<void> => {
    if (!onSave) return;
    setSaving(true);
    const ok = await onSave().catch(() => false);
    setSaving(false);
    if (ok) guard.leave();
    else guard.stay();
  };
  return (
    <AdminDialog
      role="alertdialog"
      title={t('common.leave.title')}
      description={t('common.leave.body')}
      onOpenChange={(open) => !open && !saving && guard.stay()}
      closeDisabled={saving}
      testId="emforms-leave-dialog"
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={guard.stay} data-testid="emforms-leave-stay">
            {t('common.leave.stay')}
          </Button>
          <Button
            variant={onSave ? 'secondary-destructive' : 'destructive'}
            disabled={saving}
            onClick={guard.leave}
            data-testid="emforms-leave-discard"
          >
            {t('common.leave.discard')}
          </Button>
          {onSave ? (
            <Button
              variant="primary"
              loading={saving}
              disabled={saving}
              onClick={() => void saveAndLeave()}
              data-testid="emforms-leave-save"
            >
              {t('common.leave.save')}
            </Button>
          ) : null}
        </>
      }
    />
  );
}

export default LeaveGuard;
