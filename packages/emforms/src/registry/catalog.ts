/**
 * Template and Theme Catalog
 *
 * Core templates plus every active add-on's templates and themes. Items with a `feature` are checked with the
 * add-on's `gate()` (on/off + licence) before they are listed as usable or applied (apiVersion 1.1).
 */

/**
 * Internal Dependencies
 */
import { CORE_TEMPLATES, type FormTemplate, type TemplateCategory } from '@emforms/schema';
import type { AddonDefinition, GateResult, LegacyTemplateDef, TemplateDef, ThemeDef } from '@emforms/sdk';
import { buildAddonContext, type RouteCtx } from './context';
import { isAddonEnabled } from './state';

/** One catalog item. */
export interface CatalogItem<T> {
  /** The template or theme. */
  item: T;
  /** `core` or the add-on id. */
  source: string;
  /** Add-on name for the picker badge; absent for core items. */
  sourceLabel?: string;
  /** False when its add-on is off or its feature is not licensed (`off`); `read-only` keeps it usable for reads. */
  available: boolean;
  /** Gate answer (`on` for items without a feature). */
  gate: GateResult;
}

/** True for the 1.0 template shape. */
function isLegacy(t: TemplateDef | LegacyTemplateDef): t is LegacyTemplateDef {
  return 'label' in t && !('title' in t);
}

/** Maps a 1.0 template to the 1.1 shape (`event` → `events`, default settings left to the caller). */
export function toTemplateDef(t: TemplateDef | LegacyTemplateDef, defaults: FormTemplate['settings']): TemplateDef {
  if (!isLegacy(t)) return t;
  const category: TemplateCategory = t.category === 'event' ? 'events' : t.category;
  const slug =
    t.id
      .split('/')
      .pop()
      ?.replace(/[^a-z0-9-]/g, '-') || 'form';
  return {
    id: t.id as FormTemplate['id'],
    title: t.label,
    description: t.description,
    category,
    suggested: { title: t.label, slug },
    definition: t.definition,
    settings: structuredClone(defaults),
    ...(t.feature ? { feature: t.feature } : {}),
  };
}

/** Name an add-on's items are badged with: its `label`, else its id with a capital first letter. */
export function addonLabel(def: AddonDefinition): string {
  return def.label?.trim() || def.id.charAt(0).toUpperCase() + def.id.slice(1);
}

/** Gate answer for one add-on item. DB: 0-1 (on/off) + the add-on's gate. */
async function gateOf(def: AddonDefinition, feature: string | undefined, ctx: RouteCtx): Promise<GateResult> {
  if (!(await isAddonEnabled(ctx.kv, def.id))) return 'off';
  if (!feature || !def.gate) return 'on';
  return def.gate(feature, buildAddonContext(ctx, def));
}

/** Lists templates: core first, then add-ons in plugin order. */
export async function listTemplates(
  addons: AddonDefinition[],
  ctx: RouteCtx,
  defaults: FormTemplate['settings'],
): Promise<Array<CatalogItem<TemplateDef>>> {
  const out: Array<CatalogItem<TemplateDef>> = CORE_TEMPLATES.map((t) => ({
    item: t,
    source: 'core',
    available: true,
    gate: 'on',
  }));
  for (const def of addons) {
    for (const raw of def.templates ?? []) {
      const item = toTemplateDef(raw, defaults);
      const gate = await gateOf(def, item.feature, ctx);
      out.push({ item, source: def.id, sourceLabel: addonLabel(def), available: gate !== 'off', gate });
    }
  }
  return out;
}

/** Lists add-on themes (core themes ship as CSS in `@emforms/render`). */
export async function listThemes(addons: AddonDefinition[], ctx: RouteCtx): Promise<Array<CatalogItem<ThemeDef>>> {
  const out: Array<CatalogItem<ThemeDef>> = [];
  for (const def of addons) {
    for (const item of def.themes ?? []) {
      const gate = await gateOf(def, item.feature, ctx);
      out.push({ item, source: def.id, sourceLabel: addonLabel(def), available: gate !== 'off', gate });
    }
  }
  return out;
}

/** True when a new form may start from this template, or a form may switch to this theme now (needs `on`). */
export function canApply(entry: CatalogItem<unknown>): boolean {
  return entry.gate === 'on';
}
