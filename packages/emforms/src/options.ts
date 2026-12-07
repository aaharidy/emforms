/**
 * Plugin Options
 *
 * JSON only: EmDash passes options through `JSON.stringify` before `createPlugin()`. Never functions or classes.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/** Private file store choice. Without one, file fields are disabled. */
export const filesOptionsSchema = z.discriminatedUnion('driver', [
  z.object({ driver: z.literal('r2'), binding: z.string().min(1) }),
  z.object({ driver: z.literal('local'), dir: z.string().min(1) }),
  z.object({ driver: z.literal('media') }),
]);

/** Options of `emforms(options)` in `astro.config.mjs`. */
export const emformsOptionsSchema = z.object({
  files: filesOptionsSchema.optional(),
  workersPlan: z.enum(['free', 'paid']).default('free'),
  /** Beacons per form per minute per isolate before events are sampled. */
  eventsPerMinute: z.number().int().min(10).max(100_000).default(600),
});

/** File store choice. */
export type FilesOptions = z.infer<typeof filesOptionsSchema>;

/** Options as written by the site owner. */
export type EmformsOptions = z.input<typeof emformsOptionsSchema>;

/** Options after validation (defaults applied). */
export type ResolvedEmformsOptions = z.output<typeof emformsOptionsSchema>;

/** Validates options once; throws a readable error on bad options. */
export function parseOptions(raw: unknown): ResolvedEmformsOptions {
  const result = emformsOptionsSchema.safeParse(raw ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`emforms: invalid options at "${issue?.path.join('.') ?? ''}": ${issue?.message ?? 'unknown'}`);
  }
  return result.data;
}
