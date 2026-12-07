/**
 * core/statement
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { bodySchema, shortTextSchema } from '../zod/primitives';

/** Settings of a statement block (text only, no answer). */
export interface StatementSettings {
  /** Body text (inline markup + recall tokens). */
  body: string;
  /** Conversational "continue" button label. */
  buttonLabel?: string;
}

/** A statement has no answer. */
export type StatementValue = never;

/** Zod schema of `core/statement` settings. */
export const statementSettingsSchema = z.strictObject({
  body: bodySchema,
  buttonLabel: shortTextSchema.exactOptional(),
});

/** Settings of a new statement. */
export const STATEMENT_DEFAULTS: StatementSettings = { body: '' };
