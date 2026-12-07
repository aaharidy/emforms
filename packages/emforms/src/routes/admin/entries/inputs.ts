/**
 * Entries Route Inputs
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { formId } from '../forms/inputs';

/** Entry doc id. */
const entryId = z.string().regex(/^ent_[A-Za-z0-9]{10,40}$/, 'Unknown entry id.');

/** Inbox folder. */
export const folder = z.enum(['inbox', 'spam', 'trash']);

/** One folder. */
export type Folder = z.infer<typeof folder>;

/** ISO timestamp. */
const iso = z.iso.datetime();

/** `entries/list` and `entries/export-page`. */
export const listInput = z.object({
  formId,
  folder,
  from: iso.optional(),
  to: iso.optional(),
  cursor: z.string().max(500).optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

/** `entries/counts` (a date range; counts come from daily counters). */
export const countsInput = z.object({ formId, from: iso, to: iso });

/** `entries/get`. */
export const getInput = z.object({ id: entryId, markRead: z.boolean().default(false) });

/** `entries/source-get`: a row id of an add-on inbox source (`<prefix>_…`; never `ent_`). */
export const sourceGetInput = z.object({
  id: z.string().regex(/^(?!ent_)[a-z]{2,8}_[A-Za-z0-9]{10,40}$/, 'Unknown row id.'),
});

/** `entries/file`: one stored file of an entry, by its store key. */
export const fileInput = z.object({ id: entryId, key: z.string().min(1).max(500) });

/** Status and star actions. */
export const updateAction = z.enum(['read', 'unread', 'star', 'unstar', 'spam', 'not_spam', 'trash', 'restore']);

/** One update action. */
export type UpdateAction = z.infer<typeof updateAction>;

/** `entries/update` (max 20 per call; the admin sends bigger selections in batches). */
export const updateInput = z.object({
  ids: z.array(entryId).min(1).max(20),
  action: updateAction,
  notify: z.boolean().default(false),
});

/** `entries/delete`. */
export const deleteInput = z.object({ ids: z.array(entryId).min(1).max(100) });

/** `entries/empty`. */
export const emptyInput = z.object({ formId, folder: z.enum(['spam', 'trash']) });
