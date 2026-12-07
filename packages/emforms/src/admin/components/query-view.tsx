/**
 * Query View
 *
 * One place for the loading, error and permission states of a query.
 */

/**
 * External Dependencies
 */
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement, ReactNode } from 'react';

/**
 * Internal Dependencies
 */
import { ErrorState } from './error-state';
import { SkeletonRows } from './skeleton-rows';

/**
 * Query View Props
 */
export interface QueryViewProps<T> {
  /**
   * The query.
   */
  query: UseQueryResult<T>;

  /**
   * Placeholder while loading.
   * @default <SkeletonRows />
   */
  loading?: ReactNode;

  /**
   * Renders the data.
   */
  children: (data: T) => ReactNode;
}

/** Shows the right state for the query. */
export function QueryView<T>({ query, loading, children }: QueryViewProps<T>): ReactElement {
  if (query.isPending) return <>{loading ?? <SkeletonRows />}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}

export default QueryView;
