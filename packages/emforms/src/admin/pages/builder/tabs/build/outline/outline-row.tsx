/**
 * Outline Row
 *
 * One question: grip (drag, or ↑/↓ to move), select button with the spine number, and an actions menu.
 */

/**
 * External Dependencies
 */
import { Button, DropdownMenu } from '@cloudflare/kumo';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DotsSixVertical, DotsThree, EyeSlash, GitBranch } from '@phosphor-icons/react';
import type { KeyboardEvent, ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';
import { fieldUi } from '@/admin/builder/fields';
import { SpineChip } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { labelText } from '@/admin/lib/spine';
import { RecallText } from './recall-text';

/**
 * Outline Row Props
 */
export interface OutlineRowProps {
  /**
   * The field.
   */
  field: Field;

  /**
   * Spine number (`03`, `H`) or null for page breaks.
   */
  number: string | null;

  /**
   * Spine numbers of the form (recall tokens in labels).
   */
  numbers: ReadonlyMap<string, string>;

  /**
   * Zero-based position.
   */
  index: number;

  /**
   * Fields in the form.
   */
  total: number;

  /**
   * Selected in the builder.
   */
  selected: boolean;

  /**
   * A logic rule uses this field.
   */
  hasLogic: boolean;

  /**
   * Hidden until a rule shows it: `rule` when some rule does, `stranded` when none does (visitors never see it).
   * @default 'none'
   */
  hidden?: 'none' | 'rule' | 'stranded';

  /**
   * Read-only.
   */
  readOnly: boolean;

  /**
   * Selects the field.
   */
  onSelect: (id: string) => void;

  /**
   * Moves by one step.
   */
  onStep: (index: number, step: -1 | 1) => void;

  /**
   * Duplicates, deletes or opens the palette below.
   */
  onAction: (id: string, action: 'duplicate' | 'delete' | 'addBelow') => void;
}

/** Renders one row. */
export function OutlineRow(props: OutlineRowProps): ReactElement {
  const { field, number, numbers, index, total, selected, readOnly } = props;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: field.id,
    disabled: readOnly,
  });
  const Icon = fieldUi(field.type).icon;
  const label = labelText(field.label, numbers).replace(/[.?!:]+$/, '') || t('outline.untitled');
  const num = number ?? t('outline.page', { n: '' }).trim();
  /** ↑/↓ on the grip moves the row without starting a drag. */
  const onGripKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (isDragging) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      props.onStep(index, e.key === 'ArrowUp' ? -1 : 1);
    }
  };
  // Computed drag position is the one allowed inline style.
  const style = { transform: CSS.Transform.toString(transform), transition };
  const isBreak = field.type === 'core/page_break';
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`emf-admin-orow${isBreak ? ' emf-admin-orow--break' : ''}`}
      data-selected={selected || undefined}
      data-dragging={isDragging || undefined}
      data-field-id={field.id}
      data-testid="emforms-outline-row"
    >
      {!readOnly ? (
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="emf-admin-grip"
          {...attributes}
          {...listeners}
          onKeyDown={(e) => {
            onGripKey(e);
            if (!e.defaultPrevented) listeners?.onKeyDown?.(e);
          }}
          aria-label={t('outline.handle', { num, label })}
          data-testid="emforms-outline-grip"
        >
          <DotsSixVertical size={16} aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        className="emf-admin-orow__main"
        aria-pressed={selected}
        aria-label={t('outline.select', { num, label })}
        onClick={() => props.onSelect(field.id)}
        onKeyDown={(e) => {
          // Delete / Backspace on a focused row deletes it (with a confirm and an Undo toast).
          if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly) {
            e.preventDefault();
            props.onAction(field.id, 'delete');
          }
        }}
        data-testid="emforms-outline-select"
      >
        {isBreak ? (
          <span className="emf-admin-orow__break">{(field.settings as { title?: string }).title || label}</span>
        ) : (
          <>
            <SpineChip label={number ?? ''} kind={selected ? 'selected' : number === 'H' ? 'page' : 'question'} />
            <Icon size={16} aria-hidden="true" className="emf-admin-orow__icon" />
            <span className="emf-admin-orow__label" title={label}>
              {field.label ? <RecallText text={field.label} numbers={numbers} /> : t('outline.untitled')}
            </span>
            {field.required ? (
              <span className="emf-admin-orow__req" title={t('outline.required')}>
                *<span className="emf-admin-sr">{t('outline.required')}</span>
              </span>
            ) : null}
            {props.hidden && props.hidden !== 'none' ? (
              <span
                className="emf-admin-orow__hidden"
                data-stranded={props.hidden === 'stranded' || undefined}
                title={props.hidden === 'stranded' ? t('care.hidden.stranded.title') : t('settings.hiddenByDefault')}
                data-testid="emforms-outline-hidden"
              >
                <EyeSlash size={14} aria-hidden="true" />
                <span className="emf-admin-sr">
                  {props.hidden === 'stranded' ? t('care.hidden.stranded.title') : t('care.hidden.tag')}
                </span>
              </span>
            ) : null}
            {props.hasLogic ? (
              <GitBranch size={14} className="emf-admin-orow__logic" aria-label={t('outline.logicTag')} />
            ) : null}
          </>
        )}
      </button>
      {!readOnly ? (
        <DropdownMenu>
          <DropdownMenu.Trigger
            render={
              <Button
                variant="ghost"
                size="base"
                shape="square"
                aria-label={t('outline.menu', { num, label })}
                className="emf-admin-orow__menu"
              >
                <DotsThree size={18} weight="bold" aria-hidden="true" />
              </Button>
            }
          />
          <DropdownMenu.Content>
            <DropdownMenu.Item onClick={() => props.onAction(field.id, 'addBelow')}>
              {t('outline.addBelow')}
            </DropdownMenu.Item>
            <DropdownMenu.Item onClick={() => props.onAction(field.id, 'duplicate')}>
              {t('outline.duplicate')}
            </DropdownMenu.Item>
            <DropdownMenu.Item disabled={index === 0} onClick={() => props.onStep(index, -1)}>
              {t('outline.moveUpShort')}
            </DropdownMenu.Item>
            <DropdownMenu.Item disabled={index === total - 1} onClick={() => props.onStep(index, 1)}>
              {t('outline.moveDownShort')}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item variant="danger" onClick={() => props.onAction(field.id, 'delete')}>
              {t('outline.delete')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      ) : null}
    </li>
  );
}

export default OutlineRow;
