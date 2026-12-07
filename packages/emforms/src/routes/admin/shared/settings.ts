/**
 * Plugin Settings Model
 *
 * Admin defaults in core KV `state:settings` (one JSON doc). Keys the engine reads (Turnstile, spam and rate limits)
 * live in `ctx.settings` (`plugin/settings.ts`); the settings routes read and write both.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { DEFAULT_MIN_FILL_MS } from '@emforms/schema';

/** KV key of the settings doc. */
export const SETTINGS_KEY = 'state:settings';

/** Encrypted setting key of the Turnstile secret (declared `secret` in `settingsSchema`). */
export const TURNSTILE_SECRET_KEY = 'turnstileSecret';

/** Settings schema (every key has a default, so old docs stay valid). */
export const settingsSchema = z.object({
  general: z
    .object({
      entriesRole: z.enum(['editor', 'admin']).default('editor'),
      defaultMode: z.enum(['classic', 'conversational']).default('classic'),
    })
    .prefault({}),
  email: z
    .object({
      replyTo: z.union([z.literal(''), z.email()]).default(''),
    })
    .prefault({}),
  spam: z
    .object({
      honeypot: z.boolean().default(true),
      minFillMs: z.number().int().min(0).max(60_000).default(DEFAULT_MIN_FILL_MS),
      turnstileSiteKey: z.string().max(200).default(''),
      spamRetentionDays: z.number().int().min(1).max(365).default(30),
      spamPerDay: z.number().int().min(0).max(10_000).default(200),
      submitsPerHour: z.number().int().min(1).max(10_000).default(30),
    })
    .prefault({}),
  files: z
    .object({
      maxFileMiB: z.number().int().min(1).max(8).default(8),
      uploadMiBPerDay: z.number().int().min(1).max(100_000).default(256),
      retentionDays: z.number().int().min(1).max(3650).nullable().default(null),
    })
    .prefault({}),
  privacy: z
    .object({
      storeCountry: z.boolean().default(true),
      storeDevice: z.boolean().default(true),
    })
    .prefault({}),
});

/** Site-wide settings. */
export type AdminSettings = z.output<typeof settingsSchema>;

/** Minimal KV reader. */
interface KvReader {
  /** Reads a key. */
  get<T>(key: string): Promise<T | null>;
}

/** Reads the settings doc with defaults filled in. DB: 1. */
export async function loadSettings(kv: KvReader): Promise<AdminSettings> {
  const raw = await kv.get<unknown>(SETTINGS_KEY);
  const parsed = settingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : settingsSchema.parse({});
}
