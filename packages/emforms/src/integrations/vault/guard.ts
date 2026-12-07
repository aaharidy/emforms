/**
 * Vault Key Guard (D40)
 *
 * `vault.key` + `vault.backup` hold the same key; KV `vault:fp` holds its fingerprint and kid. On open: a key that no
 * longer matches is restored from the backup (self-heal); when both were replaced, the new key gets kid + 1 and old
 * connections need their secret again ("Reconnect needed").
 */

/**
 * Internal Dependencies
 */
import { type FingerprintRecord, type NextKeyRecord, VAULT_KV, VAULT_SETTING, type VaultBackend } from './backend';
import { fingerprint, isRawKey, newRawKey } from './crypto';
import { VaultError } from './errors';

/** What the guard settled on. */
export interface GuardResult {
  /** Raw live key. */
  raw: string;
  /** Live fingerprint record. */
  record: FingerprintRecord;
  /** What happened on this open. */
  event: 'ok' | 'created' | 'healed' | 'backupRestored' | 'replaced';
}

/** Logger the guard warns through (ids and codes only). */
export interface GuardLog {
  /** Warns. */
  warn(message: string, data?: Record<string, unknown>): void;
}

/** Fingerprint of a value, or null when it is not a valid key. */
async function fpOf(value: string | null): Promise<string | null> {
  return isRawKey(value) ? fingerprint(value) : null;
}

/** First use (no fingerprint yet): adopt a valid stored key or create one; one key wins under races. DB: 2–6. */
async function firstUse(b: VaultBackend, key: string | null, backup: string | null, now: string): Promise<GuardResult> {
  let raw: string;
  let event: GuardResult['event'] = 'ok';
  if (isRawKey(key)) raw = key;
  else if (isRawKey(backup)) {
    raw = backup;
    await b.setSetting(VAULT_SETTING.key, raw);
  } else {
    const fresh = newRawKey();
    if (await b.createSetting(VAULT_SETTING.key, fresh)) {
      raw = fresh;
      event = 'created';
    } else {
      const winner = await b.getSetting(VAULT_SETTING.key);
      if (!isRawKey(winner)) throw new VaultError('VAULT_KEY_UNREADABLE');
      raw = winner;
    }
  }
  if (backup !== raw) await b.setSetting(VAULT_SETTING.backup, raw);
  const record: FingerprintRecord = { kid: 1, fp: await fingerprint(raw), createdAt: now };
  if (await b.kvCreate(VAULT_KV.fingerprint, record)) return { raw, record, event };
  const stored = await b.kvGet<FingerprintRecord>(VAULT_KV.fingerprint);
  if (stored && stored.fp === record.fp) return { raw, record: stored, event };
  throw new VaultError('VAULT_UNAVAILABLE');
}

/** Completes a rotation whose new key already reached one of the settings (idempotent). DB: 4. */
async function finishRotation(b: VaultBackend, raw: string, next: NextKeyRecord, now: string): Promise<GuardResult> {
  await b.setSetting(VAULT_SETTING.key, raw);
  await b.setSetting(VAULT_SETTING.backup, raw);
  const record: FingerprintRecord = { kid: next.kid, fp: next.fp, createdAt: now };
  await b.kvSet(VAULT_KV.fingerprint, record);
  await b.kvDelete(VAULT_KV.next);
  return { raw, record, event: 'ok' };
}

/** Opens the vault key with the guard. DB: 4 when healthy, more when it heals. */
export async function guardKey(b: VaultBackend, log: GuardLog, now: string): Promise<GuardResult> {
  const [record, key, backup, next] = await Promise.all([
    b.kvGet<FingerprintRecord>(VAULT_KV.fingerprint),
    b.getSetting(VAULT_SETTING.key),
    b.getSetting(VAULT_SETTING.backup),
    b.kvGet<NextKeyRecord>(VAULT_KV.next),
  ]);
  if (!record) return firstUse(b, key, backup, now);
  const [keyFp, backupFp] = await Promise.all([fpOf(key), fpOf(backup)]);
  if (next && next.kid > record.kid) {
    if (key && keyFp === next.fp) return finishRotation(b, key, next, now);
    if (backup && backupFp === next.fp) return finishRotation(b, backup, next, now);
  }
  if (key && keyFp === record.fp) {
    if (backupFp !== record.fp) {
      await b.setSetting(VAULT_SETTING.backup, key);
      log.warn('vault backup restored', { code: 'VAULT_BACKUP_RESTORED' });
      return { raw: key, record, event: 'backupRestored' };
    }
    return { raw: key, record, event: 'ok' };
  }
  if (backup && backupFp === record.fp) {
    await b.setSetting(VAULT_SETTING.key, backup);
    await b.kvSet(VAULT_KV.healed, now);
    log.warn('vault key restored from backup', { code: 'VAULT_KEY_HEALED' });
    return { raw: backup, record, event: 'healed' };
  }
  const raw = isRawKey(key) ? key : newRawKey();
  if (raw !== key) await b.setSetting(VAULT_SETTING.key, raw);
  await b.setSetting(VAULT_SETTING.backup, raw);
  const kid = Math.max(record.kid, next?.kid ?? 0) + 1;
  const live: FingerprintRecord = { kid, fp: await fingerprint(raw), createdAt: now };
  await b.kvSet(VAULT_KV.fingerprint, live);
  await b.kvDelete(VAULT_KV.next);
  log.warn('vault key replaced; connections need their secrets again', { code: 'VAULT_KEY_REPLACED' });
  return { raw, record: live, event: 'replaced' };
}
