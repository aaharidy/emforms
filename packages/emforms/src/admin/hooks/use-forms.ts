/**
 * useForms
 *
 * The forms list query (shared by the forms page and the form switchers).
 */

/**
 * External Dependencies
 */
import { type UseQueryResult, useQuery } from '@tanstack/react-query';

/**
 * Internal Dependencies
 */
import { listForms } from '@/admin/lib/api';
import type { FormRow } from '@/routes/admin/types';

/** Query key of the forms list. */
export const FORMS_KEY = ['emforms', 'forms'] as const;

/** Reads every form. */
export function useForms(): UseQueryResult<FormRow[]> {
  return useQuery({ queryKey: FORMS_KEY, queryFn: listForms, staleTime: 15_000 });
}
