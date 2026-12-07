/**
 * Add-on Definition (defineAddon, ARCHITECTURE §9.2)
 */

/**
 * Internal Dependencies
 */
import type { AddonContext } from './context';
import type { FieldTypeDef } from './field';
import type { AddonHooks } from './hooks';
import type { InboxSourceDef } from './inbox';
import type { FieldMapperDef, IntegrationDef } from './integration';
import type { AddonCollectionSpec, AddonCron, AddonMcpTool, AddonRoute, AddonSettingField } from './routes';
import type { LegacyTemplateDef, PaymentProviderDef, TemplateDef, ThemeDef } from './theme';

/** Gate answer for one feature call: `read-only` lets reads run and blocks writes. */
export type GateResult = 'on' | 'read-only' | 'off';

/** Pattern for add-on ids. */
export const ADDON_ID_PATTERN = /^[a-z][a-z0-9]{1,15}$/;

/**
 * What an add-on declares through `defineAddon()`.
 *
 * Routes, collections and settings are fixed at import time; `configure()` may change runtime behaviour only.
 */
export interface AddonDefinition {
  /** Add-on id: `[a-z][a-z0-9]{1,15}`, e.g. `pro`, `mailchimp`. */
  id: string;
  /** Add-on package version. */
  version: string;
  /** Short name shown next to the themes and templates it adds (e.g. `Pro`); defaults to the id, capitalised. */
  label?: string;
  /** Semver range of the add-on API it needs, e.g. `^1`. */
  apiVersion: string;
  /** Hosts merged into core `allowedHosts`. */
  hosts?: string[];
  /** Collections, stored as `<id>_<name>`. */
  storage?: Record<string, AddonCollectionSpec>;
  /** Settings, stored as `<id>.<key>`. */
  settings?: Record<string, AddonSettingField>;
  /** Routes, mounted as `<id>/<name>`. */
  // biome-ignore lint/suspicious/noExplicitAny: each route keeps its own input type
  routes?: Record<string, AddonRoute<any>>;
  /** Cron tasks, scheduled as `<id>__<name>`. */
  cron?: Record<string, AddonCron>;
  /** Field types. */
  // biome-ignore lint/suspicious/noExplicitAny: each field keeps its own settings and value types
  fields?: FieldTypeDef<any, any>[];
  /** Integrations. */
  integrations?: IntegrationDef[];
  /** Mapping + conditions providers (Pro). */
  fieldMappers?: FieldMapperDef[];
  /** Payment providers (v1.1). */
  paymentProviders?: PaymentProviderDef[];
  /** Themes. */
  themes?: ThemeDef[];
  /** Templates (`TemplateDef`; the 1.0 `LegacyTemplateDef` shape is still accepted). */
  templates?: Array<TemplateDef | LegacyTemplateDef>;
  /** Hooks. */
  hooks?: AddonHooks;
  /** Rows the add-on adds to the core inbox, by source name (SDK 1.1). */
  inboxSources?: Record<string, InboxSourceDef>;
  /** MCP tools, shown as `emforms__<id>_<name>`. */
  mcpTools?: Record<string, AddonMcpTool>;
  /** KV values written once when the add-on is first seen (`addon:<id>:<key>`). */
  kvSeeds?: Record<string, unknown>;
  /** Receives the add-on plugin's JSON options (may run after the core's `createPlugin`). */
  configure?(options: unknown): void;
  /** Licence/feature gate (Pro: signed entitlement check). */
  gate?(feature: string, c: AddonContext): Promise<GateResult>;
}

/** A server render chunk (an Astro component) the core `FormEmbed` renders for an add-on. */
export interface AddonRenderChunk {
  /** `<addonId>:<name>`, e.g. `pro:runtime`. */
  id: string;
  /** The Astro component (opaque to the SDK). */
  component: unknown;
}
