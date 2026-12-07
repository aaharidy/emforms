/**
 * Inbox Sources (`defineAddon({ inboxSources })`)
 *
 * Finds the sources of the active add-ons and runs them through `runAddon` as reads. A source that is gated off,
 * turned off or throws adds no rows: the core inbox never breaks because of an add-on.
 */

/**
 * Internal Dependencies
 */
import type {
  AddonContext,
  AddonDefinition,
  InboxFolder,
  InboxSourceDef,
  InboxSourceDetail,
  InboxSourcePage,
  InboxSourceQuery,
} from '@emforms/sdk';
import type { RouteCtx } from './context';
import { accessFor } from './access';
import { runAddon } from './run';

/** Row id prefix a source may use (`ent_` is the core's). */
const PREFIX = /^[a-z]{2,8}_$/;

/** Max rows kept from one source page. */
const MAX_ROWS = 100;

/** One active source. */
export interface ActiveInboxSource {
  /** `<addonId>/<name>`. */
  id: string;
  /** Owning add-on. */
  addon: AddonDefinition;
  /** Definition. */
  def: InboxSourceDef;
}

/** Sources of these add-ons that add rows to `folder` (bad prefixes are skipped). */
export function inboxSourcesFor(addons: readonly AddonDefinition[], folder: InboxFolder): ActiveInboxSource[] {
  const out: ActiveInboxSource[] = [];
  for (const addon of addons) {
    for (const [name, def] of Object.entries(addon.inboxSources ?? {})) {
      if (!PREFIX.test(def.idPrefix) || def.idPrefix === 'ent_') continue;
      if (!(def.folders ?? ['inbox']).includes(folder)) continue;
      out.push({ id: `${addon.id}/${name}`, addon, def });
    }
  }
  return out;
}

/** The source that owns a row id, if any. */
export function inboxSourceOf(addons: readonly AddonDefinition[], rowId: string): ActiveInboxSource | undefined {
  const all = (['inbox', 'spam', 'trash'] as const).flatMap((f) => inboxSourcesFor(addons, f));
  return all.find((s) => rowId.startsWith(s.def.idPrefix));
}

/** Reads one page of a source; empty when gated, off or failing. DB: 0–1 (gate) + the source's query. */
export async function readInboxSource(
  ctx: RouteCtx,
  source: ActiveInboxSource,
  query: InboxSourceQuery,
): Promise<InboxSourcePage> {
  try {
    const list = (c: AddonContext) => source.def.list(c, query);
    const run = await runAddon(source.addon, source.def.feature, false, ctx, list, undefined, await accessFor(ctx));
    if (!run.ran) return { items: [], hasMore: false };
    const items = (run.value.items ?? [])
      .filter((r) => typeof r?.id === 'string' && r.id.startsWith(source.def.idPrefix) && typeof r.at === 'string')
      .slice(0, Math.min(MAX_ROWS, query.limit));
    return { items, hasMore: run.value.hasMore === true };
  } catch (error) {
    ctx.log.warn('inbox source failed', {
      addonId: source.addon.id,
      name: error instanceof Error ? error.name : 'unknown',
    });
    return { items: [], hasMore: false };
  }
}

/** Reads one source row for the drawer; null when gone, gated or failing. DB: 0–1 + the source's read. */
export async function getInboxSourceRow(
  ctx: RouteCtx,
  source: ActiveInboxSource,
  id: string,
): Promise<InboxSourceDetail | null> {
  const get = source.def.get?.bind(source.def);
  if (!get) return null;
  try {
    const run = await runAddon(
      source.addon,
      source.def.feature,
      false,
      ctx,
      (c) => get(c, id),
      undefined,
      await accessFor(ctx),
    );
    return run.ran && run.value?.id === id ? run.value : null;
  } catch {
    ctx.log.warn('inbox source get failed', { addonId: source.addon.id });
    return null;
  }
}
