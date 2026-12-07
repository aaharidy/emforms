/**
 * Vault Status
 *
 * What the Integrations page shows about the key: ok, restored from backup (one-time notice), reconnect needed,
 * unavailable (site key problem), rotation progress.
 */

/**
 * Internal Dependencies
 */
import type { ConnectionDoc } from '@emforms/schema';
import type { VaultStatusView } from '@emforms/sdk';
import type { ConnectionsRepo } from '@/integrations/connections/repo';
import {
  fingerprint,
  type GuardLog,
  isRawKey,
  openVault,
  VAULT_KV,
  VAULT_SETTING,
  type VaultBackend,
  VaultError,
} from '@/integrations/vault';

/** True when a `reconnect` status comes from the vault (not from a provider refusing the credentials). */
export function vaultReconnect(doc: ConnectionDoc): boolean {
  return doc.status === 'reconnect' && (!doc.lastError || doc.lastError.code.startsWith('VAULT_'));
}

/** Builds the status view. DB: about 7 (vault cached: 3). */
export async function vaultStatus(
  b: VaultBackend,
  repo: ConnectionsRepo,
  log: GuardLog,
  now: number,
): Promise<VaultStatusView> {
  const all = await repo.listAll();
  const base: VaultStatusView = {
    state: 'ok',
    code: null,
    kid: null,
    fingerprint: null,
    backupMatches: false,
    keyCreatedAt: null,
    healedAt: null,
    connections: all.length,
    needsReconnect: 0,
    rotation: null,
  };
  let vault: Awaited<ReturnType<typeof openVault>>;
  try {
    vault = await openVault(b, { log, now });
  } catch (error) {
    if (!(error instanceof VaultError)) throw error;
    return { ...base, state: 'unavailable', code: error.code, needsReconnect: all.length };
  }
  const backup = await b.getSetting(VAULT_SETTING.backup);
  const healedAt = await b.kvGet<string>(VAULT_KV.healed);
  const needsReconnect = all.filter((c) => !vault.canOpen(c.doc.secrets) || vaultReconnect(c.doc)).length;
  const next = vault.next;
  const view: VaultStatusView = {
    ...base,
    kid: vault.kid,
    fingerprint: `${vault.fp.slice(0, 4)}·${vault.fp.slice(4, 8)}`,
    backupMatches: isRawKey(backup) && (await fingerprint(backup)) === vault.fp,
    keyCreatedAt: vault.createdAt,
    healedAt,
    needsReconnect,
    rotation: next
      ? {
          nextKid: next.kid,
          done: all.filter((c) => c.doc.secrets.kid === next.kid).length,
          total: all.filter((c) => vault.canOpen(c.doc.secrets)).length,
        }
      : null,
  };
  if (needsReconnect > 0) return { ...view, state: 'reconnect' };
  if (healedAt) return { ...view, state: 'healed' };
  return { ...view, state: all.length === 0 ? 'empty' : 'ok' };
}

/** Clears the one-time "key restored" notice. DB: 1. */
export async function dismissHealed(b: VaultBackend): Promise<void> {
  await b.kvDelete(VAULT_KV.healed);
}
