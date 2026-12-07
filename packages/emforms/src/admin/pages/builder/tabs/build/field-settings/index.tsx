/**
 * Field Settings Panel
 *
 * Question text (with recall), description, required, type settings, logic summary and advanced options.
 */

/**
 * External Dependencies
 */
import { GitBranch, WarningCircle } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { SwitchControl, TextControl } from '@/admin/builder/controls';
import { fieldUi, typeName } from '@/admin/builder/fields';
import { PageLink, SpineChip } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../../context';
import type { IssueMap } from '../../../hooks/use-issues';
import { fieldLogicText } from '../../../logic-text';
import type { Patch } from '../../../state';
import { endingSelection } from '../outline/endings-list';
import { AdvancedSettings } from './advanced';
import { ChangeType } from './change-type';
import { EndingSettings } from './ending-settings';
import { RecallPicker } from './recall-picker';
import { StrandedNote } from './stranded-note';

/**
 * Field Settings Props
 */
export interface FieldSettingsProps {
  /**
   * Live issues of the draft.
   */
  issues: IssueMap;
}

/** Types without the required switch. */
const NO_REQUIRED = new Set(['core/statement', 'core/page_break', 'core/hidden']);

/** Renders the panel for the selected field or ending. */
export function FieldSettings({ issues }: FieldSettingsProps): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const { draft, selectedId } = state;
  const endingIndex = draft.endings.findIndex((e) => endingSelection(e.id) === selectedId);
  if (endingIndex >= 0) return <EndingSettings index={endingIndex} issues={issues} />;
  const index = draft.fields.findIndex((f) => f.id === selectedId);
  const field = draft.fields[index];
  if (!field) {
    return (
      <section className="emf-admin-pane emf-admin-settings" aria-label={t('settings.question')}>
        <p className="emf-admin-muted emf-admin-pad">{t('settings.none')}</p>
      </section>
    );
  }
  const ui = fieldUi(field.type);
  const num = spineNumbers(draft.fields).get(field.id) ?? '';
  const problems = issues.get(`fields.${index}`) ?? [];
  const logic = fieldLogicText(field.id, draft);
  const update = (patch: Patch<typeof field>, key?: string) =>
    dispatch({ type: 'updateField', id: field.id, patch, ...(key ? { key } : {}) });
  const isBreak = field.type === 'core/page_break';
  return (
    <section
      className="emf-admin-pane emf-admin-settings"
      aria-labelledby="emf-settings-h"
      data-testid="emforms-field-settings"
    >
      <header className="emf-admin-pane__head">
        <h2 id="emf-settings-h" className="emf-admin-pane__title">
          {num ? <SpineChip label={num} kind="selected" /> : null}
          <ui.icon size={16} aria-hidden="true" />
          <span className="emf-admin-pane__name">{typeName(field.type)}</span>
        </h2>
        {!readOnly && !state.frozenIds.includes(field.id) ? (
          <ChangeType field={field} onChange={(next) => dispatch({ type: 'updateField', id: field.id, patch: next })} />
        ) : null}
      </header>
      <div className="emf-admin-pane__body emf-admin-fs">
        {problems.length ? (
          <ul className="emf-admin-issues" aria-label={t('publish.blocked')}>
            {problems.map((p) => (
              <li
                key={`${p.code}:${p.path.join('.')}`}
                className={p.level === 'warning' ? 'emf-admin-warn-text' : 'emf-admin-error-text'}
              >
                <WarningCircle size={14} aria-hidden="true" /> {p.message}
              </li>
            ))}
          </ul>
        ) : null}
        <section className="emf-admin-fs__sec emf-admin-fs__question" aria-label={t('settings.question')}>
          {!isBreak ? (
            <TextControl
              multiline
              label={t('settings.question')}
              help={t('settings.question.help')}
              value={field.label}
              maxLength={2000}
              disabled={readOnly}
              onChange={(label) => update({ label }, `label:${field.id}`)}
              testId="emforms-field-label"
              extra={
                !readOnly ? (
                  <RecallPicker
                    fields={draft.fields}
                    fieldId={field.id}
                    onInsert={(tok) => update({ label: `${field.label}${tok}` })}
                  />
                ) : undefined
              }
            />
          ) : null}
          {!isBreak && field.type !== 'core/hidden' ? (
            <TextControl
              label={`${t('settings.description')} ${t('common.optional')}`}
              placeholder={t('settings.description.placeholder')}
              value={field.description ?? ''}
              disabled={readOnly}
              onChange={(v) => update({ description: v || undefined }, `desc:${field.id}`)}
            />
          ) : null}
          {!NO_REQUIRED.has(field.type) ? (
            <SwitchControl
              label={t('settings.required')}
              checked={Boolean(field.required)}
              disabled={readOnly}
              onChange={(required) => update({ required })}
              testId="emforms-field-required"
            />
          ) : null}
        </section>
        {ui.Settings ? (
          <fieldset className="emf-admin-fs__sec emf-admin-fieldset">
            <legend className="emf-admin-fs__head">{t('settings.answer')}</legend>
            <ui.Settings
              field={field}
              readOnly={readOnly}
              onSettings={(patch) => dispatch({ type: 'updateSettings', id: field.id, patch })}
            />
          </fieldset>
        ) : null}
        {!isBreak ? (
          <div className="emf-admin-fs__sec emf-admin-logic-summary">
            <h3 className="emf-admin-fs__head">{t('settings.logic')}</h3>
            <StrandedNote field={field} />
            {logic.length ? (
              <ul>
                {logic.map((line) => (
                  <li key={line}>
                    <GitBranch size={14} aria-hidden="true" /> {line}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="emf-admin-muted">{t('settings.logic.none')}</p>
            )}
            <PageLink to="/edit" query={{ form: state.formId, tab: 'logic' }}>
              {t('settings.logic.open')}
            </PageLink>
          </div>
        ) : null}
        <div className="emf-admin-fs__sec">
          <AdvancedSettings field={field} />
        </div>
      </div>
    </section>
  );
}

export default FieldSettings;
