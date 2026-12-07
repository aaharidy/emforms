/**
 * KV Key Contract
 *
 * Every KV key the core writes. Add-ons write only under `addon:<id>:`.
 */

/**
 * Short-lived KV prefixes (values carry `expiresAt`).
 * The time bucket comes first, so a sweep lists only expired buckets (`kv.list` scans the options table).
 */
export const KV_PREFIX = {
  /** `rl:<yyyymmddhh>:<formId>:<ipHash>` → RateLimitValue (2 h). */
  rateLimit: 'rl:',
  /** `drf:<yyyymmddhh>:<draftId>` → DraftValue (30 min; hour from the draft ULID). */
  draft: 'drf:',
  /** `upl:<yyyymmdd>:<uploadId>` → PendingUploadValue (24 h; day from the upload ULID). */
  upload: 'upl:',
  /** `dlv:<formId>` → RecentDelivery[] (last 5). */
  recentDeliveries: 'dlv:',
  /** `slug:<slug>` → form id (permanent; unique by compareAndSet). */
  slug: 'slug:',
  /** `rli:<connectionId>:<minute>` → integration rate-limit count. */
  integrationRate: 'rli:',
  /** `oauth:n:<nonce>` → OAuth start (10 min, v1.2). */
  oauthNonce: 'oauth:n:',
  /** `oauth:p:<nonce>` → parked OAuth code (5 min, v1.2). */
  oauthPending: 'oauth:p:',
  /** Core state keys. */
  state: 'state:',
  /** Add-on scoped space: `addon:<id>:<key>`. */
  addon: 'addon:',
} as const;

/** Fixed core state keys. */
export const STATE_KEY = {
  /** Random salt for IP hashes (created lazily). */
  ipSalt: 'state:ipSalt',
  /** HMAC key for tokens, entry ids and draft refs (created lazily). */
  hmacKey: 'state:hmacKey',
  /** Last core cron tick time. */
  lastTick: 'state:lastTick',
  /** Signature of the reconciled add-on set. */
  reconciled: 'state:reconciled',
  /** Vault key fingerprint + kid (D40). */
  vaultFingerprint: 'vault:fp',
} as const;

/** Core KV key holding an add-on's on/off copy (outside the add-on's own space). */
export function addonEnabledKey(addonId: string): string {
  return `state:addons:${addonId}:enabled`;
}

/** Add-on scoped KV key. */
export function addonKvKey(addonId: string, key: string): string {
  return `addon:${addonId}:${key}`;
}
