/**
 * Mapping Suggestions (SDK 1.1)
 *
 * One shared matcher for every integration: provider rules and `TargetField.suggest` hints take the question that
 * holds a concept (by field type, label, or a sample answer); other targets take a question with the same label.
 */

/**
 * Internal Dependencies
 */
import type { FieldMap } from '@emforms/schema';
import type { DeliveryResult, TargetField, VerifyResult } from './types/integration';
import type { MappingConcept, SuggestField, SuggestRule } from './types/mapping';

/** How a concept is recognised. */
interface ConceptMatcher {
  /** Question label pattern. */
  label: RegExp;
  /** Field type id pattern (e.g. `core/email`). */
  type?: RegExp;
  /** Sample answer test. */
  sample?: (value: unknown) => boolean;
}

/** True for a string that looks like an email address. */
function looksLikeEmail(value: unknown): boolean {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Concept matchers, the label patterns the Pro integrations agreed on. */
export const MAPPING_CONCEPTS: Readonly<Record<MappingConcept, ConceptMatcher>> = {
  email: { label: /e-?mail/i, type: /email$/, sample: looksLikeEmail },
  first_name: { label: /first[\s_-]*name|given[\s_-]*name|forename/i },
  last_name: { label: /last[\s_-]*name|surname|family[\s_-]*name/i },
  name: { label: /^(full[\s_-]*|your[\s_-]*)?name$/i },
  phone: { label: /phone|mobile|cell|whatsapp/i, type: /phone$/ },
  company: { label: /company|organi[sz]ation|business/i },
  job_title: { label: /job[\s_-]*title|position|\brole\b/i },
  website: { label: /website|\burl\b/i, type: /url$/ },
  city: { label: /\bcity\b|\btown\b/i },
  country: { label: /country/i },
  zip: { label: /zip|postal|post[\s_-]*code/i },
  message: { label: /message|comment|question|details/i },
  consent: { label: /newsletter|subscribe|consent|marketing|opt[\s_-]*in/i },
};

/** Lower-case letters and digits only. */
function norm(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** True when a form field holds a concept (type, then label, then sample). */
export function fieldHolds(field: SuggestField, concept: MappingConcept): boolean {
  const m = MAPPING_CONCEPTS[concept];
  return (m.type?.test(field.type ?? '') ?? false) || m.label.test(field.label) || (m.sample?.(field.sample) ?? false);
}

/** Options of `suggestMapping`. */
export interface SuggestOptions {
  /** Provider rules in priority order (standard fields the targets list may not name). */
  rules?: SuggestRule[];
  /** Which targets may take a question by equal label (default: all). */
  byLabel?: (target: TargetField) => boolean;
}

/** Rules from the options, then from target hints (`suggest`, `type: 'email'`), first key wins. */
function rulesOf(targets: TargetField[], options: SuggestOptions): SuggestRule[] {
  const out: SuggestRule[] = [...(options.rules ?? [])];
  for (const t of targets) {
    const concept = t.suggest ?? (t.type === 'email' ? 'email' : undefined);
    if (concept) out.push({ key: t.key, concept });
  }
  const seen = new Set<string>();
  return out.filter((r) => !seen.has(r.key) && seen.add(r.key));
}

/** Suggests a field map: each target key → one form field, each field used once. Pure. */
export function suggestMapping(
  fields: SuggestField[],
  targets: TargetField[] = [],
  options: SuggestOptions = {},
): FieldMap {
  const map: FieldMap = {};
  const used = new Set<string>();
  /** Maps one target to a field. */
  const take = (key: string, id: string) => {
    map[key] = { field: id };
    used.add(id);
  };
  for (const rule of rulesOf(targets, options)) {
    const hit = fields.find((f) => !used.has(f.id) && fieldHolds(f, rule.concept));
    if (hit) take(rule.key, hit.id);
  }
  for (const t of targets) {
    if (map[t.key] || options.byLabel?.(t) === false) continue;
    const hit = fields.find((f) => !used.has(f.id) && norm(f.label) !== '' && norm(f.label) === norm(t.label));
    if (hit) take(t.key, hit.id);
  }
  return map;
}

/** True when a failed result means the credentials were refused (`reconnect: true` or a `*_AUTH_FAILED` code). */
export function asksReconnect(result: DeliveryResult | VerifyResult): boolean {
  if (result.ok) return false;
  if ('reconnect' in result && result.reconnect === true) return true;
  return typeof result.code === 'string' && /_AUTH_FAILED$/.test(result.code);
}
