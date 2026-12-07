/**
 * core/page_break
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { shortTextSchema } from '../zod/primitives';

/** Settings of a page break (classic mode groups fields between breaks). */
export interface PageBreakSettings {
  /** Optional page title. */
  title?: string;
}

/** A page break has no answer. */
export type PageBreakValue = never;

/** Zod schema of `core/page_break` settings. */
export const pageBreakSettingsSchema = z.strictObject({ title: shortTextSchema.exactOptional() });

/** Settings of a new page break. */
export const PAGE_BREAK_DEFAULTS: PageBreakSettings = {};
