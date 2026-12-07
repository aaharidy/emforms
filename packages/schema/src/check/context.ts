/**
 * Check Context and Issue Helpers
 */

/**
 * Internal Dependencies
 */
import { type AnswerKind, answerKindOf, isCoreFieldType } from '../fields/catalog';
import type { Id } from '../ids';
import type { Field } from '../types/field';
import type { FormDefinition } from '../types/form';
import type { IssuePath, SchemaIssue } from '../types/issues';

/**
 * How bad an issue is. `error` always blocks; `draft` blocks publish but is a warning in a draft
 * (unfinished rules, dangling references); `warning` never blocks.
 */
export type IssueLevel = 'error' | 'draft' | 'warning';

/** One semantic issue with its level. */
export interface CheckIssue extends SchemaIssue {
  /** Severity. */
  level: IssueLevel;
}

/** What the checks need to know about an add-on field type. */
export interface FieldTypeInfo {
  /** Stores an answer. */
  takesAnswer: boolean;
  /** Answer kind for logic operators (default `text`). */
  kind?: AnswerKind;
}

/** Shared lookups for one definition. */
export interface CheckContext {
  /** The definition. */
  def: FormDefinition;
  /** Field and position by id (first one wins on duplicates). */
  byId: ReadonlyMap<Id, { field: Field; index: number }>;
  /** Ending ids. */
  endingIds: ReadonlySet<Id>;
  /** Answer kind of a field. */
  kindOf(field: Field): AnswerKind;
}

/** Builds the lookups. */
export function createContext(
  def: FormDefinition,
  fieldTypes: Readonly<Record<string, FieldTypeInfo>> = {},
): CheckContext {
  const byId = new Map<Id, { field: Field; index: number }>();
  def.fields.forEach((field, index) => {
    if (!byId.has(field.id)) byId.set(field.id, { field, index });
  });
  return {
    def,
    byId,
    endingIds: new Set(def.endings.map((e) => e.id)),
    /** Answer kind of a field (add-on types from `fieldTypes`). */
    kindOf(field) {
      if (isCoreFieldType(field.type)) return answerKindOf(field.type);
      const info = fieldTypes[field.type];
      if (!info) return 'text';
      return info.takesAnswer ? (info.kind ?? 'text') : 'none';
    },
  };
}

/** Builds one issue. */
export function issue(level: IssueLevel, path: IssuePath, code: string, message: string): CheckIssue {
  return { level, path, code, message };
}
