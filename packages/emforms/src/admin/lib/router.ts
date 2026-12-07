/**
 * Admin Router Helpers
 *
 * Thin layer over the EmDash admin router: reactive `?query` params and links to our plugin pages.
 */

/**
 * EmDash / Astro Dependencies
 */
import { useNavigate, useParams } from '@emdash-cms/admin';

/**
 * External Dependencies
 */
import { useCallback, useMemo } from 'react';

/**
 * Internal Dependencies
 */
import { type QueryPatch, readSearch, toRouterSearch } from './search';

export { plainParam, type QueryPatch, readSearch, toRouterSearch } from './search';

/** Admin base path of the EmDash router. */
export const ADMIN_BASE = '/_emdash/admin';

/** Our plugin pages under the admin. */
export const PLUGIN_PATH = '/plugins/emforms';

/** Our page paths. */
export type PagePath = '/' | '/edit' | '/entries' | '/analytics' | '/settings' | '/integrations' | '/import';

/** Full href of one of our pages, for real links (middle-click, copy link). */
export function pageHref(path: PagePath, query: QueryPatch = {}): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
  const qs = params.toString();
  return `${ADMIN_BASE}${PLUGIN_PATH}${path === '/' ? '' : path}${qs ? `?${qs}` : ''}`;
}

/** Reads `location.search`; re-renders on every router navigation. */
export function useSearchParams(): URLSearchParams {
  // The selector runs on each router update, so a changed query string re-renders the page.
  const search = useParams({ strict: false, select: () => window.location.search } as never) as unknown as string;
  return useMemo(() => readSearch(typeof search === 'string' ? search : window.location.search), [search]);
}

/** Navigates to one of our pages. */
export function useGoTo(): (path: PagePath, query?: QueryPatch, opts?: { replace?: boolean }) => void {
  const navigate = useNavigate();
  return useCallback(
    (path, query = {}, opts = {}) => {
      const search = toRouterSearch(query);
      void navigate({
        to: `${PLUGIN_PATH}${path === '/' ? '' : path}`,
        search,
        replace: opts.replace ?? false,
      } as never);
    },
    [navigate],
  );
}

/** Merges params into the current query (replace, so filters do not flood history). */
export function useUpdateQuery(path: PagePath): (patch: QueryPatch, opts?: { push?: boolean }) => void {
  const goTo = useGoTo();
  return useCallback(
    (patch, opts = {}) => {
      const current = Object.fromEntries(readSearch(window.location.search));
      goTo(path, { ...current, ...patch }, { replace: !opts.push });
    },
    [goTo, path],
  );
}
