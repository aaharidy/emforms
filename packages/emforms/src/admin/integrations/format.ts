/**
 * Integrations Display Helpers
 */

/**
 * Internal Dependencies
 */
import type { ConnectionView, IntegrationSummary } from '@emforms/sdk';

/** Two letters from a label: the first letters of two words, else its first two letters. */
function plainLetters(label: string): string {
  const words = label
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/);
  const two = words.length > 1 ? `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}` : label.slice(0, 2);
  return two.toUpperCase();
}

/** Other letter pairs to try when two labels share a tile: capitals ("MailerLite" → ML), then each consonant. */
function letterOptions(label: string): string[] {
  const clean = label.replace(/[^A-Za-z0-9]/g, '');
  const first = clean[0] ?? '';
  const caps = clean.slice(1).match(/[A-Z]/g) ?? [];
  const consonants = clean.slice(1).match(/[b-df-hj-np-tv-z0-9]/gi) ?? [];
  return [...caps, ...consonants].map((c) => `${first}${c}`.toUpperCase());
}

/**
 * Two-letter tile for an integration (neutral tiles; real logos need each vendor's brand rules). Pass every label
 * on screen as `all` and labels that would share a tile get distinct ones: Make MK, Mailchimp MC, MailerLite ML.
 */
export function tileLetters(label: string, all: readonly string[] = []): string {
  const plain = plainLetters(label);
  const clash = [...new Set(all)].filter((l) => plainLetters(l) === plain);
  if (clash.length < 2 || !clash.includes(label)) return plain;
  // capitals first (a real abbreviation), then by label, so every screen gives the same answer
  const order = [...clash].sort(
    (a, b) => Number(/[a-z][A-Z]/.test(b)) - Number(/[a-z][A-Z]/.test(a)) || a.localeCompare(b),
  );
  const used = new Set<string>();
  for (const l of order) {
    const pick = letterOptions(l).find((x) => !used.has(x)) ?? plain;
    used.add(pick);
    if (l === label) return pick;
  }
  return plain;
}

/** Short local date-time ("15 Nov, 10:42"). */
export function shortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/** Integration label by id. */
export function labelOf(catalog: IntegrationSummary[] | undefined, id: string): string {
  return catalog?.find((i) => i.id === id)?.label ?? id;
}

/** True for webhook-style connections (the secret is a URL). */
export function isUrlAuth(catalog: IntegrationSummary[] | undefined, c: ConnectionView): boolean {
  return catalog?.find((i) => i.id === c.integration)?.auth === 'url';
}

/** Catalog groups in display order. */
export const CATEGORY_ORDER: IntegrationSummary['category'][] = [
  'automation',
  'email',
  'crm',
  'database',
  'notify',
  'payments',
];

/** True when a provider refused the connection's credentials (not the vault key): shown like an error, with a fix. */
export function providerReconnect(c: Pick<ConnectionView, 'status' | 'lastError'>): boolean {
  return c.status === 'reconnect' && c.lastError !== null && !c.lastError.code.startsWith('VAULT_');
}

/** A provider message as one sentence: trimmed, with exactly one closing full stop (or its own ! or ?). */
export function asSentence(message: string): string {
  const text = message.trim().replace(/\.+$/, '');
  if (!text) return '';
  return /[!?]$/.test(text) ? text : `${text}.`;
}
