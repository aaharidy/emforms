/**
 * MCP Output Views
 *
 * Concise JSON for agents: forms without private details (recipients, connections, secrets), entries with answers
 * cut to 500 characters and personal-data fields masked unless the caller asked for them and may see them.
 */

/**
 * Internal Dependencies
 */
import {
  answerToText,
  decodeAnswers,
  type EntryDoc,
  type Field,
  type FormDefinition,
  type FormDoc,
  isPiiByDefault,
} from '@emforms/schema';
import type { AddonDefinition } from '@emforms/sdk';
import { MCP_ANSWER_CHARS } from './inputs';

/** Shown instead of a masked answer. */
export const MASKED = '[hidden: personal data]';

/** One form in a list. */
export interface FormSummaryView {
  /** Form id. */
  id: string;
  /** Admin title. */
  title: string;
  /** URL slug. */
  slug: string;
  /** draft, published or closed. */
  status: FormDoc['status'];
  /** Classic or conversational. */
  mode: FormDefinition['display']['mode'];
  /** Number of fields in the draft. */
  fields: number;
  /** Live revision, null before the first publish. */
  publishedRev: number | null;
  /** Last change. */
  updatedAt: string;
}

/** Builds a list row. */
export function formSummary(id: string, doc: FormDoc): FormSummaryView {
  return {
    id,
    title: doc.title,
    slug: doc.slug,
    status: doc.status,
    mode: doc.draft.display.mode,
    fields: doc.draft.fields.length,
    publishedRev: doc.publishedRev,
    updatedAt: doc.updatedAt,
  };
}

/** Builds the detail view: the full draft definition and a settings summary without private values. */
export function formDetail(id: string, doc: FormDoc) {
  const s = doc.settings;
  return {
    ...formSummary(id, doc),
    createdAt: doc.createdAt,
    publishedAt: doc.publishedAt,
    definition: doc.draft,
    settings: {
      notifications: s.notify.map((n) => ({ recipients: n.to.length, subject: n.subject })),
      autoresponder: Boolean(s.autoresponder),
      integrations: s.integrations.map((u) => ({ id: u.id, integration: u.integration, enabled: u.enabled })),
      spam: s.spam,
      retentionDays: s.retentionDays,
    },
  };
}

/** True when a field holds personal data (its own flag, else its type's default). */
export function isPiiField(field: Field | undefined, addons: AddonDefinition[]): boolean {
  if (!field) return true;
  if (field.pii !== undefined) return field.pii;
  if (isPiiByDefault(field.type)) return true;
  return addons.some((a) => a.fields?.some((f) => f.type === field.type && f.pii));
}

/** Cuts text to the MCP answer limit. */
function cut(text: string): string {
  return text.length > MCP_ANSWER_CHARS ? `${text.slice(0, MCP_ANSWER_CHARS - 1)}…` : text;
}

/** One entry for agents. */
export interface EntryView {
  /** Entry id. */
  id: string;
  /** Form id. */
  formId: string;
  /** Revision it was submitted on. */
  formRev: number;
  /** Folder. */
  status: EntryDoc['status'];
  /** Starred in the inbox. */
  starred: boolean;
  /** Submitted at. */
  createdAt: string;
  /** Answers as text by field id, with the field label. */
  answers: Array<{ fieldId: string; label: string; value: string; masked: boolean }>;
  /** Number of attached files (names are never shown). */
  files: number;
}

/** Builds an entry view; removed fields count as personal data. */
export function entryView(
  id: string,
  entry: EntryDoc,
  definition: Pick<FormDefinition, 'fields'> | null,
  showPii: boolean,
  addons: AddonDefinition[],
): EntryView {
  const answers = decodeAnswers(entry, definition ?? { fields: [] }).map((a) => {
    const masked = !showPii && isPiiField(a.field, addons);
    const isFile = a.field?.type === 'core/file';
    const text = isFile ? `${Array.isArray(a.value) ? a.value.length : 0} file(s)` : answerToText(a.field, a.value);
    return { fieldId: a.fieldId, label: a.field?.label ?? a.fieldId, value: masked ? MASKED : cut(text), masked };
  });
  return {
    id,
    formId: entry.formId,
    formRev: entry.formRev,
    status: entry.status,
    starred: entry.starred,
    createdAt: entry.createdAt,
    answers,
    files: entry.files.length,
  };
}
