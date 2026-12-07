/**
 * Admin Test Harness
 *
 * Renders with a fresh QueryClient and answers plugin routes from a map (no network).
 */

/**
 * External Dependencies
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';

/** A route answer: data, or `{ status, error }` for a failure. */
export type RouteAnswer = unknown | { __status: number; error: { code: string; message: string; details?: unknown } };

/** Route handlers by route name (`forms/list`). */
export type Routes = Record<string, (body: unknown, url: URL) => RouteAnswer>;

/** Calls made, by route name. */
export interface Calls {
  /** Route names in order with their bodies. */
  list: Array<{ route: string; body: unknown }>;
}

/** Mocks `fetch` for `/_emdash/api/plugins/emforms/*`. */
export function mockRoutes(routes: Routes): Calls {
  const calls: Calls = { list: [] };
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const route = url.pathname.replace('/_emdash/api/plugins/emforms/', '');
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.list.push({ route, body });
    const handler = routes[route];
    if (!handler)
      return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: `no mock for ${route}` } }), {
        status: 404,
      });
    const out = handler(body, url) as { __status?: number; error?: unknown };
    if (out && typeof out === 'object' && '__status' in out) {
      return new Response(JSON.stringify({ error: out.error }), { status: out.__status ?? 500 });
    }
    return new Response(JSON.stringify({ data: out }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return calls;
}

/** Renders inside a QueryClientProvider (no retries). */
export function renderAdmin(ui: ReactElement, path = '/_emdash/admin/plugins/emforms'): RenderResult {
  window.history.replaceState(null, '', path);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

/** Capabilities of an admin. */
export const ADMIN_ME = {
  role: 50,
  caps: { editForms: true, viewEntries: true, exportEntries: true, deleteEntries: true, manageSettings: true },
};

/** Capabilities of an editor when entries are admin-only. */
export const EDITOR_ME = {
  role: 40,
  caps: { editForms: true, viewEntries: false, exportEntries: false, deleteEntries: false, manageSettings: false },
};
