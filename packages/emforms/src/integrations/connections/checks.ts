/**
 * Connection Checks
 *
 * Runs a module's `verify()` (on save) or `test()` (Test connection) and shapes the route answer. Never throws.
 */

/**
 * Internal Dependencies
 */
import type { CheckView, ConnectionTestResult, VerifyResult } from '@emforms/sdk';
import { type CatalogEntry, moduleIo, type RunnerPorts } from '@/integrations/runner';

/** Connection fields a check reads. */
type CheckConn = { id: string; config: Record<string, string>; secrets: Record<string, string> };

/** Runs the module's verify; a throwing verify is a failed check, never a crash. */
export async function runVerify(ports: RunnerPorts, entry: CatalogEntry, conn: CheckConn): Promise<VerifyResult> {
  if (!ports.http) return { ok: false, code: 'NO_NETWORK', error: 'Outbound requests are not allowed on this site.' };
  try {
    return await entry.def.verify(conn, moduleIo(ports, entry, ports.http));
  } catch {
    return { ok: false, code: 'VERIFY_FAILED', error: 'The check failed. Try again in a moment.' };
  }
}

/** Runs the module's real test (or verify when it has none); a throwing test is a failed check. */
export async function runTest(
  ports: RunnerPorts,
  entry: CatalogEntry,
  conn: CheckConn,
): Promise<ConnectionTestResult | VerifyResult> {
  if (!entry.def.test) return runVerify(ports, entry, conn);
  if (!ports.http) return { ok: false, code: 'NO_NETWORK', error: 'Outbound requests are not allowed on this site.' };
  try {
    return await entry.def.test(conn, moduleIo(ports, entry, ports.http));
  } catch {
    return { ok: false, code: 'VERIFY_FAILED', error: 'The test failed. Try again in a moment.' };
  }
}

/** Last-test time after a save: modules with a real test stay "Not tested" until it runs. */
export function savedTestAt(entry: CatalogEntry, now: string): string | null {
  return entry.def.test ? null : now;
}

/** The route answer of a test or verify. */
export function checkView(check: ConnectionTestResult | VerifyResult): CheckView {
  if (!check.ok) {
    const status = 'status' in check && check.status !== undefined ? { status: check.status } : {};
    return { ok: false, code: check.code ?? 'VERIFY_FAILED', message: check.error, ...status };
  }
  return 'ms' in check
    ? { ok: true, account: check.account, status: check.status, ms: check.ms }
    : { ok: true, account: check.account };
}
