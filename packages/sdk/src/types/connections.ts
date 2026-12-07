/**
 * Integration Admin Views (JSON shapes of the core `integrations/*` routes)
 *
 * Shared by the core admin, Pro and third-party admin parts. Never holds a secret value.
 */

/**
 * Internal Dependencies
 */
import type { ConnectionStatus, DeliveryError, FieldMap } from '@emforms/schema';
import type { IntegrationDef, IntegrationSetup, Option, TargetField, VerifyResult } from './integration';

/** One input of a connect form, built from an integration's `auth`. */
export interface AuthFieldView {
  /** Key in `secrets` or `config`. */
  key: string;
  /** Secret (vault, write-only) or plain config. */
  kind: 'secret' | 'config';
  /** Label. */
  label: string;
  /** Help text. */
  help?: string;
  /** Provider page that shows the value. */
  helpUrl?: string;
  /** Input hint. */
  placeholder?: string;
  /** Fixed choices. */
  options?: Option[];
}

/** JSON-safe description of a registered integration (no functions). */
export interface IntegrationSummary {
  /** Integration id. */
  id: string;
  /** Label. */
  label: string;
  /** Icon name. */
  icon: string;
  /** Catalog group. */
  category: IntegrationDef['category'];
  /** One catalog line. */
  summary: string | null;
  /** Auth type. */
  auth: IntegrationDef['auth']['type'];
  /** Inputs of the connect form. */
  fields: AuthFieldView[];
  /** Label of the generated signing secret, when the core makes one. */
  signing: { label: string; help: string | null } | null;
  /** Setup guide. */
  setup: IntegrationSetup | null;
  /** Actions (id + label). */
  actions: Option[];
  /** Picker names for `integrations/resources` (e.g. `lists`), SDK 1.1. */
  pickers: string[];
  /** True when `integrations/target-fields` can list provider fields (SDK 1.1). */
  targetFields: boolean;
  /** Registered by the core or by an add-on. */
  source: 'core' | (string & {});
}

/** One connection as the admin sees it (secrets only as last-4 hints, and only for admins). */
export interface ConnectionView {
  /** Connection id. */
  id: string;
  /** Integration id. */
  integration: string;
  /** Admin label. */
  label: string;
  /** Account label from `verify()`. */
  account: string | null;
  /** Health. */
  status: ConnectionStatus;
  /** Last 4 characters of each secret (admins only; empty for editors). */
  secretHints: Record<string, string>;
  /** Non-secret config. */
  config: Record<string, string>;
  /** Last verify or test send. */
  lastTestAt: string | null;
  /** Last error. */
  lastError: DeliveryError | null;
  /** Forms that send to it. */
  usedBy: Array<{ id: string; title: string }>;
  /** Created at. */
  createdAt: string;
}

/** Health of the vault key (D40). */
export type VaultState = 'ok' | 'healed' | 'reconnect' | 'unavailable' | 'empty';

/** Vault status for the Integrations page. */
export interface VaultStatusView {
  /** Overall state. */
  state: VaultState;
  /** Stable code when unavailable (`VAULT_SITE_KEY_CHANGED`…). */
  code: string | null;
  /** Current key id. */
  kid: number | null;
  /** Short fingerprint of the key. */
  fingerprint: string | null;
  /** Backup copy matches the key. */
  backupMatches: boolean;
  /** When the key was created or last rotated. */
  keyCreatedAt: string | null;
  /** When the key was restored from its backup (one-time notice). */
  healedAt: string | null;
  /** Connections in total. */
  connections: number;
  /** Connections that need their secret entered again. */
  needsReconnect: number;
  /** A rotation that has not finished. */
  rotation: { nextKid: number; done: number; total: number } | null;
}

/** Answer of one rotate step. */
export interface RotateStepView {
  /** Connections re-encrypted so far. */
  done: number;
  /** Connections in total. */
  total: number;
  /** All done and the new key is live. */
  finished: boolean;
  /** Key id in use after this step. */
  kid: number;
}

/** Answer of `integrations/connections/create`. */
export type CreateConnectionView =
  | {
      /** Saved. */
      ok: true;
      /** The saved connection. */
      connection: ConnectionView;
      /** Generated secrets, shown once (e.g. `{ signingSecret: "whsec_…" }`). */
      generated: Record<string, string>;
    }
  | {
      /** Not saved: the check failed. */
      ok: false;
      /** Stable code. */
      code: string;
      /** Safe message for the field. */
      message: string;
      /** Field key the problem is about, when known. */
      field: string | null;
      /** Which add-on gate blocked it (`PRO_REQUIRED`, `ADDON_DISABLED`; SDK 1.1). */
      details?: GateBlockDetails;
    };

/** Answer of verify and test-send routes. */
export type CheckView =
  | { ok: true; account?: string; ref?: string; status?: number; ms?: number }
  | { ok: false; code: string; message: string; retry?: boolean; status?: number };

/** Verify result passed through to the admin. */
export type VerifyView = VerifyResult;

/** What blocked an add-on call: on `PRO_REQUIRED` errors and failure views (SDK 1.1). */
export interface GateBlockDetails {
  /** Add-on id, e.g. `pro`. */
  addonId: string;
  /** Feature asked for, e.g. `integration:pro/mailchimp`. */
  feature?: string;
  /** Gate answer: `off` = not licensed, `read-only` = a write on a lapsed licence. Absent when the add-on is off. */
  gate?: 'off' | 'read-only';
}

/** A picker or target-field call that could not run (SDK 1.1). */
export interface PickerFailure {
  /** Not loaded. */
  ok: false;
  /** Stable code (`<ID>_AUTH_FAILED` = reconnect needed). */
  code: string;
  /** Safe message. */
  message: string;
  /** Which add-on gate blocked it, for `PRO_REQUIRED` / `ADDON_DISABLED`. */
  details?: GateBlockDetails;
}

/** Answer of `integrations/resources` (SDK 1.1). */
export type ResourceListView =
  | {
      /** Loaded. */
      ok: true;
      /** Options of the picker (lists, audiences, bases, databases). */
      items: Option[];
      /** Served from the 5-minute cache. */
      cached: boolean;
    }
  | PickerFailure;

/** Answer of `integrations/target-fields` (SDK 1.1). */
export type TargetFieldsView =
  | {
      /** Loaded. */
      ok: true;
      /** Provider fields of the resource. */
      fields: TargetField[];
      /** Suggested mapping for the form's questions, when a form was given. */
      suggested: FieldMap | null;
      /** Served from the 5-minute cache. */
      cached: boolean;
    }
  | PickerFailure;
