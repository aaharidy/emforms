/**
 * Route Calls
 *
 * Fresh token on first interaction (§6.2), the idempotency key and JSON posts.
 */

/**
 * Internal Dependencies
 */
import { REQUEST_HEADER, type TokenReply, unwrapReply } from '../shared/protocol';
import type { FormState } from './types';

/** POSTs JSON to one of our routes; returns status and parsed body (null when not JSON). */
export async function postJson<T>(
  state: FormState,
  route: string,
  body: unknown,
): Promise<{ status: number; data: T | null }> {
  const res = await fetch(`${state.cfg.api}/${route}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', 'content-type': 'application/json', [REQUEST_HEADER]: '1' },
    body: JSON.stringify(body),
  });
  const data = unwrapReply<T>(await res.json().catch(() => null));
  return { status: res.status, data };
}

/** Starts the fresh-token request once; falls back to the SSR token when it fails. */
export function ensureToken(state: FormState): Promise<string> {
  if (state.opts.preview) return Promise.resolve(state.token);
  state.tokenReq ??= postJson<TokenReply>(state, 'token', { form: state.cfg.form, rev: state.cfg.rev })
    .then(({ data }) => {
      if (data?.token) state.token = data.token;
      return state.token;
    })
    .catch(() => state.token);
  return state.tokenReq;
}

/** The form instance's idempotency key: a random UUID v4 made on first use, kept in memory. */
export function idemKey(state: FormState): string {
  if (state.idem) return state.idem;
  // `crypto.randomUUID` needs a secure context
  if (typeof crypto.randomUUID === 'function') {
    state.idem = crypto.randomUUID();
    return state.idem;
  }
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  state.idem = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return state.idem;
}
