/**
 * Vault Key Rotation
 *
 * Browser-driven batches: the first step seals a new key under the live key (KV `vault:next`); each step
 * re-encrypts up to 20 connections or add-on secrets (legacy kid 0 ones too); the last step makes the new key live in
 * both settings. Deliveries keep running, because the vault opens both kids while the rotation runs.
 */

/**
 * Internal Dependencies
 */
import type { RotateStepView } from '@emforms/sdk';
import type { ConnectionsRepo } from '@/integrations/connections/repo';
import { type NextKeyRecord, VAULT_KV, VAULT_SETTING, type VaultBackend } from './backend';
import { fingerprint, importDataKey, newRawKey, openText, sealText } from './crypto';
import { VaultError } from './errors';
import type { GuardLog } from './guard';
import { LEGACY_KID } from './legacy';
import type { SealedItems } from './sealer';
import { NEXT_KEY_AAD, openVault, resetVaultCache, type Vault } from './vault';

/** Connections re-encrypted per step. */
export const ROTATE_BATCH = 20;

/** Starts a rotation unless one is pending. DB: 2. */
async function ensureNext(b: VaultBackend, vault: Vault, now: string): Promise<boolean> {
  if (vault.next) return false;
  const raw = newRawKey();
  const liveKey = await liveDataKey(b, vault);
  const rec: NextKeyRecord = {
    kid: vault.kid + 1,
    fp: await fingerprint(raw),
    env: await sealText(liveKey, NEXT_KEY_AAD, raw),
    createdAt: now,
  };
  return b.kvCreate(VAULT_KV.next, rec);
}

/** Re-reads the live raw key as a data key (the vault never exposes it). DB: 1. */
async function liveDataKey(b: VaultBackend, vault: Vault) {
  const raw = await b.getSetting(VAULT_SETTING.key);
  if (!raw) throw new VaultError('VAULT_UNAVAILABLE');
  const dk = await importDataKey(raw, vault.kid);
  if (dk.fp !== vault.fp) throw new VaultError('VAULT_UNAVAILABLE');
  return dk;
}

/** Makes the next key live in both settings, then the fingerprint, then drops `vault:next`. DB: 5. */
async function finish(b: VaultBackend, vault: Vault, now: string): Promise<void> {
  const rec = await b.kvGet<NextKeyRecord>(VAULT_KV.next);
  if (!rec) throw new VaultError('VAULT_UNAVAILABLE');
  const raw = await openText(await liveDataKey(b, vault), NEXT_KEY_AAD, rec.env);
  await b.setSetting(VAULT_SETTING.key, raw);
  await b.setSetting(VAULT_SETTING.backup, raw);
  await b.kvSet(VAULT_KV.fingerprint, { kid: rec.kid, fp: rec.fp, createdAt: now });
  await b.kvDelete(VAULT_KV.next);
  resetVaultCache();
}

/** Re-seals up to `max` add-on secrets with the next key; returns [readable, left]. DB: 1 + 1 per item. */
async function rotateItems(items: SealedItems, vault: Vault, nextKid: number, max: number): Promise<[number, number]> {
  const all = await items.list();
  const readable = all.filter((i) => [vault.kid, nextKid, LEGACY_KID].includes(i.env.kid));
  const todo = readable.filter((i) => i.env.kid !== nextKid);
  for (const item of todo.slice(0, max)) {
    const text =
      item.env.kid === LEGACY_KID
        ? await items.openLegacy(item.aad, item.env)
        : await vault.openAad(item.aad, item.env);
    await items.save(item.key, await vault.sealAadNext(item.aad, text));
  }
  return [readable.length, Math.max(0, todo.length - max)];
}

/** Runs one rotation step. DB: about 9 + 2 per re-encrypted connection or add-on secret. */
export async function rotateStep(
  b: VaultBackend,
  repo: ConnectionsRepo,
  log: GuardLog & { info(m: string, d?: Record<string, unknown>): void },
  nowMs: number,
  items?: SealedItems,
): Promise<RotateStepView> {
  const now = new Date(nowMs).toISOString();
  let vault = await openVault(b, { log, now: nowMs, fresh: true });
  if (await ensureNext(b, vault, now)) vault = await openVault(b, { log, now: nowMs, fresh: true });
  const next = vault.next;
  if (!next) throw new VaultError('VAULT_UNAVAILABLE');
  const all = await repo.listAll();
  const readable = all.filter((c) => c.doc.secrets.kid === vault.kid || c.doc.secrets.kid === next.kid);
  const todo = readable.filter((c) => c.doc.secrets.kid === vault.kid);
  let conflicts = 0;
  for (const item of todo.slice(0, ROTATE_BATCH)) {
    const hit = await repo.getVersioned(item.id);
    if (!hit || hit.doc.secrets.kid !== vault.kid) continue;
    const secrets = await vault.open(item.id, hit.doc.secrets);
    const doc = { ...hit.doc, secrets: await vault.sealNext(item.id, secrets), updatedAt: now };
    if (!(await repo.save(item.id, doc, hit.revision))) conflicts += 1;
  }
  const room = Math.max(0, ROTATE_BATCH - todo.length);
  const [itemTotal, itemsLeft] = items ? await rotateItems(items, vault, next.kid, room) : [0, 0];
  const total = readable.length + itemTotal;
  const left = Math.max(0, todo.length - ROTATE_BATCH) + conflicts + itemsLeft;
  if (left > 0) return { done: total - left, total, finished: false, kid: vault.kid };
  await finish(b, vault, now);
  log.info('vault key rotated', {
    code: 'VAULT_ROTATED',
    kid: next.kid,
    connections: readable.length,
    secrets: itemTotal,
  });
  return { done: total, total, finished: true, kid: next.kid };
}
