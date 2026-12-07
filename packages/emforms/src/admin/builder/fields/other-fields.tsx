/**
 * core/consent, core/file, core/hidden, core/statement, core/page_break (builder)
 */

/**
 * External Dependencies
 */
import { CheckSquare, EyeSlash, Paperclip, Quotes, Scissors } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { type FileSettings, type HiddenSettings, MAX_FILE_BYTES, MIB, type StatementSettings } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { NumberControl, SelectControl, TextControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Consent panel. */
function ConsentPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<{ text: string }>(field);
  return (
    <TextControl
      multiline
      label={t('set.consentText')}
      help={t('set.consentText.help')}
      value={s.text ?? ''}
      disabled={readOnly}
      onChange={(text) => onSettings({ text })}
    />
  );
}

/** File panel. */
function FilePanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<FileSettings>(field);
  return (
    <>
      <TextControl
        label={t('set.accept')}
        help={t('set.accept.help')}
        value={(s.accept ?? []).join(', ')}
        disabled={readOnly}
        onChange={(v) =>
          onSettings({
            accept: v
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
          })
        }
      />
      <div className="emf-admin-grid-2">
        <NumberControl
          label={t('set.maxMiB')}
          help={t('set.maxMiB.help')}
          value={Math.round((s.maxBytes ?? MAX_FILE_BYTES) / MIB)}
          min={1}
          max={8}
          disabled={readOnly}
          onChange={(v) => onSettings({ maxBytes: Math.min(8, Math.max(1, v ?? 8)) * MIB })}
        />
        <NumberControl
          label={t('set.maxFiles')}
          value={s.maxFiles ?? 1}
          min={1}
          max={10}
          disabled={readOnly}
          onChange={(v) => onSettings({ maxFiles: v ?? 1 })}
        />
      </div>
    </>
  );
}

/** Hidden field panel. */
function HiddenPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<HiddenSettings>(field);
  const source = s.source ?? 'query';
  return (
    <>
      <SelectControl
        label={t('set.hiddenSource')}
        value={source}
        disabled={readOnly}
        options={[
          { value: 'query', label: t('set.hiddenSource.query') },
          { value: 'static', label: t('set.hiddenSource.static') },
        ]}
        onChange={(v) => onSettings({ source: v })}
      />
      {source === 'query' ? (
        <TextControl
          mono
          label={t('set.param')}
          value={s.param ?? ''}
          disabled={readOnly}
          onChange={(param) => onSettings({ param })}
        />
      ) : (
        <TextControl
          label={t('set.defaultValue')}
          value={s.defaultValue ?? ''}
          disabled={readOnly}
          onChange={(defaultValue) => onSettings({ defaultValue })}
        />
      )}
    </>
  );
}

/** Statement panel. */
function StatementPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<StatementSettings>(field);
  return (
    <>
      <TextControl
        multiline
        label={t('set.statementBody')}
        placeholder={t('default.core/statement.body')}
        value={s.body ?? ''}
        disabled={readOnly}
        onChange={(body) => onSettings({ body })}
      />
      <TextControl
        label={t('set.buttonLabel')}
        value={s.buttonLabel ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ buttonLabel: v || undefined })}
      />
    </>
  );
}

/** Page break panel. */
function PageBreakPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<{ title: string }>(field);
  return (
    <TextControl
      label={t('set.pageTitle')}
      help={t('set.pageTitle.help')}
      value={s.title ?? ''}
      disabled={readOnly}
      onChange={(v) => onSettings({ title: v || undefined })}
    />
  );
}

/** Builder definition: consent. */
export const consentUi: FieldUi = {
  type: 'core/consent',
  icon: CheckSquare,
  keywords: 'consent gdpr agree terms privacy checkbox',
  defaults: () => ({
    label: t('default.core/consent'),
    settings: { text: t('default.core/consent.text') },
    required: true,
  }),
  Settings: ConsentPanel,
};

/** Builder definition: file upload. */
export const fileUi: FieldUi = {
  type: 'core/file',
  icon: Paperclip,
  keywords: 'file upload attachment cv image document',
  defaults: () => ({
    label: t('default.core/file'),
    settings: { accept: ['.pdf', 'image/png', 'image/jpeg'], maxBytes: MAX_FILE_BYTES, maxFiles: 1 },
    pii: true,
  }),
  Settings: FilePanel,
};

/** Builder definition: hidden field. */
export const hiddenUi: FieldUi = {
  type: 'core/hidden',
  icon: EyeSlash,
  keywords: 'hidden utm source tracking parameter',
  defaults: () => ({ label: t('default.core/hidden'), settings: { source: 'query', param: 'source' } }),
  Settings: HiddenPanel,
};

/** Builder definition: statement. */
export const statementUi: FieldUi = {
  type: 'core/statement',
  icon: Quotes,
  keywords: 'statement text note intro heading',
  // the body starts empty: the hint is a placeholder in the builder, never text visitors read
  defaults: () => ({ label: t('default.core/statement'), settings: { body: '' } }),
  Settings: StatementPanel,
};

/** Builder definition: page break. */
export const pageBreakUi: FieldUi = {
  type: 'core/page_break',
  icon: Scissors,
  keywords: 'page break step section',
  defaults: () => ({ label: t('type.core/page_break'), settings: {} }),
  Settings: PageBreakPanel,
};
