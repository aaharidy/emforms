/**
 * Connect-form Input Checks
 *
 * Keeps only the keys an integration's `auth` declares, trims values and limits sizes. Generated secrets (webhook
 * signing) are made here, never taken from the browser.
 */

/**
 * Internal Dependencies
 */
import type { IntegrationDef } from '@emforms/sdk';

/** Longest secret or config value. */
const MAX_VALUE = 4096;

/** Cleaned input, or the first problem. */
export type CleanFields =
  | { ok: true; secrets: Record<string, string>; config: Record<string, string> }
  | { ok: false; field: string; code: string; message: string };

/** Declared secret and config keys. */
function declared(def: IntegrationDef): { secret: string[]; config: string[] } {
  const a = def.auth;
  if (a.type === 'url') return { secret: ['url'], config: [] };
  if (a.type !== 'apiKey') return { secret: [], config: [] };
  const entries = Object.entries(a.fields);
  return {
    secret: entries.filter(([, f]) => f.kind === 'secret').map(([k]) => k),
    config: entries.filter(([, f]) => f.kind === 'config').map(([k]) => k),
  };
}

/** Trimmed text or null. */
function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Cleans a connect or replace request; `existing` fills secrets that were not sent (replace keeps the rest). */
export function cleanFields(
  def: IntegrationDef,
  secrets: Record<string, unknown>,
  config: Record<string, unknown>,
  existing: Record<string, string> = {},
): CleanFields {
  const keys = declared(def);
  const outSecrets: Record<string, string> = {};
  const outConfig: Record<string, string> = {};
  for (const key of keys.secret) {
    const v = text(secrets[key]) ?? existing[key] ?? null;
    if (!v) return { ok: false, field: key, code: 'FIELD_REQUIRED', message: 'This field is required.' };
    if (v.length > MAX_VALUE)
      return { ok: false, field: key, code: 'FIELD_TOO_LONG', message: 'This value is too long.' };
    outSecrets[key] = v;
  }
  for (const key of keys.config) {
    const v = text(config[key]);
    if (v && v.length > MAX_VALUE)
      return { ok: false, field: key, code: 'FIELD_TOO_LONG', message: 'This value is too long.' };
    const field = def.auth.type === 'apiKey' ? def.auth.fields[key] : undefined;
    const options = field?.kind === 'config' ? field.options : undefined;
    if (v && options && !options.some((o) => o.value === v)) {
      return { ok: false, field: key, code: 'FIELD_INVALID', message: 'Pick one of the listed values.' };
    }
    if (v) outConfig[key] = v;
  }
  return { ok: true, secrets: outSecrets, config: outConfig };
}

/** Adds the generated signing secret when the integration has one and it is missing. Returns what was made. */
export function addGenerated(def: IntegrationDef, secrets: Record<string, string>): Record<string, string> {
  if (def.auth.type !== 'url' || !def.auth.signing || secrets.signingSecret) return {};
  const s = def.auth.signing;
  const made = s.prefix + btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(s.bytes))));
  secrets.signingSecret = made;
  return { signingSecret: made };
}

/** Last 4 characters of each secret, for the UI. */
export function hintsOf(secrets: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(secrets).map(([k, v]) => [k, v.length > 8 ? v.slice(-4) : '']));
}
