/**
 * Outline
 *
 * The question spine: sortable rows (pointer drag or keyboard), endings, and the Add question palette.
 */

/**
 * External Dependencies
 */
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { type ReactElement, useCallback, useMemo, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { typeName } from '@/admin/builder/fields';
import { holdFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { buildSpine, spineNumbers } from '@/admin/lib/spine';
import type { LogicRule } from '@emforms/schema';
import { useBuilder } from '../../../context';
import { showUndoToast, unhiddenNote } from '../../../hooks/undo-toast';
import { shownByRules } from '../../../state/logic-cleanup';
import { fieldRestore } from '../../../state/removal';
import { Palette } from '../palette';
import { buildAnnouncements, posOf, questionTotal, screenReaderInstructions } from './announcements';
import { DeleteQuestionDialog, fieldUses } from './delete-question';
import { EndingsList } from './endings-list';
import { OutlineRow } from './outline-row';

/** Field ids used anywhere in the logic. */
export function idsInLogic(rules: readonly LogicRule[]): Set<string> {
  const out = new Set<string>();
  JSON.stringify(rules, (key, value) => {
    if (['field', 'show', 'hide', 'jump', 'ending', 'at'].includes(key) && typeof value === 'string') out.add(value);
    return value;
  });
  return out;
}

/** Focuses a row's control after React commits. */
function focusLater(selector: string): void {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
}

/**
 * Outline Props
 */
export interface OutlineProps {
  /**
   * Called after a question is picked (phones switch to its settings).
   */
  onPick?: () => void;
}

/** Renders the outline. */
export function Outline({ onPick }: OutlineProps = {}): ReactElement {
  const { state, dispatch, readOnly, announce } = useBuilder();
  const fields = state.draft.fields;
  const spine = useMemo(() => buildSpine(fields), [fields]);
  const numbers = useMemo(() => spineNumbers(fields), [fields]);
  const logicIds = useMemo(() => idsInLogic(state.draft.logic), [state.draft.logic]);
  const shown = useMemo(() => shownByRules(state.draft.logic), [state.draft.logic]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const ref = useRef(fields);
  ref.current = fields;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const announcements = useMemo(() => buildAnnouncements(() => ref.current), []);

  /** Moves one step and keeps focus on the grip. */
  const onStep = useCallback(
    (index: number, step: -1 | 1) => {
      const field = fields[index];
      const to = index + step;
      if (!field || to < 0 || to >= fields.length) return;
      dispatch({ type: 'moveField', from: index, to });
      const moved = [...fields];
      moved.splice(index, 1);
      moved.splice(to, 0, field);
      announce(
        t('announce.moved', {
          label: field.label || typeName(field.type),
          pos: posOf(field.id, moved),
          total: questionTotal(moved),
        }),
      );
      focusLater(`[data-field-id="${field.id}"] [data-testid="emforms-outline-grip"]`);
    },
    [fields, dispatch, announce],
  );

  /** Deletes after the confirm, cleans its rules, moves focus to a neighbour and offers Undo (once). */
  const removeNow = useCallback(
    (id: string) => {
      const i = fields.findIndex((f) => f.id === id);
      const field = fields[i];
      const restore = fieldRestore(state.draft, id);
      if (!field || !restore) return;
      const num = numbers.get(id);
      dispatch({ type: 'removeField', id });
      const label = field.label || typeName(field.type);
      announce(t('announce.removed', { label }));
      const notes = [
        restore.rules.length ? t('care.q.rulesChanged') : '',
        restore.rehide.length ? unhiddenNote(restore.rehide, numbers) : '',
      ].filter(Boolean);
      showUndoToast({
        title: num ? t('delete.q.done', { num }) : t('delete.q.doneNoNum'),
        ...(notes.length ? { description: notes.join(' ') } : {}),
        onUndo: () => {
          dispatch({ type: 'restoreField', restore });
          if (num) announce(t('care.restored.q', { num }));
          holdFocus(() =>
            document.querySelector<HTMLElement>(`[data-field-id="${field.id}"] [data-testid="emforms-outline-select"]`),
          );
        },
      });
      const next = fields[i + 1] ?? fields[i - 1];
      focusLater(
        next
          ? `[data-field-id="${next.id}"] [data-testid="emforms-outline-select"]`
          : '[data-testid="emforms-add-question"]',
      );
    },
    [fields, numbers, dispatch, announce, state.draft],
  );

  /** Duplicate, delete (asks first) or open the palette below a row. */
  const onAction = useCallback(
    (id: string, action: 'duplicate' | 'delete' | 'addBelow') => {
      if (!fields.some((f) => f.id === id)) return;
      if (action === 'addBelow') {
        dispatch({ type: 'select', id });
        setPaletteOpen(true);
        return;
      }
      if (action === 'delete') {
        // Never published and used by nothing: delete at once, Undo is enough. Otherwise ask first.
        const uses = fieldUses(id, state.draft, state.settings);
        if (!state.frozenIds.includes(id) && uses.rules === 0 && uses.other === 0) removeNow(id);
        else setDeleting(id);
        return;
      }
      dispatch({ type: 'duplicateField', id });
      // The reducer selects the copy; focus its row once it is in the list.
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            '[data-testid="emforms-outline-row"][data-selected] [data-testid="emforms-outline-select"]',
          )
          ?.focus(),
      );
    },
    [fields, dispatch, removeNow, state.draft, state.settings, state.frozenIds],
  );

  /** Reorders after a drag. */
  const onDragEnd = useCallback(
    (e: DragEndEvent) => {
      const list = ref.current;
      const from = list.findIndex((f) => f.id === e.active.id);
      const to = list.findIndex((f) => f.id === e.over?.id);
      if (from !== -1 && to !== -1 && from !== to) dispatch({ type: 'moveField', from, to });
    },
    [dispatch],
  );

  return (
    <section className="emf-admin-pane emf-admin-outline" aria-labelledby="emf-outline-h">
      <header className="emf-admin-pane__head">
        <h2 id="emf-outline-h" className="emf-admin-pane__title">
          {t('outline.title')}{' '}
          <span className="emf-admin-count">{spine.filter((s) => s.number && s.number !== 'H').length}</span>
        </h2>
      </header>
      <div className="emf-admin-pane__body">
        {fields.length === 0 ? (
          <div className="emf-admin-outline__empty" data-testid="emforms-outline-empty">
            <p className="emf-admin-strong">{t('outline.empty.title')}</p>
            <p className="emf-admin-muted">{t('outline.empty')}</p>
          </div>
        ) : null}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{ announcements, screenReaderInstructions }}
        >
          <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
            <ol className="emf-admin-orows" data-testid="emforms-outline">
              {spine.map((s) => (
                <OutlineRow
                  key={s.field.id}
                  field={s.field}
                  number={s.number}
                  numbers={numbers}
                  index={s.index}
                  total={fields.length}
                  selected={state.selectedId === s.field.id}
                  hasLogic={logicIds.has(s.field.id)}
                  hidden={s.field.hiddenByDefault ? (shown.has(s.field.id) ? 'rule' : 'stranded') : 'none'}
                  readOnly={readOnly}
                  onSelect={(id) => {
                    dispatch({ type: 'select', id });
                    onPick?.();
                  }}
                  onStep={onStep}
                  onAction={onAction}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        {!readOnly && fields.length ? <Palette open={paletteOpen} onOpenChange={setPaletteOpen} /> : null}
        <EndingsList collapsed={fields.length === 0} onPick={onPick} />
      </div>
      <DeleteQuestionDialog
        field={fields.find((f) => f.id === deleting) ?? null}
        def={state.draft}
        settings={state.settings}
        published={state.publishedRev !== null}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) removeNow(deleting);
          setDeleting(null);
        }}
      />
    </section>
  );
}

export default Outline;
