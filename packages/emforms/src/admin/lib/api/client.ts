/**
 * API Client Core
 *
 * `apiFetch` adds `X-EmDash-Request: 1` (private routes need it). Errors keep their stable `code` and `details`.
 */

/**
 * EmDash / Astro Dependencies
 */
import { apiFetch } from 'emdash/plugin-utils';

/** Base path of our plugin routes. */
export const BASE = '/_emdash/api/plugins/emforms';

/** One field-level problem from a 422. */
export interface ApiPathError {
  /** JSON path, e.g. `logic.0.when.right`. */
  path: string;
  /** Stable code. */
  code: string;
  /** Safe message. */
  message: string;
}

/** A failed route call with the server's stable code. */
export class ApiError extends Error {
  /** Stable code (`FORBIDDEN_ROLE`, `VALIDATION_FAILED`...). */
  readonly code: string;
  /** HTTP status. */
  readonly status: number;
  /** Path errors of a 422. */
  readonly errors: ApiPathError[];

  /** Creates the error from the parsed body. */
  constructor(code: string, message: string, status: number, errors: ApiPathError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.errors = errors;
  }
}

/** Reads `{ error: { code, message, details } }` from a failed response. */
async function toError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string; details?: { errors?: ApiPathError[] } };
  };
  const e = body.error ?? {};
  const code = e.code ?? (res.status === 403 ? 'FORBIDDEN' : 'REQUEST_FAILED');
  const message = e.message ?? 'The server did not answer. Check your connection and try again.';
  return new ApiError(code, message, res.status, e.details?.errors ?? []);
}

/** Unwraps the `{ data }` envelope or throws an `ApiError`. */
async function unwrap<T>(res: Response): Promise<T> {
  if (!res.ok) throw await toError(res);
  const body = (await res.json()) as { data: T };
  return body.data;
}

/** GETs one private route. */
export async function get<T>(route: string, query: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams(query).toString();
  return unwrap<T>(await apiFetch(`${BASE}/${route}${qs ? `?${qs}` : ''}`));
}

/** POSTs JSON to one private route (`init` adds options such as `keepalive`). */
export async function post<T>(route: string, body: unknown, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(`${BASE}/${route}`, {
    ...init,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return unwrap<T>(res);
}

/** POSTs JSON to a raw route and returns the body as a Blob (file downloads). */
export async function postBlob(route: string, body: unknown): Promise<Blob> {
  const res = await apiFetch(`${BASE}/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await toError(res);
  return res.blob();
}

/** True when the error is a role refusal (hide the feature, do not retry). */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 403 || error.code === 'FORBIDDEN_ROLE');
}
