/**
 * Admin Roles and Capabilities
 *
 * Route permission gates EDITOR/ADMIN; these checks add the per-action rules (ARCHITECTURE §12).
 */

/**
 * Internal Dependencies
 */
import { ForbiddenRoleError } from '@/engine';

/** EmDash role levels. */
export const ROLE = { EDITOR: 40, ADMIN: 50 } as const;

/** Who may see entries (Settings → General). */
export type EntriesRole = 'editor' | 'admin';

/** One admin action that needs a role. */
export type AdminAction = 'forms.edit' | 'entries.view' | 'entries.export' | 'entries.delete' | 'settings.manage';

/** What the signed-in user may do; the admin hides everything else. */
export interface Capabilities {
  /** Build, publish, close forms. */
  editForms: boolean;
  /** Read entries and change their status. */
  viewEntries: boolean;
  /** Export entries as CSV. */
  exportEntries: boolean;
  /** Delete entries and forms. */
  deleteEntries: boolean;
  /** Change plugin settings and add-ons. */
  manageSettings: boolean;
}

/** Minimal caller shape (EmDash `ctx.user`). */
export interface CallerLike {
  /** Role level. */
  role: number;
}

/** Computes capabilities for a role and the entries-role setting. */
export function capabilitiesFor(role: number, entriesRole: EntriesRole): Capabilities {
  const admin = role >= ROLE.ADMIN;
  const editor = role >= ROLE.EDITOR;
  return {
    editForms: editor,
    viewEntries: entriesRole === 'admin' ? admin : editor,
    exportEntries: admin,
    deleteEntries: admin,
    manageSettings: admin,
  };
}

/** Maps an action to its capability flag. */
const ACTION_FLAG: Record<AdminAction, keyof Capabilities> = {
  'forms.edit': 'editForms',
  'entries.view': 'viewEntries',
  'entries.export': 'exportEntries',
  'entries.delete': 'deleteEntries',
  'settings.manage': 'manageSettings',
};

/** Throws `FORBIDDEN_ROLE` when the caller may not run the action. */
export function requireAction(user: CallerLike | undefined, action: AdminAction, entriesRole: EntriesRole): void {
  const caps = capabilitiesFor(user?.role ?? 0, entriesRole);
  if (!caps[ACTION_FLAG[action]]) throw new ForbiddenRoleError('Your role cannot do this.', { action });
}
