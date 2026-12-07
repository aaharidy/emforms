/**
 * Core Settings
 *
 * Declared for EmDash's auto settings page (secrets encrypted with `EMDASH_ENCRYPTION_KEY`). Read with one `list()`
 * and cached 60 s per isolate.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginContext, SettingField } from 'emdash';

/**
 * Internal Dependencies
 */
import { metered, type QueryMeter } from '@/storage';

/** Core settings schema (merged with add-on settings in `define.ts`). */
export const CORE_SETTINGS: Record<string, SettingField> = {
  turnstileSiteKey: {
    type: 'string',
    label: 'Turnstile site key',
    description: 'Public key from the Cloudflare dashboard.',
  },
  turnstileSecret: { type: 'secret', label: 'Turnstile secret key', description: 'Stored encrypted.' },
  spamPerDay: { type: 'number', label: 'Spam kept per form per day', default: 200, min: 0, max: 10_000 },
  spamRetentionDays: { type: 'number', label: 'Days to keep spam and trash', default: 30, min: 1, max: 365 },
  submitsPerHour: {
    type: 'number',
    label: 'Sends per visitor network per form per hour',
    default: 30,
    min: 1,
    max: 10_000,
  },
  uploadMiBPerDay: { type: 'number', label: 'Upload limit per form per day (MiB)', default: 256, min: 1, max: 100_000 },
  replyTo: {
    type: 'string',
    label: 'Reply-to address of autoresponder emails',
    description: 'Replies to the confirmation email go here.',
  },
};

/** Resolved core settings. */
export interface CoreSettings {
  /** Turnstile site key or null. */
  turnstileSiteKey: string | null;
  /** Turnstile secret or null. */
  turnstileSecret: string | null;
  /** Spam cap per form per day. */
  spamPerDay: number;
  /** Spam / trash life in days. */
  spamRetentionDays: number;
  /** Per-IP submits per form per hour. */
  submitsPerHour: number;
  /** Upload MiB per form per day. */
  uploadMiBPerDay: number;
  /** Reply-to of autoresponder emails, or null. */
  replyTo: string | null;
}

/** Cache life. */
const TTL_MS = 60_000;

/** Per-isolate cache. */
let cached: { at: number; value: CoreSettings } | null = null;

/** Clears the cache (tests, settings saves in this isolate). */
export function resetSettingsCache(): void {
  cached = null;
}

/** A positive number setting with its default. */
function num(raw: Map<string, unknown>, key: keyof CoreSettings): number {
  const field = CORE_SETTINGS[key] as { default?: number; min?: number; max?: number };
  const v = Number(raw.get(key));
  if (!Number.isFinite(v)) return field.default ?? 0;
  return Math.min(Math.max(v, field.min ?? 0), field.max ?? Number.MAX_SAFE_INTEGER);
}

/** A text setting or null. */
function text(raw: Map<string, unknown>, key: string): string | null {
  const v = raw.get(key);
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Reads the core settings. DB: 0 cached, else 1. */
export async function readCoreSettings(ctx: PluginContext, meter?: QueryMeter): Promise<CoreSettings> {
  const now = Date.now();
  if (cached && now - cached.at < TTL_MS) return cached.value;
  let rows: Array<{ key: string; value: unknown }> = [];
  try {
    rows = await metered(ctx.settings, meter).list('');
  } catch {
    ctx.log.warn('settings read failed', { code: 'SETTINGS' });
  }
  const raw = new Map(rows.map((r) => [r.key, r.value]));
  const value: CoreSettings = {
    turnstileSiteKey: text(raw, 'turnstileSiteKey'),
    turnstileSecret: text(raw, 'turnstileSecret'),
    spamPerDay: num(raw, 'spamPerDay'),
    spamRetentionDays: num(raw, 'spamRetentionDays'),
    submitsPerHour: num(raw, 'submitsPerHour'),
    uploadMiBPerDay: num(raw, 'uploadMiBPerDay'),
    replyTo: text(raw, 'replyTo'),
  };
  cached = { at: now, value };
  return value;
}
