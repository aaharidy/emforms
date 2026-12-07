/**
 * Integration Catalog
 *
 * Core integrations first, then each active add-on's (an add-on cannot replace a core id). Invalid modules are
 * skipped, never fatal. `summarize()` gives the admin a JSON view without functions or secrets.
 */

/**
 * Internal Dependencies
 */
import {
  type AddonDefinition,
  type AuthFieldView,
  checkIntegration,
  type FieldMapperDef,
  type IntegrationDef,
  type IntegrationSummary,
} from '@emforms/sdk';
import { CORE_INTEGRATIONS } from '@/integrations/builtins';

/** One registered integration and its owner. */
export interface CatalogEntry {
  /** Definition. */
  def: IntegrationDef;
  /** Owning add-on; null for core. */
  addon: AddonDefinition | null;
}

/** Integrations and mappers of one site. */
export interface Catalog {
  /** By integration id. */
  byId: Map<string, CatalogEntry>;
  /** Mapping providers with their add-on. */
  mappers: Array<{ mapper: FieldMapperDef; addon: AddonDefinition }>;
  /** Ids skipped as invalid, with reasons. */
  skipped: Array<{ id: string; issues: string[] }>;
}

/** Builds the catalog from the core modules and the active add-ons. */
export function buildCatalog(addons: AddonDefinition[], core: IntegrationDef[] = CORE_INTEGRATIONS): Catalog {
  const byId = new Map<string, CatalogEntry>();
  const skipped: Catalog['skipped'] = [];
  /** Adds one module when valid and new. */
  const add = (def: IntegrationDef, addon: AddonDefinition | null) => {
    const issues = checkIntegration(def);
    if (byId.has(def.id)) issues.push('id already registered');
    if (issues.length) skipped.push({ id: def.id, issues });
    else byId.set(def.id, { def, addon });
  };
  for (const def of core) add(def, null);
  for (const addon of addons) for (const def of addon.integrations ?? []) add(def, addon);
  const mappers = addons.flatMap((addon) => (addon.fieldMappers ?? []).map((mapper) => ({ mapper, addon })));
  return { byId, mappers, skipped };
}

/** Connect-form inputs of an integration. */
function authFields(def: IntegrationDef): AuthFieldView[] {
  const a = def.auth;
  if (a.type === 'url') return [{ key: 'url', kind: 'secret', ...copy(a.field) }];
  if (a.type !== 'apiKey') return [];
  return Object.entries(a.fields).map(([key, f]) => ({ key, kind: f.kind, ...copy(f) }));
}

/** Copies the display parts of a field definition (drops `kind`). */
function copy(f: { label: string; help?: string; helpUrl?: string; placeholder?: string; options?: unknown }) {
  return {
    label: f.label,
    ...(f.help ? { help: f.help } : {}),
    ...(f.helpUrl ? { helpUrl: f.helpUrl } : {}),
    ...(f.placeholder ? { placeholder: f.placeholder } : {}),
    ...(Array.isArray(f.options) ? { options: f.options as AuthFieldView['options'] & object } : {}),
  };
}

/** JSON view of one entry for the admin. */
export function summarize(entry: CatalogEntry): IntegrationSummary {
  const { def, addon } = entry;
  return {
    id: def.id,
    label: def.label,
    icon: def.icon,
    category: def.category,
    summary: def.summary ?? null,
    auth: def.auth.type,
    fields: authFields(def),
    signing:
      def.auth.type === 'url' && def.auth.signing
        ? { label: def.auth.signing.label, help: def.auth.signing.help ?? null }
        : null,
    setup: def.setup ?? null,
    actions: Object.entries(def.actions).map(([value, a]) => ({ value, label: a.label })),
    pickers: Object.keys(def.resources ?? {}),
    targetFields: typeof def.targetFields === 'function',
    source: addon?.id ?? 'core',
  };
}
