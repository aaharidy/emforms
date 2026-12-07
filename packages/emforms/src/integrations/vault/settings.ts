/**
 * Vault Settings
 *
 * Two declared secret settings (EmDash encrypts them with `EMDASH_ENCRYPTION_KEY`). They hold the same key; the
 * guard heals one from the other.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { SettingField } from 'emdash';

/** Settings merged into the core `settingsSchema`. */
export const VAULT_SETTINGS: Record<string, SettingField> = {
  'vault.key': {
    type: 'secret',
    label: 'Integrations key (managed by emforms)',
    description: 'Managed by emforms. Do not change. It encrypts saved integration secrets.',
  },
  'vault.backup': {
    type: 'secret',
    label: 'Integrations key backup (managed by emforms)',
    description: 'Managed by emforms. Do not change. A copy of the key above, used to restore it.',
  },
};
