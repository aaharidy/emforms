/**
 * useMe
 *
 * The caller's capabilities from the server; the admin hides what the role cannot do.
 */

/**
 * External Dependencies
 */
import { type UseQueryResult, useQuery } from '@tanstack/react-query';

/**
 * Internal Dependencies
 */
import { getMe } from '@/admin/lib/api';
import type { Capabilities, MeResponse } from '@/routes/admin/types';

/** Nothing allowed (while loading or on error). */
const NONE: Capabilities = {
  editForms: false,
  viewEntries: false,
  exportEntries: false,
  deleteEntries: false,
  manageSettings: false,
};

/** The `admin/me` query (wait for it before showing edit controls). */
export function useMe(): UseQueryResult<MeResponse> {
  return useQuery({ queryKey: ['emforms', 'me'], queryFn: getMe, staleTime: 60_000 });
}

/** Returns the capabilities (all false until the server answers). */
export function useCaps(): Capabilities {
  return useMe().data?.caps ?? NONE;
}
