/**
 * useRoutingLock
 *
 * Notification rules and integration uses send entry data out, so only roles that may see entries change them
 * (the server refuses the save otherwise with `FORBIDDEN_ROLE`).
 */

/**
 * Internal Dependencies
 */
import { useCaps } from '@/admin/hooks';
import { useBuilder } from '../context';

/** Read-only state of the notify + integrations sections. */
export interface RoutingLock {
  /** The sections are read-only. */
  locked: boolean;
  /** Locked only because of the entries role (show the note). */
  byRole: boolean;
}

/** Returns whether the caller may change where entries are sent. */
export function useRoutingLock(): RoutingLock {
  const { readOnly } = useBuilder();
  const caps = useCaps();
  const byRole = !readOnly && !caps.viewEntries;
  return { locked: readOnly || byRole, byRole };
}
