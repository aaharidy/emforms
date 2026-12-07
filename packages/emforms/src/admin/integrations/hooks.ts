/**
 * Integrations Query Hooks
 *
 * TanStack Query keys `["emforms", "integrations", …]`. Secrets never enter a query cache: create/update answers
 * carry only views, and the one-time signing secret lives in component state until the dialog closes.
 */

/**
 * External Dependencies
 */
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/**
 * Internal Dependencies
 */
import { listCatalog, listConnections, vaultStatus } from './api';

/** Query keys. */
export const INT_KEYS = {
  catalog: ['emforms', 'integrations', 'catalog'] as const,
  connections: ['emforms', 'integrations', 'connections'] as const,
  vault: ['emforms', 'integrations', 'vault'] as const,
};

/** Registered integrations (rarely change). */
export function useCatalog() {
  return useQuery({ queryKey: INT_KEYS.catalog, queryFn: listCatalog, staleTime: 5 * 60_000 });
}

/** Saved connections. */
export function useConnections(enabled = true) {
  return useQuery({ queryKey: INT_KEYS.connections, queryFn: listConnections, enabled });
}

/** Vault health (403 for editors: no retry). */
export function useVault(enabled = true) {
  return useQuery({ queryKey: INT_KEYS.vault, queryFn: vaultStatus, enabled, retry: false });
}

/** Refetches connections and vault after a change. */
export function useRefreshIntegrations(): () => Promise<void> {
  const qc = useQueryClient();
  return useCallback(() => refreshIntegrations(qc), [qc]);
}

/** Invalidates the integration queries. */
export async function refreshIntegrations(qc: QueryClient): Promise<void> {
  await Promise.all([
    qc.invalidateQueries({ queryKey: INT_KEYS.connections }),
    qc.invalidateQueries({ queryKey: INT_KEYS.vault }),
  ]);
}
