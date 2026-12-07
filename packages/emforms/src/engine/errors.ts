/**
 * Domain Errors
 *
 * Every expected failure is a `DomainError` with a stable code; `routes/errors.ts` maps it to `PluginRouteError`.
 */

/** Stable v1 error codes (BACKEND_STANDARDS "Error Handling"). Integration modules add `<ID>_<WHAT>` codes. */
export const ERROR_CODES = [
  'FORM_NOT_FOUND',
  'FORM_CLOSED',
  'FORM_FULL',
  'VALIDATION_FAILED',
  'SPAM_REJECTED',
  'RATE_LIMITED',
  'ENTRY_TOO_LARGE',
  'TOO_MANY_ANSWERS',
  'FILE_NAME_INVALID',
  'TOKEN_INVALID',
  'TOKEN_EXPIRED',
  'FILE_TOO_LARGE',
  'FILE_TYPE_REFUSED',
  'FILES_DISABLED',
  'FORBIDDEN_ROLE',
  'PRO_REQUIRED',
  'LICENCE_INVALID',
  'LICENCE_SITES_FULL',
  'LICENCE_EXPIRED',
  'ADDON_API_MISMATCH',
  'ADDON_DISABLED',
  'CONNECTION_INVALID',
  'INTEGRATION_FAILED',
  'VAULT_UNAVAILABLE',
  'TURNSTILE_FAILED',
  'UPLOAD_QUOTA_EXCEEDED',
  'INVALID_REQUEST',
] as const;

/** One core error code. */
export type ErrorCode = (typeof ERROR_CODES)[number];

/** HTTP status a domain error maps to. */
export type DomainStatus = 400 | 403 | 404 | 409 | 410 | 413 | 415 | 422 | 429;

/** Base for every expected failure in the engine. Messages carry no personal data. */
export abstract class DomainError extends Error {
  /** Stable code clients branch on. */
  abstract readonly code: ErrorCode | (string & {});
  /** HTTP status. */
  abstract readonly status: DomainStatus;

  /** Creates the error with an optional safe details payload. */
  constructor(
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** The form does not exist or is not published. */
export class FormNotFoundError extends DomainError {
  readonly code = 'FORM_NOT_FOUND';
  readonly status = 404;
}

/** The add-on is turned off. */
export class AddonDisabledError extends DomainError {
  readonly code = 'ADDON_DISABLED';
  readonly status = 404;
}

/** The caller's role may not do this. */
export class ForbiddenRoleError extends DomainError {
  readonly code = 'FORBIDDEN_ROLE';
  readonly status = 403;
}

/** The form is closed or outside its schedule. */
export class FormClosedError extends DomainError {
  readonly code = 'FORM_CLOSED';
  readonly status = 409;
}

/** The body could not be read as a submit, upload or beacon. */
export class InvalidRequestError extends DomainError {
  readonly code = 'INVALID_REQUEST';
  readonly status = 400;
}

/** The token signature is wrong (forged or for another site). */
export class TokenInvalidError extends DomainError {
  readonly code = 'TOKEN_INVALID';
  readonly status = 403;
}

/** Too many requests from one network or for one form. */
export class RateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly status = 429;
}

/** The file is over the field or request limit. */
export class FileTooLargeError extends DomainError {
  readonly code = 'FILE_TOO_LARGE';
  readonly status = 413;
}

/** The file type is not allowed (active types are always refused). */
export class FileTypeRefusedError extends DomainError {
  readonly code = 'FILE_TYPE_REFUSED';
  readonly status = 415;
}

/** No private file store is configured. */
export class FilesDisabledError extends DomainError {
  readonly code = 'FILES_DISABLED';
  readonly status = 409;
}

/** The form's daily upload byte cap is reached. */
export class UploadQuotaError extends DomainError {
  readonly code = 'UPLOAD_QUOTA_EXCEEDED';
  readonly status = 429;
}
