/**
 * defineIntegration
 */

/**
 * Internal Dependencies
 */
import type { IntegrationDef } from './types/integration';

/** Integration id: `<vendor>/<name>`, e.g. `core/webhook`, `pro/mailchimp`. */
export const INTEGRATION_ID_PATTERN = /^[a-z][a-z0-9]{1,15}\/[a-z][a-z0-9-]{0,31}$/;

/** Longest call timeout a module may ask for. */
export const MAX_INTEGRATION_TIMEOUT_MS = 15_000;

/** Declares an integration module. Register it through `defineAddon({ integrations: [...] })`. */
export function defineIntegration<T extends IntegrationDef>(def: T): T {
  return def;
}

/** Lists problems with a definition (empty = valid). The core skips invalid modules instead of crashing. */
export function checkIntegration(def: IntegrationDef): string[] {
  const issues: string[] = [];
  if (!INTEGRATION_ID_PATTERN.test(def.id)) issues.push('id must look like vendor/name');
  if (Object.keys(def.actions).length === 0) issues.push('at least one action is needed');
  if (def.timeoutMs !== undefined && (def.timeoutMs < 1 || def.timeoutMs > MAX_INTEGRATION_TIMEOUT_MS)) {
    issues.push(`timeoutMs must be 1–${MAX_INTEGRATION_TIMEOUT_MS}`);
  }
  if (def.rateLimit && !(def.rateLimit.perMinute >= 1)) issues.push('rateLimit.perMinute must be at least 1');
  for (const [id, action] of Object.entries(def.actions)) {
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(id)) issues.push(`action id "${id}" is not valid`);
    if (action.calls !== undefined && !(Number.isInteger(action.calls) && action.calls >= 1 && action.calls <= 10)) {
      issues.push(`action "${id}" calls must be 1–10`);
    }
  }
  if (def.test !== undefined && typeof def.test !== 'function') issues.push('test must be a function');
  if (def.suggestMapping !== undefined && typeof def.suggestMapping !== 'function') {
    issues.push('suggestMapping must be a function');
  }
  if (def.auth.type === 'url' && def.auth.signing) {
    const b = def.auth.signing.bytes;
    if (!(Number.isInteger(b) && b >= 24 && b <= 64)) issues.push('signing.bytes must be 24–64');
  }
  return issues;
}
