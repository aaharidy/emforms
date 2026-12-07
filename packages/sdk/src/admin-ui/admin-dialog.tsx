/**
 * Admin Dialog
 *
 * The one dialog frame for emforms: Kumo Dialog with EmDash's 24 px padding, a title row, a body, a footer and a
 * Close button in the top-end corner. `DialogHeader`, `DialogFooter` and `DialogCloseButton` are exported for dialogs
 * that need their own layout.
 */

/**
 * External Dependencies
 */
import { Button, Dialog } from '@cloudflare/kumo';
import { X } from '@phosphor-icons/react';
import type { ReactElement, ReactNode } from 'react';

/**
 * Dialog Header Props
 */
export interface DialogHeaderProps {
  /**
   * Title (names the task or asks the question).
   */
  title: ReactNode;

  /**
   * One line under the title.
   */
  description?: ReactNode;

  /**
   * Test id on the header row (Kumo's popup drops `data-testid`).
   */
  testId?: string;
}

/** Title and description; leaves room at the end for the Close button. */
export function DialogHeader({ title, description, testId }: DialogHeaderProps): ReactElement {
  return (
    <div className="emf-admin-dialog__head" data-testid={testId}>
      <div className="emf-admin-dialog__titles">
        <Dialog.Title className="emf-admin-dialog__title">{title}</Dialog.Title>
        {description ? <Dialog.Description className="emf-admin-dialog__desc">{description}</Dialog.Description> : null}
      </div>
    </div>
  );
}

/**
 * Dialog Close Button Props
 */
export interface DialogCloseButtonProps {
  /**
   * Disabled while an action runs.
   * @default false
   */
  disabled?: boolean;

  /**
   * Accessible name of the button.
   * @default 'Close'
   */
  label?: string;
}

/** The X in the top-end corner. Render it last, so the first field (or Cancel) gets the opening focus. */
export function DialogCloseButton({ disabled = false, label = 'Close' }: DialogCloseButtonProps): ReactElement {
  return (
    <Dialog.Close
      render={
        <Button
          variant="ghost"
          shape="square"
          className="emf-admin-dialog__close"
          aria-label={label}
          disabled={disabled}
          data-testid="emforms-dialog-close"
        >
          <X size={16} aria-hidden="true" />
        </Button>
      }
    />
  );
}

/**
 * Dialog Footer Props
 */
export interface DialogFooterProps {
  /**
   * Buttons, cancel first, the action last.
   */
  children: ReactNode;

  /**
   * Content pinned to the start (a hint or a secondary link) before the buttons.
   */
  start?: ReactNode;
}

/** The button row at the end of a dialog. */
export function DialogFooter({ children, start }: DialogFooterProps): ReactElement {
  return (
    <div className={`emf-admin-dialog__actions${start ? ' emf-admin-dialog__actions--split' : ''}`}>
      {start ? <div>{start}</div> : null}
      {children}
    </div>
  );
}

/** Dialog width tokens (see `dialogWidthClass`). */
export type DialogWidth = 'sm' | 'md' | 'lg' | 'full';

/** The width class for a dialog: an explicit token wins, else the token that matches the Kumo size. */
export function dialogWidthClass(width: DialogWidth | undefined, size: AdminDialogProps['size'] = 'base'): string {
  const token = width ?? (size === 'sm' ? 'sm' : size === 'base' ? 'md' : null);
  return token ? `emf-admin-dialog--${token}` : '';
}

/**
 * Admin Dialog Props
 */
export interface AdminDialogProps extends DialogHeaderProps {
  /**
   * Show the Close (X) button.
   * @default true
   */
  closable?: boolean;

  /**
   * Close button disabled (an action is running).
   * @default false
   */
  closeDisabled?: boolean;

  /**
   * Accessible name of the Close button.
   * @default 'Close'
   */
  closeLabel?: string;

  /**
   * Open state.
   */
  open?: boolean;

  /**
   * Called when the dialog asks to close (Esc, backdrop, Close).
   */
  onOpenChange: (open: boolean) => void;

  /**
   * Body content.
   */
  children?: ReactNode;

  /**
   * Footer buttons.
   */
  footer?: ReactNode;

  /**
   * Start content of the footer.
   */
  footerStart?: ReactNode;

  /**
   * Kumo size (kept for older callers). Prefer `width`.
   * @default 'base'
   */
  size?: 'sm' | 'base' | 'lg' | 'xl';

  /**
   * Width token: `sm` 400, `md` 512 (EmDash's dialogs), `lg` 768, `full` up to 1180 (previews). Without it, `size`
   * `sm` gives `sm`, `base` gives `md`, and `lg`/`xl` keep Kumo's content width.
   */
  width?: DialogWidth;

  /**
   * `alertdialog` for destructive confirmations.
   * @default 'dialog'
   */
  role?: 'dialog' | 'alertdialog';

  /**
   * Extra class on the popup.
   */
  className?: string;
}

/** Renders a padded Kumo dialog with header, body and footer. */
export function AdminDialog(props: AdminDialogProps): ReactElement {
  const { open = true, onOpenChange, children, footer, size = 'base', role = 'dialog', className, testId } = props;
  const classes = ['emf-admin-dialog', dialogWidthClass(props.width, size), className].filter(Boolean).join(' ');
  return (
    <Dialog.Root role={role} open={open} onOpenChange={(next: boolean) => onOpenChange(next)}>
      <Dialog className={classes} size={size}>
        <DialogHeader title={props.title} description={props.description} {...(testId ? { testId } : {})} />
        {children ? <div className="emf-admin-dialog__body">{children}</div> : null}
        {footer ? <DialogFooter start={props.footerStart}>{footer}</DialogFooter> : null}
        {(props.closable ?? true) ? (
          <DialogCloseButton
            disabled={props.closeDisabled ?? false}
            {...(props.closeLabel ? { label: props.closeLabel } : {})}
          />
        ) : null}
      </Dialog>
    </Dialog.Root>
  );
}
