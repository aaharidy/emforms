/**
 * Integrations API Client
 *
 * The only place the integrations admin talks to the server. `apiFetch` adds `X-EmDash-Request: 1`. Failures keep
 * the server's stable `code`, so the UI branches on codes, never on messages.
 */

/**
 * EmDash / Astro Dependencies
 */
import { apiFetch } from 'emdash/plugin-utils';

/**
 * Internal Dependencies
 */
import type { IntegrationUse } from '@emforms/schema';
import type {
  CheckView,
  ConnectionView,
  CreateConnectionView,
  IntegrationSummary,
  ResourceListView,
  RotateStepView,
  TargetFieldsView,
  VaultStatusView,
} from '@emforms/sdk';

/** Base path of the plugin routes. */
const BASE = '/_emdash/api/plugins/emforms';

/** A failed call with the server's stable code. */
export class IntegrationApiError extends Error {
  /** Stable code. */
  readonly code: string;
  /** HTTP status. */
  readonly status: number;

  /** Builds the error. */
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'IntegrationApiError';
    this.code = code;
    this.status = status;
  }
}

/** Unwraps `{ data }` or throws with `{ error: { code, message } }`. */
async function unwrap<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string; message?: string } };
  if (!res.ok) {
    const code = body.error?.code ?? (res.status === 403 ? 'FORBIDDEN' : 'REQUEST_FAILED');
    throw new IntegrationApiError(code, body.error?.message ?? 'The server did not answer. Try again.', res.status);
  }
  return body.data as T;
}

/** GETs one route. */
async function get<T>(route: string): Promise<T> {
  return unwrap<T>(await apiFetch(`${BASE}/${route}`));
}

/** POSTs JSON to one route. */
async function post<T>(route: string, body: unknown): Promise<T> {
  return unwrap<T>(
    await apiFetch(`${BASE}/${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

/** True for a role refusal. */
export function isForbidden(error: unknown): boolean {
  return error instanceof IntegrationApiError && (error.status === 403 || error.code === 'FORBIDDEN_ROLE');
}

/** Registered integrations. */
export async function listCatalog(): Promise<IntegrationSummary[]> {
  return (await get<{ integrations: IntegrationSummary[] }>('integrations/catalog')).integrations;
}

/** Saved connections. */
export async function listConnections(): Promise<ConnectionView[]> {
  return (await get<{ connections: ConnectionView[] }>('integrations/connections')).connections;
}

/** Adds a connection (verify runs first). */
export function createConnection(input: {
  integration: string;
  label: string;
  secrets: Record<string, string>;
  config: Record<string, string>;
}): Promise<CreateConnectionView> {
  return post('integrations/connections/create', input);
}

/** Renames or replaces secrets. */
export function updateConnection(input: {
  id: string;
  label?: string;
  secrets?: Record<string, string>;
}): Promise<CreateConnectionView> {
  return post('integrations/connections/update', input);
}

/** Deletes a connection. */
export function deleteConnection(id: string): Promise<{ deleted: boolean }> {
  return post('integrations/connections/delete', { id });
}

/** Runs verify on a saved connection. */
export function verifyConnection(id: string): Promise<CheckView> {
  return post('integrations/connections/verify', { id });
}

/** One test delivery for a use as the builder has it now. */
export function testSend(formId: string, use: IntegrationUse): Promise<CheckView & { sample: boolean }> {
  return post('integrations/test', { formId, use });
}

/** One picker of a connection (lists, audiences, bases); `refresh` skips the 5-minute cache. */
export function listResources(connectionId: string, picker: string, refresh = false): Promise<ResourceListView> {
  return post('integrations/resources', { connectionId, picker, refresh });
}

/** Target fields of a resource, with a suggested mapping when `formId` is given. */
export function listTargetFields(
  connectionId: string,
  resource: string,
  formId?: string,
  refresh = false,
): Promise<TargetFieldsView> {
  return post('integrations/target-fields', { connectionId, resource, refresh, ...(formId ? { formId } : {}) });
}

/** Vault health (admins only). */
export function vaultStatus(): Promise<VaultStatusView> {
  return get('integrations/vault');
}

/** One rotation step. */
export function rotateStep(): Promise<RotateStepView> {
  return post('integrations/vault/rotate', {});
}

/** Hides the "key restored" notice. */
export function dismissVaultNotice(): Promise<{ ok: true }> {
  return post('integrations/vault/dismiss', {});
}

/** Starts an OAuth flow (v1.2 integrations). */
export function startOAuth(integration: string, label: string): Promise<{ authorizeUrl: string }> {
  return post('oauth/start', { integration, label });
}

/** Claims a returned OAuth flow. */
export function claimOAuth(ref: string): Promise<{ connection: ConnectionView }> {
  return post('oauth/claim', { ref });
}
