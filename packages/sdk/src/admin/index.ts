/**
 * @emforms/sdk/admin
 *
 * Public add-on admin surface: slot types now; shared pieces (ConnectionForm, TestSendButton...) come with the admin lane.
 */

/**
 * Internal Dependencies
 */
import type { EmformsAdminSlots } from './slots';

export type * from './slots';

/** Reads the `emforms` slot object from one plugin admin module, if any. */
export function readSlots(adminModule: unknown): EmformsAdminSlots | undefined {
  if (typeof adminModule !== 'object' || adminModule === null) return undefined;
  const slots = (adminModule as { emforms?: unknown }).emforms;
  return typeof slots === 'object' && slots !== null ? (slots as EmformsAdminSlots) : undefined;
}
