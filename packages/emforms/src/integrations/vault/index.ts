/**
 * Vault Barrel
 *
 * AES-256-GCM envelopes for connection secrets, the key guard (D40) and key rotation.
 */

export {
  createVaultBackend,
  type FingerprintRecord,
  type NextKeyRecord,
  VAULT_KV,
  VAULT_SETTING,
  type VaultBackend,
} from './backend';
export { connectionAad, fingerprint, isRawKey } from './crypto';
export { fromSettingError, VAULT_MESSAGES, VaultError, type VaultErrorCode } from './errors';
export { type GuardLog, type GuardResult, guardKey } from './guard';
export { LEGACY_KID, openLegacy } from './legacy';
export { ROTATE_BATCH, rotateStep } from './rotate';
export {
  addonSecretItems,
  type CoreSealer,
  createVaultSealer,
  type SealedItem,
  type SealedItems,
  vaultSealerFor,
} from './sealer';
export { VAULT_SETTINGS } from './settings';
export { NEXT_KEY_AAD, openVault, type OpenVaultOptions, resetVaultCache, type Vault } from './vault';
