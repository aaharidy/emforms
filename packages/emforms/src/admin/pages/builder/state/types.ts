/**
 * Builder State Types
 */

/**
 * Internal Dependencies
 */
import type {
  Ending,
  Field,
  FieldTypeId,
  FormDefinition,
  FormDisplay,
  FormSettings,
  FormStatus,
  LogicRule,
} from '@emforms/schema';
import type { FormDetail } from '@/routes/admin/types';

/** Partial with explicit `undefined` allowed (clears an optional key). */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };

/** The part of the form that undo/redo restores. */
export interface Snapshot {
  /** Title. */
  title: string;
  /** Slug. */
  slug: string;
  /** Draft definition. */
  draft: FormDefinition;
  /** Private settings. */
  settings: FormSettings;
}

/** Builder state. */
export interface BuilderState extends Snapshot {
  /** Form id. */
  formId: string;
  /** Publish state. */
  status: FormStatus;
  /** Published revision, or null. */
  publishedRev: number | null;
  /** Field ids frozen by a publish. */
  frozenIds: string[];
  /** Storage revision for the next save. */
  revision: string;
  /** Selected field id, or `ending:<id>`. */
  selectedId: string | null;
  /** Undo stack (oldest first). */
  past: Snapshot[];
  /** Redo stack. */
  future: Snapshot[];
  /** Changes not yet saved. */
  dirty: boolean;
  /** Bumped on every change (autosave watches it). */
  version: number;
  /** Key of the last change, to merge typing into one undo step. */
  lastKey: string | null;
  /** Unpublished changes (as of the last load or publish). */
  unpublished: boolean;
  /** The live definition when known (loaded with no unpublished changes, or published here); for the change list. */
  live: FormDefinition | null;
}

/** What Undo needs to put back after a question was deleted. */
export interface FieldRestore {
  /** The deleted field. */
  field: Field;
  /** Its index in the field list. */
  index: number;
  /** Rules as they were before the delete that it changed or removed, with their index. */
  rules: Array<{ rule: LogicRule; index: number }>;
  /** Fields whose "hidden until a rule shows it" was turned off by the delete. */
  rehide: string[];
}

/** Every builder action. */
export type BuilderAction =
  | { type: 'load'; detail: FormDetail }
  | { type: 'select'; id: string | null }
  | { type: 'addField'; fieldType: FieldTypeId; afterId?: string | null; field?: Field; index?: number }
  | { type: 'updateField'; id: string; patch: Patch<Field>; key?: string }
  | { type: 'updateSettings'; id: string; patch: Record<string, unknown>; key?: string }
  | { type: 'renameField'; from: string; to: string }
  | { type: 'removeField'; id: string }
  | { type: 'restoreField'; restore: FieldRestore }
  | { type: 'removeRule'; id: string }
  | { type: 'restoreRule'; rule: LogicRule; index: number; rehide: string[] }
  | { type: 'duplicateField'; id: string }
  | { type: 'moveField'; from: number; to: number }
  | { type: 'setDisplay'; patch: Partial<FormDisplay>; key?: string }
  | { type: 'setEndings'; endings: Ending[]; key?: string }
  | { type: 'setLogic'; logic: LogicRule[]; key?: string }
  | { type: 'setFormSettings'; patch: Patch<FormSettings>; key?: string }
  | { type: 'setTitle'; title: string }
  | { type: 'setSlug'; slug: string }
  | { type: 'replaceDraft'; draft: FormDefinition }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'saved'; revision: string; version: number }
  | { type: 'published'; revision: string; rev: number };
