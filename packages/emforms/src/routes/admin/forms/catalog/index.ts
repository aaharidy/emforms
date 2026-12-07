/**
 * Catalog Barrel
 *
 * Templates and themes from core plus every compatible add-on, each with its gate state (the registry helpers).
 */

/**
 * Internal Dependencies
 */
import { CORE_TEMPLATES, defaultFormSettings } from '@emforms/schema';
import { type AddonDefinition, isApiCompatible, listAddons, type TemplateDef } from '@emforms/sdk';
import { CORE_THEMES } from '@/builtins/themes';
import { type CatalogItem, canApply, listTemplates, listThemes, type RouteCtx } from '@/registry';
import type {
  CatalogFlags,
  CatalogResponse,
  CatalogTemplate,
  CatalogTheme,
  TemplateSummary,
} from '@/routes/admin/types';
import { TemplateUnavailableError, ThemeUnavailableError } from '@/routes/admin/shared/errors';

export { CORE_THEMES } from '@/builtins/themes';

/** Flags of a core item. */
const CORE_FLAGS: CatalogFlags = { source: 'core', available: true, gate: 'on', canApply: true };

/** Add-ons that passed the apiVersion check (off ones stay listed as unavailable). */
export function compatibleAddons(): AddonDefinition[] {
  return listAddons().filter((a) => isApiCompatible(a.apiVersion));
}

/** Picker shape of a template. */
export function toSummary(tpl: TemplateDef): TemplateSummary {
  return {
    id: tpl.id,
    label: tpl.title,
    description: tpl.description,
    category: tpl.category,
    suggestedTitle: tpl.suggested.title,
    definition: tpl.definition,
    settings: tpl.settings,
  };
}

/** The flags of one registry catalog entry. */
function flagsOf(entry: CatalogItem<unknown>): CatalogFlags {
  return {
    source: entry.source,
    ...(entry.sourceLabel ? { sourceLabel: entry.sourceLabel } : {}),
    available: entry.available,
    gate: entry.gate,
    canApply: canApply(entry),
  };
}

/** The 4 core templates in picker shape (no gate). */
export function coreTemplates(): CatalogTemplate[] {
  return CORE_TEMPLATES.map((tpl) => ({ ...toSummary(tpl), ...CORE_FLAGS }));
}

/** Every template with its gate state. DB: 0-1 per add-on + its gate. */
export async function catalogTemplates(
  ctx: RouteCtx,
  addons: AddonDefinition[] = compatibleAddons(),
): Promise<CatalogTemplate[]> {
  const items = await listTemplates(addons, ctx, defaultFormSettings());
  return items.map((entry) => ({ ...toSummary(entry.item), ...flagsOf(entry) }));
}

/** Every theme with its gate state: core first, then add-ons. DB: 0-1 per add-on + its gate. */
export async function catalogThemes(
  ctx: RouteCtx,
  addons: AddonDefinition[] = compatibleAddons(),
): Promise<CatalogTheme[]> {
  const fromAddons = await listThemes(addons, ctx);
  return [
    ...CORE_THEMES.map((th) => ({ ...th, ...CORE_FLAGS })),
    ...fromAddons.map((entry) => ({ ...entry.item, ...flagsOf(entry) })),
  ];
}

/** The `forms/catalog` reply. */
export async function buildCatalog(ctx: RouteCtx): Promise<CatalogResponse> {
  const addons = compatibleAddons();
  const [templates, themes] = await Promise.all([catalogTemplates(ctx, addons), catalogThemes(ctx, addons)]);
  return { templates, themes };
}

/** Throws `TEMPLATE_UNAVAILABLE` when a new form may not start from this template. */
export function assertTemplateUsable(tpl: CatalogTemplate): void {
  if (tpl.canApply) return;
  throw new TemplateUnavailableError(
    'This template needs its add-on to be on with an active licence. Turn it on in Settings → Add-ons or renew its licence.',
    { id: tpl.id, source: tpl.source, gate: tpl.gate },
  );
}

/** Throws `THEME_UNAVAILABLE` when a form may not switch to this theme (unknown ids are left alone). */
export async function assertThemeUsable(ctx: RouteCtx, id: string): Promise<void> {
  if (CORE_THEMES.some((th) => th.id === id)) return;
  const theme = (await catalogThemes(ctx)).find((th) => th.id === id);
  if (!theme || theme.canApply) return;
  throw new ThemeUnavailableError(
    'This theme needs its add-on to be on with an active licence. Turn it on in Settings → Add-ons, renew its licence or pick another theme.',
    { id: theme.id, source: theme.source, gate: theme.gate },
  );
}
