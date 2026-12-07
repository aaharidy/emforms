/**
 * Private Route Calls for Integration Tests
 *
 * Calls a private plugin route as a signed-in user (EmDash role levels: EDITOR 40, ADMIN 50).
 */

/**
 * EmDash / Astro Dependencies
 */
import { dispatchPluginApiRequest, waitForDeferredTasks } from 'emdash/internal/plugin-test-runtime';

/**
 * Internal Dependencies
 */
import { ORIGIN, type TestSite } from './harness';

/** Test users. */
export const USERS = {
  admin: {
    id: 'usr_admin',
    email: 'admin@example.test',
    name: 'Ada Admin',
    role: 50,
    createdAt: '2026-01-01T00:00:00Z',
  },
  admin2: {
    id: 'usr_admin2',
    email: 'second@example.test',
    name: 'Sol Second',
    role: 50,
    createdAt: '2026-01-01T00:00:00Z',
  },
  editor: {
    id: 'usr_editor',
    email: 'editor@example.test',
    name: 'Eli Editor',
    role: 40,
    createdAt: '2026-01-01T00:00:00Z',
  },
} as const;

/** Parsed route answer. */
export interface CallResult<T> {
  /** HTTP status. */
  status: number;
  /** `data` of a 2xx answer. */
  data: T;
  /** `error` of a failed answer. */
  error: { code: string; message: string } | undefined;
}

/** Calls a private route (GET without body, POST with JSON). */
export async function privateCall<T = Record<string, unknown>>(
  site: TestSite,
  path: string,
  body?: unknown,
  user: keyof typeof USERS = 'admin',
): Promise<CallResult<T>> {
  const res = await dispatchPluginApiRequest({
    runtime: site.runtime,
    pluginId: 'emforms',
    path,
    user: USERS[user],
    request: new Request(`${ORIGIN}/_emdash/api/plugins/emforms/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'x-emdash-request': '1', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  });
  await waitForDeferredTasks();
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code: string; message: string } };
  return { status: res.status, data: json.data as T, error: json.error };
}
