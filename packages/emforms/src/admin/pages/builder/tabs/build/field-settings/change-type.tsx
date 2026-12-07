/**
 * Change Type
 *
 * A menu in the settings head that swaps a question for a close type (text family, opinion family). Text, required
 * and description stay; type settings reset. Only before the first publish, so stored answers keep their shape.
 */

/**
 * External Dependencies
 */
import { Button, DropdownMenu } from '@cloudflare/kumo';
import { CaretDown } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { Field, FieldTypeId } from '@emforms/schema';
import { fieldUi, newField, typeName } from '@/admin/builder/fields';
import { holdFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../../context';

/** Types that can turn into each other. */
const FAMILIES: ReadonlyArray<readonly string[]> = [
  ['core/short_text', 'core/long_text', 'core/email', 'core/phone', 'core/url'],
  ['core/rating', 'core/nps', 'core/scale'],
];

/** Close types a field can switch to (empty: none). */
export function compatibleTypes(type: FieldTypeId): FieldTypeId[] {
  const family = FAMILIES.find((f) => f.includes(type));
  return family ? (family.filter((x) => x !== type) as FieldTypeId[]) : [];
}

/** The field as another type: same id and text, the new type's defaults for the rest. */
export function convertField(field: Field, type: FieldTypeId): Field {
  const fresh = newField(type);
  return {
    ...fresh,
    id: field.id,
    label: field.label,
    ...(field.description ? { description: field.description } : {}),
    ...(field.required ? { required: true } : {}),
    ...(field.hiddenByDefault ? { hiddenByDefault: true } : {}),
  } as Field;
}

/**
 * Change Type Props
 */
export interface ChangeTypeProps {
  /**
   * The field.
   */
  field: Field;

  /**
   * Replaces the field.
   */
  onChange: (next: Field) => void;
}

/** Renders the menu (nothing when no close type exists); a change is announced and focus stays on the menu button. */
export function ChangeType({ field, onChange }: ChangeTypeProps): ReactElement | null {
  const { state, announce } = useBuilder();
  const options = compatibleTypes(field.type);
  if (!options.length) return null;
  /** Swaps the type, says so, and keeps focus on the button. */
  const pick = (type: FieldTypeId): void => {
    onChange(convertField(field, type));
    const num = spineNumbers(state.draft.fields).get(field.id) ?? '';
    announce(t('care.typeChanged', { num, type: typeName(type) }));
    holdFocus(() => document.querySelector<HTMLElement>('[data-testid="emforms-change-type"]'), 30);
  };
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button variant="ghost" size="base" data-testid="emforms-change-type">
            {t('settings.changeType')}
            <CaretDown size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenu.Content>
        {options.map((type) => {
          const Icon = fieldUi(type).icon;
          return (
            <DropdownMenu.Item key={type} onClick={() => pick(type)}>
              <span className="emf-admin-menuitem">
                <Icon size={16} aria-hidden="true" />
                {typeName(type)}
              </span>
            </DropdownMenu.Item>
          );
        })}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

export default ChangeType;
