/**
 * Settings Routes
 *
 * `settings/get`, `settings/save`, `settings/test-email` (ADMIN only). Engine keys (Turnstile, spam and rate limits)
 * are read and written through `ctx.settings`; the rest is the admin KV doc.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginContext, PluginRoute } from 'emdash';

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { STATE_KEY } from '@emforms/schema';
import { PLUGIN_VERSION } from '@/plugin/meta';
import { readCoreSettings, resetSettingsCache } from '@/plugin/settings';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { ConflictError, EncryptionKeyMissingError } from '@/routes/admin/shared/errors';
import { type AdminSettings, SETTINGS_KEY, settingsSchema, TURNSTILE_SECRET_KEY } from '@/routes/admin/shared/settings';
import type { SettingsResponse } from '@/routes/admin/types';

/** Last 4 characters of a secret, or null. */
export function secretHint(secret: string | null): string | null {
  return secret ? secret.slice(-4) : null;
}

/** Input of `settings/save`: the whole settings doc, plus an optional new secret (null clears it). */
export const saveInput = z.object({
  settings: settingsSchema,
  turnstileSecret: z.string().trim().max(200).nullable().optional(),
});

/** Input of `settings/test-email`. */
export const testEmailInput = z.object({ to: z.email() });

/** Overlays the engine's settings on the admin doc. DB: 0-1 (cached 60 s). */
export async function withEngineSettings(
  ctx: PluginContext,
  doc: AdminSettings,
): Promise<{ settings: AdminSettings; secret: string | null }> {
  const core = await readCoreSettings(ctx);
  return {
    settings: {
      ...doc,
      spam: {
        ...doc.spam,
        turnstileSiteKey: core.turnstileSiteKey ?? '',
        spamPerDay: core.spamPerDay,
        spamRetentionDays: core.spamRetentionDays,
        submitsPerHour: core.submitsPerHour,
      },
      files: { ...doc.files, uploadMiBPerDay: core.uploadMiBPerDay },
      email: { ...doc.email, replyTo: core.replyTo ?? doc.email.replyTo },
    },
    secret: core.turnstileSecret,
  };
}

/** Writes the engine keys to `ctx.settings`. DB: 6. */
async function saveEngineSettings(ctx: PluginContext, s: AdminSettings): Promise<void> {
  if (s.spam.turnstileSiteKey) await ctx.settings.set('turnstileSiteKey', s.spam.turnstileSiteKey);
  else await ctx.settings.delete('turnstileSiteKey');
  await ctx.settings.set('spamPerDay', s.spam.spamPerDay);
  await ctx.settings.set('spamRetentionDays', s.spam.spamRetentionDays);
  await ctx.settings.set('submitsPerHour', s.spam.submitsPerHour);
  await ctx.settings.set('uploadMiBPerDay', s.files.uploadMiBPerDay);
  if (s.email.replyTo) await ctx.settings.set('replyTo', s.email.replyTo);
  else await ctx.settings.delete('replyTo');
}

/** Stores the Turnstile secret encrypted; a site without an encryption key gets a clear error. DB: 1. */
async function storeSecret(ctx: PluginContext, secret: string): Promise<void> {
  try {
    await ctx.settings.set(TURNSTILE_SECRET_KEY, secret);
  } catch (error) {
    if (error instanceof Error && error.name === 'PluginSettingEncryptionError') {
      throw new EncryptionKeyMissingError(
        'Set EMDASH_ENCRYPTION_KEY on the site to store secret keys, then save again.',
      );
    }
    throw error;
  }
}

/** Builds the settings routes with the plugin file driver. */
export function settingsRoutes(filesDriver: string | null): Record<string, PluginRoute> {
  const get = defineAdminRoute({
    method: 'GET',
    input: z.object({}),
    action: 'settings.manage',
    manage: true,
    /** Reads settings, the secret hint and system facts. DB: 2-3. */
    run: async ({ settings, ctx }): Promise<SettingsResponse> => {
      const merged = await withEngineSettings(ctx, settings);
      const lastTick = await ctx.kv.get<string>(STATE_KEY.lastTick);
      return {
        settings: merged.settings,
        turnstileSecretHint: secretHint(merged.secret),
        system: { emailProvider: Boolean(ctx.email), filesDriver, lastTick, version: PLUGIN_VERSION },
      };
    },
  });
  const save = defineAdminRoute({
    method: 'POST',
    input: saveInput,
    action: 'settings.manage',
    manage: true,
    /** Writes the doc and the engine keys; the secret is write-only. DB: 8-9. */
    run: async ({ input, ctx }) => {
      await ctx.kv.set(SETTINGS_KEY, input.settings);
      await saveEngineSettings(ctx, input.settings);
      if (input.turnstileSecret === null) await ctx.settings.delete(TURNSTILE_SECRET_KEY);
      else if (input.turnstileSecret) await storeSecret(ctx, input.turnstileSecret);
      resetSettingsCache();
      const { secret } = await withEngineSettings(ctx, input.settings);
      return { saved: true, turnstileSecretHint: secretHint(secret) };
    },
  });
  const testEmail = defineAdminRoute({
    method: 'POST',
    input: testEmailInput,
    action: 'settings.manage',
    manage: true,
    /** Sends one plain test email. */
    run: async ({ input, ctx, settings }) => {
      if (!ctx.email) throw new ConflictError('No email provider is set up, so no email can be sent.');
      await ctx.email.send({
        to: input.to,
        subject: 'emforms test email',
        text: 'This is a test from your forms settings. Notifications will arrive like this one.',
        ...(settings.email.replyTo ? { replyTo: settings.email.replyTo } : {}),
      });
      return { sent: true };
    },
  });
  return { 'settings/get': get, 'settings/save': save, 'settings/test-email': testEmail } as Record<
    string,
    PluginRoute
  >;
}
