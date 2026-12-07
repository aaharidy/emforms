/**
 * decodeAnswer: the single read path of stored answers
 *
 * Every reader (inbox, CSV, emails, integrations, MCP) goes through here, so field-level encryption (v1.1)
 * plugs in as `unseal` without a data migration. Never throws.
 */

/**
 * Internal Dependencies
 */
import { answerKindOf, takesAnswer } from '../fields/catalog';
import type { Id } from '../ids';
import type { AnswerValue, Answers, EntryDoc } from '../types/entry';
import type { Field } from '../types/field';
import type { FormDefinition } from '../types/form';
import { validateAnswer } from './validate';

/** Key of a sealed (encrypted) stored answer: `{ "$sealed": "<envelope>" }` (v1.1). */
export const SEALED_ANSWER_KEY = '$sealed';

/** Options of the read path. */
export interface DecodeOptions {
  /** Opens a sealed answer (v1.1 encryption); without it sealed answers read as null. */
  unseal?: (sealed: string, fieldId: Id) => AnswerValue;
}

/** One decoded answer with its field (undefined when the field no longer exists). */
export interface DecodedAnswer {
  /** Field id. */
  fieldId: Id;
  /** Field in the given definition, if any. */
  field: Field | undefined;
  /** Decoded value. */
  value: AnswerValue;
}

/** True when the stored value has one of the AnswerValue shapes. */
function isAnswerShape(v: unknown): v is AnswerValue {
  if (v === null || ['string', 'number', 'boolean'].includes(typeof v))
    return typeof v !== 'number' || Number.isFinite(v);
  if (!Array.isArray(v)) return false;
  return v.every((x) => typeof x === 'string') || v.every((x) => typeof x === 'object' && x !== null && 'key' in x);
}

/** True when a value already has the shape its field's kind expects. */
function fitsKind(field: Field, v: AnswerValue): boolean {
  switch (answerKindOf(field.type)) {
    case 'number':
      return typeof v === 'number';
    case 'boolean':
      return typeof v === 'boolean';
    case 'file':
      return Array.isArray(v);
    case 'choice':
      return typeof v === 'string' || Array.isArray(v);
    default:
      return typeof v === 'string';
  }
}

/** Decodes one stored answer: unseals, then upgrades old shapes (e.g. `"7"` for a number) when the field says so. */
export function decodeAnswer(
  stored: unknown,
  field: Field | undefined,
  fieldId: Id,
  options: DecodeOptions = {},
): AnswerValue {
  let value: unknown = stored;
  if (typeof value === 'object' && value !== null && !Array.isArray(value) && SEALED_ANSWER_KEY in value) {
    const sealed = (value as Record<string, unknown>)[SEALED_ANSWER_KEY];
    value = options.unseal && typeof sealed === 'string' ? options.unseal(sealed, fieldId) : null;
  }
  if (value === undefined || !isAnswerShape(value)) return null;
  if (!field || value === null || fitsKind(field, value)) return value;
  const upgraded = validateAnswer(field, value);
  return upgraded.ok ? upgraded.value : value;
}

/** Decoded answers of an entry: fields of the definition in order, then answers of removed fields. */
export function decodeAnswers(
  entry: Pick<EntryDoc, 'answers'>,
  definition: Pick<FormDefinition, 'fields'>,
  options: DecodeOptions = {},
): DecodedAnswer[] {
  const stored: Answers = entry.answers ?? {};
  const out: DecodedAnswer[] = [];
  const known = new Set<Id>();
  for (const field of definition.fields) {
    known.add(field.id);
    if (!takesAnswer(field.type) || !Object.hasOwn(stored, field.id)) continue;
    out.push({ fieldId: field.id, field, value: decodeAnswer(stored[field.id], field, field.id, options) });
  }
  for (const id of Object.keys(stored)) {
    if (!known.has(id))
      out.push({ fieldId: id, field: undefined, value: decodeAnswer(stored[id], undefined, id, options) });
  }
  return out;
}
