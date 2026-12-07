/**
 * runAddon (ARCHITECTURE §9.2 gate)
 *
 * Every add-on call (route, hook, cron task, integration, field check) passes here: on/off copy first, then the
 * add-on's own `gate(feature)`. `read-only` lets reads run and blocks writes.
 */

/**
 * Internal Dependencies
 */
import type { AddonAccess, AddonContext, AddonDefinition, AddonFormToken, GateBlockDetails } from '@emforms/sdk';
import { buildAddonContext, type RouteCtx } from './context';
import { isAddonEnabled } from './state';

/** Why an add-on call did not run. */
export type AddonBlock = 'ADDON_DISABLED' | 'PRO_REQUIRED';

/** What blocked a call (the SDK's `GateBlockDetails`): add-on, feature and the gate answer. */
export type AddonBlockDetails = GateBlockDetails;

/** Result of a gated call. */
export type AddonRun<T> = { ran: true; value: T } | { ran: false; code: AddonBlock; details?: AddonBlockDetails };

/**
 * Runs `fn` for one add-on after the two checks. DB: 0–1 (enabled copy cached 60 s) + the add-on's gate.
 * Without a `feature` only the on/off check runs (hooks: the add-on gates its own features inside).
 */
export async function runAddon<T>(
  def: AddonDefinition,
  feature: string | undefined,
  writes: boolean,
  ctx: RouteCtx,
  fn: (c: AddonContext) => Promise<T> | T,
  token?: AddonFormToken,
  access?: AddonAccess,
): Promise<AddonRun<T>> {
  if (!(await isAddonEnabled(ctx.kv, def.id))) {
    return { ran: false, code: 'ADDON_DISABLED', details: { addonId: def.id } };
  }
  const c = buildAddonContext(ctx, def, token, access);
  if (def.gate && feature) {
    const gate = await def.gate(feature, c);
    if (gate === 'off' || (gate === 'read-only' && writes)) {
      return { ran: false, code: 'PRO_REQUIRED', details: { addonId: def.id, feature, gate } };
    }
  }
  return { ran: true, value: await fn(c) };
}
