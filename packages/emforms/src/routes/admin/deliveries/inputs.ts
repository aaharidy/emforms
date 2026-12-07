/**
 * Deliveries Route Inputs
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { formId } from '../forms/inputs';

/** ISO timestamp. */
const iso = z.iso.datetime();

/** Target state filter. */
export const targetState = z.enum(['pending', 'done', 'failed', 'dead']);

/** `deliveries/list`: a `runAt` window (`from` required: every scan is bounded). */
export const listInput = z.object({
  formId: formId.optional(),
  integration: z
    .string()
    .regex(/^[a-z0-9-]+\/[a-z0-9_-]+$/, 'Unknown integration id.')
    .optional(),
  state: targetState.optional(),
  from: iso,
  to: iso.optional(),
  cursor: iso.optional(),
  limit: z.number().int().min(1).max(100).default(50),
  /** Also count rows per state tab for the same form, integration and period (first page only). */
  counts: z.boolean().optional(),
});

/** Validated list input. */
export type DeliveryListInput = z.infer<typeof listInput>;

/** One target to retry. */
const retryItem = z.object({
  entryId: z.string().regex(/^ent_[A-Za-z0-9]{10,40}$/, 'Unknown entry id.'),
  targetId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'Unknown target id.'),
});

/** Targets per retry call (keeps the request inside the Workers Free query and subrequest budget). */
export const RETRY_BATCH = 10;

/** `deliveries/retry` (max 10 targets per call; the admin sends bigger selections in batches). */
export const retryInput = z.object({ items: z.array(retryItem).min(1).max(RETRY_BATCH) });

/** Validated retry input. */
export type DeliveryRetryInput = z.infer<typeof retryInput>;
