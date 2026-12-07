/**
 * Vault Errors
 *
 * Stable codes the admin maps to banners. Messages never hold key material.
 */

/**
 * Internal Dependencies
 */
import { DomainError } from '@/engine/errors';

/** Stable vault error codes. */
export type VaultErrorCode =
  | 'VAULT_NO_SITE_KEY'
  | 'VAULT_SITE_KEY_MALFORMED'
  | 'VAULT_SITE_KEY_CHANGED'
  | 'VAULT_KEY_UNREADABLE'
  | 'VAULT_KEY_REPLACED'
  | 'VAULT_SECRET_MISMATCH'
  | 'VAULT_UNAVAILABLE';

/** Admin text per code. */
export const VAULT_MESSAGES: Record<VaultErrorCode, string> = {
  VAULT_NO_SITE_KEY: 'Set EMDASH_ENCRYPTION_KEY on this site to store integration secrets.',
  VAULT_SITE_KEY_MALFORMED: 'EMDASH_ENCRYPTION_KEY is malformed. Restore it from your backup.',
  VAULT_SITE_KEY_CHANGED:
    'EMDASH_ENCRYPTION_KEY changed. Put the old key back (it can follow the new one, comma-separated) or reconnect your integrations.',
  VAULT_KEY_UNREADABLE: 'The key for saved secrets could not be decrypted. Reconnect your integrations.',
  VAULT_KEY_REPLACED: 'The key for saved secrets was replaced. Enter this connection’s secret again.',
  VAULT_SECRET_MISMATCH: 'This connection’s secret could not be opened. Enter it again.',
  VAULT_UNAVAILABLE: 'Saved secrets are not available right now. Try again in a moment.',
};

/** One vault failure. */
export class VaultError extends DomainError {
  readonly code: VaultErrorCode;
  readonly status = 409;

  /** Builds the error with the admin text for the code. */
  constructor(code: VaultErrorCode) {
    super(VAULT_MESSAGES[code]);
    this.code = code;
  }
}

/** Maps EmDash's settings encryption errors (matched by code; the class is internal) to a vault error. */
export function fromSettingError(error: unknown): VaultError | null {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'PLUGIN_SETTING_ENCRYPTION_KEY_MISSING') return new VaultError('VAULT_NO_SITE_KEY');
  if (code === 'PLUGIN_SETTING_ENCRYPTION_KEY_UNKNOWN') return new VaultError('VAULT_SITE_KEY_CHANGED');
  if (code === 'PLUGIN_SETTING_DECRYPTION_FAILED') return new VaultError('VAULT_KEY_UNREADABLE');
  if (code === 'INVALID_ENCRYPTION_KEY') return new VaultError('VAULT_SITE_KEY_MALFORMED');
  return null;
}
