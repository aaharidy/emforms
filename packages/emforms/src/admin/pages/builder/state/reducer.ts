/**
 * Builder Reducer
 *
 * One `useReducer` with snapshots for undo/redo (max 50). Typing in one input merges into one undo step.
 */

/**
 * Internal Dependencies
 */
import type { Field, FormSettings } from '@emforms/schema';
import { newField } from '@/admin/builder/fields';
import { newFieldId } from '@/admin/lib/ids';
import type { FormDetail } from '@/routes/admin/types';
import { removeFieldDraft, removeRuleDraft, restoreFieldDraft, restoreRuleDraft } from './removal';
import type { BuilderAction, BuilderState, Snapshot } from './types';

/** Max undo steps kept. */
const MAX_UNDO = 50;

/** Builds the state from a loaded form. */
export function fromDetail(detail: FormDetail): BuilderState {
  const { doc } = detail;
  return {
    formId: detail.id,
    title: doc.title,
    slug: doc.slug,
    draft: doc.draft,
    settings: doc.settings,
    status: doc.status,
    publishedRev: doc.publishedRev,
    frozenIds: doc.publishedRev ? doc.draft.fields.map((f) => f.id) : [],
    revision: detail.revision,
    selectedId: doc.draft.fields[0]?.id ?? null,
    past: [],
    future: [],
    dirty: false,
    version: 0,
    lastKey: null,
    unpublished: detail.unpublishedChanges,
    live: doc.publishedRev && !detail.unpublishedChanges ? doc.draft : null,
  };
}

/** Current snapshot. */
function snap(s: BuilderState): Snapshot {
  return { title: s.title, slug: s.slug, draft: s.draft, settings: s.settings };
}

/** Applies an undoable change; `key` merges repeated edits of one input. */
function change(
  s: BuilderState,
  next: Partial<Snapshot> & { selectedId?: string | null },
  key: string | null = null,
): BuilderState {
  const merge = key !== null && key === s.lastKey;
  const past = merge ? s.past : [...s.past, snap(s)].slice(-MAX_UNDO);
  // only the definition waits for Publish; private settings (integrations, notifications) apply once saved
  const unpublished = s.unpublished || (next.draft !== undefined && next.draft !== s.draft);
  return { ...s, ...next, past, future: [], dirty: true, unpublished, version: s.version + 1, lastKey: key };
}

/** Replaces the field list. */
function withFields(s: BuilderState, fields: Field[]): Snapshot['draft'] {
  return { ...s.draft, fields };
}

/** Builder reducer. */
export function builderReducer(s: BuilderState, a: BuilderAction): BuilderState {
  const fields = s.draft.fields;
  switch (a.type) {
    case 'load':
      return fromDetail(a.detail);
    case 'select':
      return { ...s, selectedId: a.id, lastKey: null };
    case 'addField': {
      const field = a.field ?? newField(a.fieldType);
      const after = a.afterId ? fields.findIndex((f) => f.id === a.afterId) + 1 : fields.length;
      const at = a.index ?? (after <= 0 ? fields.length : after);
      const list = [...fields];
      list.splice(Math.min(Math.max(at, 0), fields.length), 0, field);
      const draft = withFields(s, list);
      // the first page break of a classic form turns on "Page 1 of 2" (people need to see there is more)
      const firstBreak =
        field.type === 'core/page_break' &&
        !fields.some((f) => f.type === 'core/page_break') &&
        draft.display.progress === 'none';
      return change(s, {
        draft: firstBreak ? { ...draft, display: { ...draft.display, progress: 'steps' } } : draft,
        selectedId: field.id,
      });
    }
    case 'updateField':
      return change(
        s,
        {
          draft: withFields(
            s,
            fields.map((f) => (f.id === a.id ? ({ ...f, ...a.patch } as Field) : f)),
          ),
        },
        a.key ?? null,
      );
    case 'updateSettings':
      return change(
        s,
        {
          draft: withFields(
            s,
            fields.map((f) => (f.id === a.id ? { ...f, settings: { ...f.settings, ...a.patch } } : f)),
          ),
        },
        a.key ?? `settings:${a.id}:${Object.keys(a.patch).join(',')}`,
      );
    case 'renameField': {
      // Rewrites every reference: logic operands/targets, recall tokens, settings (reply-to, autoresponder).
      const swap = <T>(v: T): T =>
        JSON.parse(
          JSON.stringify(v)
            .replaceAll(`"${a.from}"`, `"${a.to}"`)
            .replaceAll(`{{answer:${a.from}}}`, `{{answer:${a.to}}}`)
            .replaceAll(`{{answer:${a.from}|`, `{{answer:${a.to}|`),
        ) as T;
      const draft = swap({ ...s.draft, fields: fields.map((f) => (f.id === a.from ? { ...f, id: a.to } : f)) });
      return change(s, { draft, settings: swap(s.settings), selectedId: a.to });
    }
    case 'removeField': {
      const i = fields.findIndex((f) => f.id === a.id);
      if (i < 0) return s;
      // rules stop using it, and questions only those rules could show are shown again
      const draft = removeFieldDraft(s.draft, a.id);
      const next = draft.fields;
      const selectedId = s.selectedId === a.id ? (next[i]?.id ?? next[i - 1]?.id ?? null) : s.selectedId;
      return change(s, { draft, selectedId });
    }
    case 'restoreField': {
      const draft = restoreFieldDraft(s.draft, a.restore);
      return draft ? change(s, { draft, selectedId: a.restore.field.id }) : s;
    }
    case 'removeRule':
      return s.draft.logic.some((r) => r.id === a.id) ? change(s, { draft: removeRuleDraft(s.draft, a.id).def }) : s;
    case 'restoreRule': {
      const draft = restoreRuleDraft(s.draft, a.rule, a.index, a.rehide);
      return draft ? change(s, { draft }) : s;
    }
    case 'duplicateField': {
      const i = fields.findIndex((f) => f.id === a.id);
      const src = fields[i];
      if (!src) return s;
      const label = src.label ? `${src.label} (copy)` : src.label;
      const copy = { ...structuredClone(src), id: newFieldId(), label };
      const list = [...fields];
      list.splice(i + 1, 0, copy);
      return change(s, { draft: withFields(s, list), selectedId: copy.id });
    }
    case 'moveField': {
      if (a.from === a.to || a.to < 0 || a.to >= fields.length) return s;
      const list = [...fields];
      const [item] = list.splice(a.from, 1);
      if (!item) return s;
      list.splice(a.to, 0, item);
      return change(s, { draft: withFields(s, list) });
    }
    case 'setDisplay':
      return change(s, { draft: { ...s.draft, display: { ...s.draft.display, ...a.patch } } }, a.key ?? null);
    case 'setEndings':
      return change(s, { draft: { ...s.draft, endings: a.endings } }, a.key ?? null);
    case 'setLogic':
      return change(s, { draft: { ...s.draft, logic: a.logic } }, a.key ?? null);
    case 'setFormSettings':
      return change(s, { settings: { ...s.settings, ...a.patch } as FormSettings }, a.key ?? null);
    case 'setTitle':
      return change(s, { title: a.title }, 'title');
    case 'setSlug':
      return change(s, { slug: a.slug }, 'slug');
    case 'replaceDraft':
      return change(s, { draft: a.draft, selectedId: a.draft.fields[0]?.id ?? null });
    case 'undo': {
      const prev = s.past[s.past.length - 1];
      if (!prev) return s;
      return {
        ...s,
        ...prev,
        past: s.past.slice(0, -1),
        future: [snap(s), ...s.future],
        dirty: true,
        version: s.version + 1,
        lastKey: null,
      };
    }
    case 'redo': {
      const next = s.future[0];
      if (!next) return s;
      return {
        ...s,
        ...next,
        past: [...s.past, snap(s)],
        future: s.future.slice(1),
        dirty: true,
        version: s.version + 1,
        lastKey: null,
      };
    }
    case 'saved':
      return { ...s, revision: a.revision, dirty: s.version !== a.version };
    case 'published':
      return {
        ...s,
        revision: a.revision,
        publishedRev: a.rev,
        status: s.status === 'closed' ? 'closed' : 'published',
        frozenIds: s.draft.fields.map((f) => f.id),
        unpublished: false,
        live: s.draft,
      };
  }
}
