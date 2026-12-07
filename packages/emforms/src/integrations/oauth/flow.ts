/**
 * OAuth Flow (three calls, D31; for OAuth integrations from v1.2)
 *
 * 1. private `oauth/start`: nonce + PKCE in KV with the admin user id, signed state, authorize URL.
 * 2. public `oauth/return`: check state, burn the nonce, park the sealed code 5 min, 303 (relative) to the admin.
 *    It never trusts or needs `ctx.user` (always undefined on public routes).
 * 3. private `oauth/claim`: same user only (else `OAUTH_USER_MISMATCH`, code never swapped), swap the code through
 *    the module's `exchange()`, seal the tokens in a new connection.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { KVAccess } from 'emdash';

/**
 * External Dependencies
 */
import { ulid } from 'ulidx';

/**
 * Internal Dependencies
 */
import { type ConnectionDoc, DOC_ID_PREFIX, KV_PREFIX, type SecretEnvelope } from '@emforms/schema';
import type { ConnectionView, OAuth2Auth } from '@emforms/sdk';
import { DomainError } from '@/engine/errors';
import { hintsOf } from '@/integrations/connections/fields';
import { toView } from '@/integrations/connections/views';
import { type CatalogEntry, moduleIo, type RunnerPorts } from '@/integrations/runner';
import { randomToken } from '@/security';
import { pkcePair, signState, takeOnce, verifyState } from './state';

/** Admin page the return route sends the browser to. */
export const OAUTH_ADMIN_PATH = '/_emdash/admin/plugins/emforms/integrations';

/** Public return route path. */
export const OAUTH_RETURN_PATH = '/_emdash/api/plugins/emforms/oauth/return';

/** Nonce record (10 min). */
interface NonceRecord {
  /** User id. */
  u: string;
  /** PKCE verifier. */
  v: string;
  /** Integration id. */
  i: string;
  /** Connection label. */
  l: string;
  /** Expiry, unix seconds. */
  e: number;
}

/** Parked code waiting for the claim (5 min). */
interface PendingRecord extends Omit<NonceRecord, 'v'> {
  /** PKCE verifier. */
  v: string;
  /** Sealed code. */
  code: SecretEnvelope;
}

/** An OAuth failure with a stable code. */
export class OAuthError extends DomainError {
  readonly status: 400 | 403 | 404 | 409 | 410;
  readonly code: string;

  /** Builds the error. */
  constructor(code: string, status: 400 | 403 | 404 | 409 | 410 = 400, details?: Record<string, unknown>) {
    super(`OAuth sign-in failed (${code}).`, details);
    this.code = code;
    this.status = status;
  }
}

/** The OAuth auth of an entry, when it is fully configured. */
function oauthOf(
  entry: CatalogEntry | undefined,
): OAuth2Auth & Required<Pick<OAuth2Auth, 'authorizeUrl' | 'clientId' | 'exchange'>> {
  const a = entry?.def.auth;
  if (a?.type !== 'oauth2' || !a.authorizeUrl || !a.clientId || !a.exchange)
    throw new OAuthError('OAUTH_NOT_CONFIGURED', 409);
  return a as never;
}

/** Starts a flow for the signed-in admin. DB: 1 + vault. */
export async function startOAuth(
  ports: RunnerPorts,
  kv: KVAccess,
  input: { integration: string; label: string; userId: string; origin: string },
): Promise<{ authorizeUrl: string }> {
  const entry = ports.catalog.byId.get(input.integration);
  const auth = oauthOf(entry);
  if (entry?.addon) {
    const run = await ports.gate(entry.addon, `integration:${input.integration}`, () => true);
    if (!run.ran) throw new OAuthError(run.code, 403, { ...run.details });
  }
  const n = randomToken(16);
  const { verifier, challenge } = await pkcePair();
  const e = Math.floor(ports.now() / 1000) + 600;
  await kv.set(`${KV_PREFIX.oauthNonce}${n}`, {
    u: input.userId,
    v: verifier,
    i: input.integration,
    l: input.label.slice(0, 80),
    e,
  } satisfies NonceRecord);
  const state = await signState(await ports.openVault(), { n, u: input.userId, e });
  const url = new URL(auth.authorizeUrl);
  const q: Record<string, string> = {
    response_type: 'code',
    client_id: auth.clientId,
    redirect_uri: input.origin + OAUTH_RETURN_PATH,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    scope: auth.scopes.join(' '),
  };
  for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
  return { authorizeUrl: url.toString() };
}

/** Public return: always answers a relative admin path (`?oauth=<ref>` or `?oauth_err=<code>`). DB: 2–3 + vault. */
export async function returnOAuth(ports: RunnerPorts, kv: KVAccess, query: URLSearchParams): Promise<string> {
  const fail = (code: string) => `${OAUTH_ADMIN_PATH}?oauth_err=${encodeURIComponent(code)}`;
  const state = query.get('state');
  const providerError = query.get('error');
  const vault = await ports.openVault();
  const nowSec = Math.floor(ports.now() / 1000);
  if (providerError) {
    const p = state ? await verifyState(vault, state, nowSec) : null;
    if (p && typeof p !== 'string') await takeOnce(kv, `${KV_PREFIX.oauthNonce}${p.n}`);
    return fail(
      `PROVIDER_${providerError
        .replace(/[^a-z_]/gi, '')
        .slice(0, 40)
        .toUpperCase()}`,
    );
  }
  const code = query.get('code');
  if (!code || !state || code.length > 4096) return fail('MISSING_PARAMS');
  const payload = await verifyState(vault, state, nowSec);
  if (typeof payload === 'string') return fail(payload);
  const nonce = await takeOnce<NonceRecord>(kv, `${KV_PREFIX.oauthNonce}${payload.n}`);
  if (!nonce) return fail('STATE_USED');
  if (nonce.u !== payload.u) return fail('STATE_BAD_SIG');
  const pending: PendingRecord = { ...nonce, code: await vault.seal(`oauth:${payload.n}`, { code }), e: nowSec + 300 };
  await kv.set(`${KV_PREFIX.oauthPending}${payload.n}`, pending);
  return `${OAUTH_ADMIN_PATH}?oauth=${encodeURIComponent(payload.n)}`;
}

/** Claim by the same signed-in admin: swaps the code and saves the connection. DB: 3 + vault. */
export async function claimOAuth(
  ports: RunnerPorts,
  kv: KVAccess,
  input: { ref: string; userId: string; origin: string },
): Promise<{ connection: ConnectionView }> {
  const pending = await takeOnce<PendingRecord>(kv, `${KV_PREFIX.oauthPending}${input.ref}`);
  if (!pending) throw new OAuthError('CLAIM_UNKNOWN', 404);
  const nowMs = ports.now();
  if (pending.e < nowMs / 1000) throw new OAuthError('CLAIM_EXPIRED', 410);
  if (pending.u !== input.userId) throw new OAuthError('OAUTH_USER_MISMATCH', 403);
  const entry = ports.catalog.byId.get(pending.i);
  const auth = oauthOf(entry);
  if (!entry || !ports.http) throw new OAuthError('NO_NETWORK', 409);
  const vault = await ports.openVault();
  const { code = '' } = await vault.open(`oauth:${input.ref}`, pending.code);
  const tokens = await auth.exchange(
    { code, verifier: pending.v, redirectUri: input.origin + OAUTH_RETURN_PATH },
    moduleIo(ports, entry, ports.http),
  );
  if (!tokens.ok) throw new OAuthError('TOKEN_EXCHANGE_FAILED', 400);
  const id = `${DOC_ID_PREFIX.connection}${ulid(nowMs)}`;
  const now = new Date(nowMs).toISOString();
  const doc: ConnectionDoc = {
    integration: entry.def.id,
    label: pending.l || entry.def.label,
    config: tokens.config ?? {},
    secrets: await vault.seal(id, tokens.secrets),
    secretHints: hintsOf(tokens.secrets),
    status: 'ok',
    account: tokens.account.slice(0, 120),
    lastTestAt: now,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  await ports.connections.save(id, doc, null);
  return { connection: toView(id, doc, [], true) };
}
