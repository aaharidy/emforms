/**
 * Import Errors
 *
 * Stable codes the import page branches on. Messages hold form names only, never answers.
 */

/**
 * Internal Dependencies
 */
import { DomainError, type DomainStatus } from '@/engine/errors';

/** Stable import codes. */
export type ImportErrorCode = 'IMPORT_INVALID' | 'IMPORT_CONFLICT' | 'IMPORT_FORM_FIRST' | 'IMPORT_UNREADABLE';

/** One import failure. */
export class ImportError extends DomainError {
  /** Builds the error. */
  constructor(
    readonly code: ImportErrorCode,
    message: string,
    readonly status: DomainStatus = 400,
  ) {
    super(message);
  }
}
