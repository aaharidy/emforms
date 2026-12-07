/**
 * Palette
 *
 * "Add question": a popover with grouped types, anchored to the button. A type is added after the selected question;
 * Esc closes and returns focus to the button.
 */

/**
 * External Dependencies
 */
import { Button, Popover } from '@cloudflare/kumo';
import { Plus } from '@phosphor-icons/react';
import { type ReactElement, useCallback } from 'react';

/**
 * Internal Dependencies
 */
import type { FieldTypeId } from '@emforms/schema';
import { newField, typeName } from '@/admin/builder/fields';
import { t } from '@/admin/lib/i18n';
import { defined } from '@/admin/lib/props';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { PaletteList } from './palette-list';

/** Adds a question after the selected one, announces its number and focuses its row. */
export function useAddQuestion(): (type: FieldTypeId) => void {
  const { state, dispatch, announce } = useBuilder();
  return useCallback(
    (type: FieldTypeId) => {
      const field = newField(type);
      const after = state.draft.fields.some((f) => f.id === state.selectedId) ? state.selectedId : null;
      dispatch({ type: 'addField', fieldType: type, afterId: after, field });
      const fields = [...state.draft.fields];
      const at = after ? fields.findIndex((f) => f.id === after) + 1 : fields.length;
      fields.splice(at, 0, field);
      announce(t('announce.added', { label: typeName(type), num: spineNumbers(fields).get(field.id) ?? '' }));
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(`[data-field-id="${field.id}"] [data-testid="emforms-outline-select"]`)
          ?.focus(),
      );
    },
    [state.draft.fields, state.selectedId, dispatch, announce],
  );
}

/** "Adds after 04" for the selected question, or "Adds at the end". */
export function useWhere(): string {
  const { state } = useBuilder();
  const num = state.selectedId ? spineNumbers(state.draft.fields).get(state.selectedId) : undefined;
  return num ? t('palette.where', { num }) : t('palette.whereEnd');
}

/**
 * Palette Props
 */
export interface PaletteProps {
  /**
   * Popover open.
   */
  open: boolean;

  /**
   * Opens or closes the popover.
   */
  onOpenChange: (open: boolean) => void;
}

/** Renders the Add question button and its popover. */
export function Palette({ open, onOpenChange }: PaletteProps): ReactElement {
  const add = useAddQuestion();
  const where = useWhere();
  return (
    <div className="emf-admin-palette-bar">
      <Popover open={open} onOpenChange={onOpenChange}>
        <Popover.Trigger
          render={(props) => (
            <Button
              {...defined(props)}
              variant="secondary"
              className="emf-admin-palette__toggle"
              icon={<Plus size={16} aria-hidden="true" />}
              data-testid="emforms-add-question"
            >
              {t('palette.open')}
            </Button>
          )}
        />
        <Popover.Content side="right" align="end" sideOffset={8} className="emf-admin-palette-pop">
          <Popover.Title className="emf-admin-sr">{t('palette.title')}</Popover.Title>
          <PaletteList
            where={where}
            onAdd={(type) => {
              add(type);
              onOpenChange(false);
            }}
          />
        </Popover.Content>
      </Popover>
    </div>
  );
}

export default Palette;
