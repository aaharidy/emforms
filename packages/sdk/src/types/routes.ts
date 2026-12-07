/**
 * Add-on Route, Cron, Setting and MCP Types
 */

/**
 * External Dependencies
 */
import type { ZodType } from 'zod';

/**
 * Internal Dependencies
 */
import type { AddonContext } from './context';

/** EmDash route permissions: `plugins:read` = EDITOR and up, `plugins:manage` = ADMIN only. */
export type AddonPermission = 'plugins:read' | 'plugins:manage';

/** Request body mode (EmDash `PluginRouteRequest.body`). */
export type AddonBodyMode = 'none' | 'json' | 'text' | 'bytes' | 'form-data';

/** One add-on route; mounted on the core as `<addonId>/<name>`. */
export interface AddonRoute<TInput = unknown> {
  /** Public route (no auth). Must set `request.maxBytes`. */
  public?: boolean;
  /** Permission for private routes (default `plugins:manage`). */
  permission?: AddonPermission;
  /** Allowed methods. */
  methods?: Array<'GET' | 'POST'>;
  /** Body parsing and declared headers. */
  request?: { body: AddonBodyMode; maxBytes?: number; headers?: string[] };
  /** `json` (default) or `raw` (303 redirects, downloads). */
  response?: 'json' | 'raw';
  /** Zod schema of the input. */
  input?: ZodType<TInput>;
  /** Feature id checked by the add-on's `gate()`. */
  feature?: string;
  /** True when the route writes (blocked when the gate says `read-only`). */
  writes?: boolean;
  /**
   * `required`: the core verifies the form token in the JSON body field `token` (same HMAC and 24 h age as
   * `submit`) before the handler runs and sets `c.token`; a bad or old token answers `403 TOKEN_INVALID`. apiVersion 1.1.
   */
  token?: 'required';
  /** Handler; runs with the core's context through `runAddon()`. */
  handler(c: AddonContext<TInput>): Promise<unknown>;
}

/** One cron task; scheduled under the core as `<addonId>__<name>` (only `[A-Za-z0-9_-]`). */
export interface AddonCron {
  /** Cron expression or `@daily` style alias. */
  schedule: string;
  /** Feature id checked by `gate()`. */
  feature?: string;
  /** Idempotent, ≤ 100 rows per run on Workers Free, under 20 s. */
  run(c: AddonContext): Promise<void>;
}

/** Settings field merged into core settings as `<addonId>.<key>`. */
export interface AddonSettingField {
  /** EmDash setting type (`secret` is encrypted with `EMDASH_ENCRYPTION_KEY`). */
  type: 'string' | 'secret' | 'boolean' | 'number';
  /** Label in the auto settings page. */
  label: string;
  /** Help text. */
  description?: string;
  /** Default value. */
  default?: string | number | boolean;
}

/** One MCP tool; must point to a private JSON POST add-on route. Shown as `emforms__<addonId>_<name>`. */
export interface AddonMcpTool {
  /** What the tool does, for agents. */
  description: string;
  /** Add-on route name (without the `<addonId>/` prefix). */
  route: string;
  /** Zod input with `.describe()` on every field. */
  input: ZodType;
  /** Destructive hint. */
  destructive?: boolean;
}

/** Storage collection declared by an add-on; stored as `<addonId>_<name>` under the core id. */
export interface AddonCollectionSpec {
  /** Declared indexes; core + all add-ons share a budget of 5. */
  indexes: Array<string | string[]>;
  /** Unique indexes (count against the same budget). */
  uniqueIndexes?: string[];
}
