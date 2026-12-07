/**
 * Advanced Field Settings
 *
 * Width (classic), field id (frozen after the first publish), personal data, hidden until shown.
 */

/**
 * External Dependencies
 */
import { type ReactElement, useEffect, useState } from 'react';

/**
 * Internal Dependencies
 */
import { ID_PATTERN, RESERVED_IDS } from '@emforms/schema';
import type { Field } from '@emforms/schema';
import { SelectControl, SwitchControl, TextControl } from '@/admin/builder/controls';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../../context';

/**
 * Advanced Settings Props
 */
export interface AdvancedSettingsProps {
  /**
   * The field.
   */
  field: Field;
}

/** Problem with a proposed id, or null. */
export function idProblem(id: string, others: readonly Field[]): string | null {
  if (!ID_PATTERN.test(id) || RESERVED_IDS.includes(id)) return t('settings.id.invalid');
  if (others.some((f) => f.id === id)) return t('settings.id.taken');
  return null;
}

/** Renders the advanced section. */
export function AdvancedSettings({ field }: AdvancedSettingsProps): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const frozen = state.frozenIds.includes(field.id);
  const [id, setId] = useState(field.id);
  useEffect(() => setId(field.id), [field.id]);
  const others = state.draft.fields.filter((f) => f.id !== field.id);
  const problem = id === field.id ? null : idProblem(id, others);
  /** Commits a valid id and updates the selection. */
  const commitId = (): void => {
    if (problem || id === field.id) return;
    dispatch({ type: 'renameField', from: field.id, to: id });
  };
  const takesAnswer = !['core/statement', 'core/page_break'].includes(field.type);
  return (
    <details className="emf-admin-details">
      <summary className="emf-admin-details__summary">{t('settings.advanced')}</summary>
      <div className="emf-admin-stack">
        {state.draft.display.mode === 'classic' && field.type !== 'core/page_break' ? (
          <SelectControl
            label={t('settings.width')}
            value={field.width ?? 'full'}
            disabled={readOnly}
            options={[
              { value: 'full', label: t('settings.width.full') },
              { value: 'half', label: t('settings.width.half') },
            ]}
            onChange={(width) => dispatch({ type: 'updateField', id: field.id, patch: { width } })}
          />
        ) : null}
        <TextControl
          onBlur={commitId}
          mono
          label={t('settings.id')}
          help={frozen ? t('settings.id.frozen') : t('settings.id.help')}
          error={problem}
          value={id}
          maxLength={31}
          disabled={readOnly || frozen}
          onChange={setId}
          testId="emforms-field-id"
        />
        {takesAnswer ? (
          <>
            <SwitchControl
              label={t('settings.pii')}
              help={t('settings.pii.help')}
              checked={Boolean(field.pii)}
              disabled={readOnly}
              onChange={(pii) => dispatch({ type: 'updateField', id: field.id, patch: { pii } })}
            />
            <SwitchControl
              label={t('settings.hiddenByDefault')}
              checked={Boolean(field.hiddenByDefault)}
              disabled={readOnly}
              onChange={(hiddenByDefault) =>
                dispatch({ type: 'updateField', id: field.id, patch: { hiddenByDefault } })
              }
            />
          </>
        ) : null}
      </div>
    </details>
  );
}

export default AdvancedSettings;
