/**
 * core/choice (builder)
 *
 * Display, multiple, Other, shuffle, and the answers list (add, rename, move, remove).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { ArrowDown, ArrowUp, ListChecks, Plus, X } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { ChoiceOption, ChoiceSettings } from '@emforms/schema';
import { newOptionId } from '@/admin/lib/ids';
import { t } from '@/admin/lib/i18n';
import { SelectControl, SwitchControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Moves one item in a list. */
function move<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  if (item !== undefined) out.splice(to, 0, item);
  return out;
}

/** Answers list editor. */
function OptionsEditor({
  options,
  onChange,
  readOnly,
}: {
  options: ChoiceOption[];
  onChange: (o: ChoiceOption[]) => void;
  readOnly: boolean;
}): ReactElement {
  return (
    <fieldset className="emf-admin-fieldset">
      <legend className="emf-admin-label">{t('set.options')}</legend>
      <ol className="emf-admin-options">
        {options.map((o, i) => {
          const n = i + 1;
          return (
            <li key={o.id} className="emf-admin-options__row">
              <span className="emf-admin-options__key" aria-hidden="true">
                {String.fromCharCode(65 + (i % 26))}
              </span>
              <input
                className="emf-admin-input"
                aria-label={t('set.option.label', { n })}
                value={o.label}
                disabled={readOnly}
                onChange={(e) =>
                  onChange(options.map((x) => (x.id === o.id ? { ...x, label: e.currentTarget.value } : x)))
                }
                data-testid="emforms-option-input"
              />
              <Button
                variant="ghost"
                size="base"
                shape="square"
                aria-label={t('set.option.up', { n })}
                disabled={readOnly || i === 0}
                onClick={() => onChange(move(options, i, i - 1))}
              >
                <ArrowUp size={14} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="base"
                shape="square"
                aria-label={t('set.option.down', { n })}
                disabled={readOnly || i === options.length - 1}
                onClick={() => onChange(move(options, i, i + 1))}
              >
                <ArrowDown size={14} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="base"
                shape="square"
                aria-label={t('set.option.remove', { n, label: o.label })}
                disabled={readOnly || options.length <= 1}
                onClick={() => onChange(options.filter((x) => x.id !== o.id))}
              >
                <X size={14} aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ol>
      <Button
        variant="secondary"
        size="base"
        icon={<Plus size={14} aria-hidden="true" />}
        disabled={readOnly}
        onClick={() =>
          onChange([...options, { id: newOptionId(), label: t('default.option', { n: options.length + 1 }) }])
        }
      >
        {t('set.option.add')}
      </Button>
    </fieldset>
  );
}

/** Settings panel. */
function ChoicePanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<ChoiceSettings>(field);
  return (
    <>
      <OptionsEditor options={s.options ?? []} readOnly={readOnly} onChange={(options) => onSettings({ options })} />
      <SelectControl
        label={t('set.display')}
        value={s.display ?? 'radio'}
        disabled={readOnly}
        options={(['radio', 'dropdown', 'cards'] as const).map((v) => ({ value: v, label: t(`set.display.${v}`) }))}
        onChange={(display) => onSettings({ display })}
      />
      <SwitchControl
        label={t('set.multiple')}
        checked={Boolean(s.multiple)}
        disabled={readOnly}
        onChange={(multiple) => onSettings({ multiple })}
      />
      <SwitchControl
        label={t('set.allowOther')}
        checked={Boolean(s.allowOther)}
        disabled={readOnly}
        onChange={(allowOther) => onSettings({ allowOther })}
      />
      <SwitchControl
        label={t('set.randomize')}
        checked={Boolean(s.randomize)}
        disabled={readOnly}
        onChange={(randomize) => onSettings({ randomize })}
      />
    </>
  );
}

/** Builder definition. */
export const choiceUi: FieldUi = {
  type: 'core/choice',
  icon: ListChecks,
  keywords: 'choice radio checkbox select dropdown options multiple',
  defaults: () => ({
    label: t('default.core/choice'),
    settings: {
      display: 'radio',
      multiple: false,
      options: [1, 2, 3].map((n) => ({ id: newOptionId(), label: t('default.option', { n }) })),
    },
  }),
  Settings: ChoicePanel,
};
