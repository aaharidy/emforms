/**
 * Add-on Errors (apiVersion 1.1)
 *
 * An add-on throws `{ code, status, message, details? }` (this class, or any error of the same shape) and the core
 * maps it to `PluginRouteError(code, message, status)`. Add-ons never import `emdash` in feature code.
 */

/** Statuses an add-on error may carry. */
export type AddonErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 500 | 501 | 503;

/** Stable code pattern (`UPPER_SNAKE`). */
const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;

/** An expected add-on failure with a stable code; the message is safe to show and holds no personal data. */
export class AddonError extends Error {
  /** Creates the error. */
  constructor(
    readonly code: string,
    message: string,
    readonly status: AddonErrorStatus = 400,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AddonError';
  }
}

/** Duck-typed shape the core accepts from add-ons. */
export interface AddonErrorLike {
  /** Stable `UPPER_SNAKE` code. */
  code: string;
  /** HTTP status 400-599. */
  status: number;
  /** Safe message. */
  message: string;
  /** Safe details (422: `{ errors: [...] }`). */
  details?: Record<string, unknown>;
}

/** True for an `AddonError` or any error with a stable `code` and a 4xx/5xx `status`. */
export function isAddonError(error: unknown): error is AddonErrorLike {
  if (!(error instanceof Error)) return false;
  const e = error as Error & { code?: unknown; status?: unknown };
  return (
    typeof e.code === 'string' &&
    CODE_PATTERN.test(e.code) &&
    typeof e.status === 'number' &&
    Number.isInteger(e.status) &&
    e.status >= 400 &&
    e.status <= 599
  );
}
