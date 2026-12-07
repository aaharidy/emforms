/**
 * Admin Route Errors
 *
 * Admin-only domain errors; mapping uses the engine's `routes/errors.ts`.
 */

/**
 * Internal Dependencies
 */
import { DomainError } from '@/engine';
import { failRoute, toRouteError } from '@/routes/errors';

export { toRouteError };

/** One field-level problem, by JSON path. */
export interface PathError {
  /** Path in the input, e.g. `draft.fields.3.id`. */
  path: string;
  /** Stable code, e.g. `ID_INVALID`. */
  code: string;
  /** Safe message that says how to fix it. */
  message: string;
}

/** Input is valid JSON but breaks a rule (422, `details.errors`). */
export class AdminValidationError extends DomainError {
  readonly code = 'VALIDATION_FAILED';
  readonly status = 422;

  /** Creates the error with a list of path errors. */
  constructor(message: string, errors: PathError[]) {
    super(message, { errors });
  }
}

/** An add-on's `settings.validate` hook refused the settings (422, paths from the input root, e.g. `settings.ext.pro`). */
export class InvalidSettingsError extends DomainError {
  readonly code = 'INVALID_SETTINGS';
  readonly status = 422;

  /** Creates the error with a list of path errors. */
  constructor(message: string, errors: PathError[]) {
    super(message, { errors });
  }
}

/** The record was changed by someone else (409). */
export class ConflictError extends DomainError {
  readonly code = 'DRAFT_CONFLICT';
  readonly status = 409;
}

/** The slug is used by another form (409). */
export class SlugTakenError extends DomainError {
  readonly code = 'SLUG_TAKEN';
  readonly status = 409;
}

/** Secrets cannot be stored: the site has no `EMDASH_ENCRYPTION_KEY` (409). */
export class EncryptionKeyMissingError extends DomainError {
  readonly code = 'ENCRYPTION_KEY_MISSING';
  readonly status = 409;
}

/** The template's add-on is off or its gate is not `on` (403). */
export class TemplateUnavailableError extends DomainError {
  readonly code = 'TEMPLATE_UNAVAILABLE';
  readonly status = 403;
}

/** The theme's add-on is off or its gate is not `on`, and the form tried to switch to it (403). */
export class ThemeUnavailableError extends DomainError {
  readonly code = 'THEME_UNAVAILABLE';
  readonly status = 403;
}

/** An entry or revision is missing (404). */
export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';
  readonly status = 404;
}

/** Runs a handler and maps thrown errors through the engine mapper (unexpected ones are logged with ids only). */
export async function mapErrors<T>(run: () => Promise<T>, log?: { error(m: string, d?: unknown): void }): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (log) failRoute(log, 'admin', error);
    throw toRouteError(error);
  }
}
