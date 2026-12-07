/**
 * Engine Ports from the EmDash ctx
 *
 * The only place that turns `ctx` into `EngineDeps`: repository (metered), key ring, mailer, http, files, settings
 * (cached 60 s per isolate), add-on runners. Routes and cron call `enginePorts(ctx)` once per request.
 */

/**
 * EmDash / Astro Dependencies
 */
import { after, type PluginContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { getAddon, listAddons } from '@emforms/sdk';
import type { EngineConfig, EngineDeps, RequestInfo } from '@/engine/deps';
import { deliveryPlanFor } from '@/engine/outbox/budget';
import type { Mailer } from '@/engine/ports';
import { getFileStore } from '@/files';
import type { ResolvedEmformsOptions } from '@/options';
import { integrationRunnerFor } from '@/integrations';
import { boundAddon, createAnswerValidators, createHookRunner, type RouteCtx } from '@/registry';
import { formRenderer } from '@/render-adapter';
import { createKeyRing } from '@/security';
import { createMeter, createRepository, createSecretStore, type QueryMeter } from '@/storage';
import { readCoreSettings } from './settings';

/** Ports of one request plus its query meter. */
export interface RequestPorts {
  /** Engine dependencies. */
  deps: EngineDeps;
  /** Plugin queries made so far. */
  meter: QueryMeter;
}

/** Route ctx fields we read besides `PluginContext`. */
type CtxLike = PluginContext & {
  requestMeta?: { ip: string | null; userAgent: string | null; geo: { country: string | null } | null };
};

/** Builds the mailer over `ctx.email`. */
function mailerOf(ctx: PluginContext): Mailer {
  const email = ctx.email;
  return {
    available: Boolean(email),
    /** Sends one message. */
    async send(m) {
      if (!email) throw new Error('NO_EMAIL_PROVIDER');
      await email.send({
        to: m.to,
        subject: m.subject,
        text: m.text,
        ...(m.html ? { html: m.html } : {}),
        ...(m.replyTo ? { replyTo: m.replyTo } : {}),
      });
    },
  };
}

/** Request facts (IP only for hashing; never stored). */
export function requestInfo(ctx: CtxLike): RequestInfo {
  return {
    ip: ctx.requestMeta?.ip ?? null,
    userAgent: ctx.requestMeta?.userAgent ?? null,
    country: ctx.requestMeta?.geo?.country ?? null,
  };
}

/** Active add-ons: the copies merged at boot (same as their routes), else the registry's. */
function activeAddons(ids: string[]) {
  return ids.map((id) => boundAddon(id) ?? getAddon(id)).filter((a) => a !== undefined);
}

/** Builds the engine deps for one request or cron run. */
export async function enginePorts(
  ctx: PluginContext,
  options: ResolvedEmformsOptions,
  activeIds?: string[],
): Promise<RequestPorts> {
  const meter = createMeter();
  const settings = await readCoreSettings(ctx, meter);
  const config: EngineConfig = {
    deliveryPlan: deliveryPlanFor(options.workersPlan, globalThis.navigator?.userAgent),
    submitsPerHour: settings.submitsPerHour,
    spamPerDay: settings.spamPerDay,
    spamRetentionDays: settings.spamRetentionDays,
    uploadBytesPerDay: settings.uploadMiBPerDay * 1_048_576,
    eventsPerMinute: options.eventsPerMinute,
    turnstileSecret: settings.turnstileSecret,
    turnstileSiteKey: settings.turnstileSiteKey,
    siteName: ctx.site?.name || 'your site',
    replyTo: settings.replyTo,
    adminUrl: ctx.url('/_emdash/admin/plugins/emforms/entries'),
  };
  const addons = activeIds ? activeAddons(activeIds) : listAddons();
  const routeCtx = ctx as RouteCtx;
  const deps: EngineDeps = {
    repo: createRepository(ctx, meter),
    keys: createKeyRing(createSecretStore(ctx, meter)),
    clock: { now: () => Date.now() },
    log: {
      info: (m, d) => ctx.log.info(m, d),
      warn: (m, d) => ctx.log.warn(m, d),
      error: (m, d) => ctx.log.error(m, d),
    },
    files: await getFileStore(options.files),
    mailer: mailerOf(ctx),
    http: ctx.http ?? null,
    defer: (task) => after(task),
    config,
    hooks: createHookRunner(addons, routeCtx),
    validators: createAnswerValidators(addons),
    integrations: integrationRunnerFor(ctx, addons, meter),
    renderer: formRenderer,
  };
  return { deps, meter };
}
