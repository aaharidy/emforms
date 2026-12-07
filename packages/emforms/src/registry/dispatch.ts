/**
 * Add-on Route Dispatcher
 *
 * Every add-on route: the form token for `token: 'required'` routes, then `runAddon` (on/off check, then the
 * add-on's `gate(feature)`). Add-on errors with `{ code, status }` become `PluginRouteError`. Never call a handler directly.
 */

/**
 * EmDash / Astro Dependencies
 */
import { PluginRouteError } from 'emdash';

/**
 * Internal Dependencies
 */
import { TOKEN_MAX_AGE_MS } from '@emforms/schema';
import type { AddonDefinition, AddonFormToken, AddonRoute } from '@emforms/sdk';
import { toRouteError } from '@/routes/errors';
import { createKeyRing, verifyToken } from '@/security';
import { createSecretStore } from '@/storage';
import { accessFor } from './access';
import type { RouteCtx } from './context';
import { runAddon } from './run';

/** Maps an add-on error to a route error; anything unexpected becomes `INTERNAL` 500 (logged with ids only). */
export function addonRouteError(def: AddonDefinition, error: unknown, ctx: RouteCtx): PluginRouteError {
  const mapped = toRouteError(error);
  if (mapped !== error && mapped.code === 'INTERNAL') {
    ctx.log.error('add-on route failed', { addonId: def.id, name: error instanceof Error ? error.name : 'unknown' });
  }
  return mapped;
}

/** Verifies the body's form token (same HMAC and age as `submit`). DB: 0 when the key is cached, else 1. */
export async function verifyRouteToken(ctx: RouteCtx, now: number = Date.now()): Promise<AddonFormToken> {
  const raw = (ctx.input as { token?: unknown } | undefined)?.token;
  const token = typeof raw === 'string' ? await verifyToken(createKeyRing(createSecretStore(ctx)), raw) : null;
  if (!token || now - token.issuedAt > TOKEN_MAX_AGE_MS || token.issuedAt - now > 60_000) {
    throw new PluginRouteError('TOKEN_INVALID', 'The form token is missing, forged or too old', 403);
  }
  return { formId: token.formId, rev: token.rev, issuedAt: token.issuedAt };
}

/** Runs one add-on route after the on/off, token and licence gates. DB: 0-1 + token 0-1 + access 0-1 + handler. */
export async function runAddonRoute(def: AddonDefinition, route: AddonRoute, ctx: RouteCtx): Promise<unknown> {
  let run: Awaited<ReturnType<typeof runAddon<unknown>>>;
  try {
    const token = route.token === 'required' ? await verifyRouteToken(ctx) : undefined;
    const access = await accessFor(ctx);
    run = await runAddon(def, route.feature, route.writes === true, ctx, (c) => route.handler(c), token, access);
  } catch (error) {
    throw addonRouteError(def, error, ctx);
  }
  if (run.ran) return run.value;
  if (run.code === 'ADDON_DISABLED')
    throw new PluginRouteError('ADDON_DISABLED', `Add-on ${def.id} is turned off`, 404, run.details);
  throw new PluginRouteError('PRO_REQUIRED', `Feature ${route.feature ?? ''} is not available`, 403, run.details);
}
