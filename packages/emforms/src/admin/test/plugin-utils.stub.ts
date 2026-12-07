/**
 * `emdash/plugin-utils` Test Stub
 */

/** Calls the global (mocked) fetch with the EmDash header. */
export function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-EmDash-Request', '1');
  return fetch(input, { ...init, headers });
}
