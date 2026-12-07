/**
 * Answer Text
 *
 * Plain-text answers for emails and payload labels, through the schema's single read path (`decodeAnswers`) and
 * `answerToText`. Emails are text + escaped HTML; never raw HTML from answers.
 */

/**
 * Internal Dependencies
 */
import {
  type Answers,
  answerToText,
  decodeAnswers,
  type FileRef,
  type FormDefinition,
  markupToText,
  resolveRecallText,
} from '@emforms/schema';

/** Plain text of a label (markup removed). */
export function plainLabel(label: string): string {
  return markupToText(label);
}

/** Field labels by id (for payloads and emails). */
export function labelsOf(def: FormDefinition): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of def.fields) out[f.id] = plainLabel(f.label);
  return out;
}

/** Replaces recall tokens with plain answers. */
export function recall(template: string, def: FormDefinition, answers: Answers): string {
  return resolveRecallText(template, def, answers);
}

/** Escapes text for HTML email bodies. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Lines `Label: answer` for every answered field, in form order (decoded through `decodeAnswers`). */
export function answerLines(def: FormDefinition, answers: Answers, _files: FileRef[] = []): Array<[string, string]> {
  const lines: Array<[string, string]> = [];
  for (const a of decodeAnswers({ answers }, def)) {
    const text = answerToText(a.field, a.value);
    if (text) lines.push([a.field ? plainLabel(a.field.label) : a.fieldId, text]);
  }
  return lines;
}
