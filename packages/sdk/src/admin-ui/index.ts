/**
 * Admin UI Kit (`@emforms/sdk/admin-ui`)
 *
 * The layout primitives, dialog frame, select and toasts the core admin is built on, so add-on pages and slots get
 * the same spacing and share one toast viewport. Styles ship in `emforms/admin.css`.
 */

export {
  AdminDialog,
  type AdminDialogProps,
  DialogCloseButton,
  type DialogCloseButtonProps,
  type DialogWidth,
  dialogWidthClass,
  DialogFooter,
  type DialogFooterProps,
  DialogHeader,
  type DialogHeaderProps,
} from './admin-dialog';
export { EmptyState, type EmptyStateProps } from './empty-state';
export {
  Card,
  type CardProps,
  CardRow,
  type CardRowProps,
  Page,
  type PageProps,
  Row,
  type RowGap,
  type RowProps,
  Section,
  type SectionProps,
  Stack,
  type StackGap,
  type StackProps,
} from './layout';
export { PageHeader, type PageHeaderProps } from './page-header';
export { SelectField, type SelectFieldOption, type SelectFieldProps } from './select-field';
export { Toaster } from './toaster';
export { emformsToasts, showToast, type ToastInput, useToast } from './toasts';
