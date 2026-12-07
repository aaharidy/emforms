/**
 * Connection Views
 *
 * Admin JSON of a connection: never a secret, last-4 hints only for admins, and the forms that send to it.
 */

/**
 * Internal Dependencies
 */
import type { ConnectionDoc, FormDoc } from '@emforms/schema';
import type { ConnectionView } from '@emforms/sdk';

/** Forms that use a connection, by connection id. */
export function usageMap(
  forms: Array<{ id: string; doc: FormDoc }>,
): Map<string, Array<{ id: string; title: string }>> {
  const out = new Map<string, Array<{ id: string; title: string }>>();
  for (const { id, doc } of forms) {
    const seen = new Set<string>();
    for (const use of doc.settings.integrations) {
      if (!use.connectionId || seen.has(use.connectionId)) continue;
      seen.add(use.connectionId);
      out.set(use.connectionId, [...(out.get(use.connectionId) ?? []), { id, title: doc.title }]);
    }
  }
  return out;
}

/** One connection as the admin sees it. */
export function toView(
  id: string,
  doc: ConnectionDoc,
  usedBy: Array<{ id: string; title: string }>,
  isAdmin: boolean,
): ConnectionView {
  return {
    id,
    integration: doc.integration,
    label: doc.label,
    account: doc.account,
    status: doc.status,
    secretHints: isAdmin ? doc.secretHints : {},
    config: isAdmin ? doc.config : {},
    lastTestAt: doc.lastTestAt,
    lastError: doc.lastError,
    usedBy,
    createdAt: doc.createdAt,
  };
}
