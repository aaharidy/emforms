/**
 * Save Payload
 *
 * What autosave sends. A notification without an address is a local draft: it stays on screen with a field error
 * and is left out of the save, so one unfinished card never blocks every other edit.
 */

/**
 * Internal Dependencies
 */
import type { NotifyRule } from '@emforms/schema';
import type { SaveDraftInput } from '@/admin/lib/api';
import type { BuilderState } from '../state';

/** True when a notification can be saved (at least one address). */
export function notifyReady(rule: NotifyRule): boolean {
  return rule.to.length > 0;
}

/** Indexes (0-based) of notifications that are not saved yet. */
export function unsavedNotifications(state: Pick<BuilderState, 'settings'>): number[] {
  return state.settings.notify.flatMap((rule, i) => (notifyReady(rule) ? [] : [i]));
}

/** Builds the save-draft body from the builder state. */
export function savePayload(s: BuilderState): SaveDraftInput {
  const notify = s.settings.notify.filter(notifyReady);
  const settings = notify.length === s.settings.notify.length ? s.settings : { ...s.settings, notify };
  return { id: s.formId, revision: s.revision, title: s.title, slug: s.slug, draft: s.draft, settings };
}
