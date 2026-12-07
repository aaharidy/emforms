/**
 * Settings Sections
 *
 * General, Email, Spam protection, Files and retention, Privacy. Each edits the local draft; the page saves.
 */

/**
 * External Dependencies
 */
import { Banner, Button } from '@cloudflare/kumo';
import { CheckCircle } from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { NumberControl, SwitchControl, TextControl } from '@/admin/builder/controls';
import { FormPageCheck, SelectField, useFormPageCheck } from '@/admin/components';
import { sendTestEmail } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import type { AdminSettings, SettingsResponse } from '@/routes/admin/types';

/** Props every section gets. */
export interface SectionProps {
  /**
   * Draft settings.
   */
  value: AdminSettings;

  /**
   * Patches one group.
   */
  onChange: <K extends keyof AdminSettings>(group: K, patch: Partial<AdminSettings[K]>) => void;

  /**
   * Server facts.
   */
  system: SettingsResponse['system'];
}

/** General. */
export function GeneralSection({ value, onChange }: SectionProps): ReactElement {
  const check = useFormPageCheck();
  return (
    <div className="emf-admin-stack">
      <SelectField
        showLabel
        label={t('settings.entriesRole')}
        description={t('settings.entriesRole.help')}
        value={value.general.entriesRole}
        options={[
          { value: 'editor', label: t('settings.entriesRole.editor') },
          { value: 'admin', label: t('settings.entriesRole.admin') },
        ]}
        onChange={(entriesRole) => onChange('general', { entriesRole })}
        testId="emforms-settings-role"
      />
      <SelectField
        showLabel
        label={t('settings.defaultMode')}
        description={t('settings.defaultMode.help')}
        value={value.general.defaultMode}
        options={[
          { value: 'classic', label: t('common.mode.classic') },
          { value: 'conversational', label: t('common.mode.conversational') },
        ]}
        onChange={(defaultMode) => onChange('general', { defaultMode })}
        testId="emforms-settings-mode"
      />
      <h3 className="emf-admin-h3">{t('settings.siteChecks')}</h3>
      <FormPageCheck query={check} />
    </div>
  );
}

/** Email. */
export function EmailSection({ value, onChange, system }: SectionProps): ReactElement {
  const [to, setTo] = useState('');
  const test = useMutation({ mutationFn: () => sendTestEmail(to) });
  return (
    <div className="emf-admin-stack">
      {system.emailProvider ? (
        <p className="emf-admin-ok-text">
          <CheckCircle size={16} weight="fill" aria-hidden="true" />
          {t('settings.email.ok')}
        </p>
      ) : (
        <Banner variant="alert" title={t('settings.email.missing')} />
      )}
      <TextControl
        label={t('settings.replyTo')}
        help={t('settings.replyTo.help')}
        value={value.email.replyTo}
        onChange={(replyTo) => onChange('email', { replyTo })}
      />
      <div className="emf-admin-inline emf-admin-inline--end">
        <TextControl label={t('settings.testTo')} value={to} placeholder="you@example.test" onChange={setTo} />
        <Button
          variant="secondary"
          disabled={!system.emailProvider || !to || test.isPending}
          loading={test.isPending}
          onClick={() => test.mutate()}
        >
          {t('settings.testSend')}
        </Button>
      </div>
      <p role="status" className={test.isError ? 'emf-admin-error-text' : 'emf-admin-ok-text'}>
        {test.isSuccess ? t('settings.testSent', { to }) : test.isError ? test.error.message : ''}
      </p>
    </div>
  );
}

/** Spam protection (the Turnstile secret is write-only). */
export function SpamSection({
  value,
  onChange,
  secretHint,
  onSecret,
}: SectionProps & { secretHint: string | null; onSecret: (v: string | null | undefined) => void }): ReactElement {
  const [replacing, setReplacing] = useState(secretHint === null);
  const [secret, setSecret] = useState('');
  return (
    <div className="emf-admin-stack">
      <SwitchControl
        label={t('settings.honeypot')}
        help={t('settings.honeypot.help')}
        checked={value.spam.honeypot}
        onChange={(honeypot) => onChange('spam', { honeypot })}
      />
      <NumberControl
        label={t('settings.minFill')}
        help={t('settings.minFill.help')}
        value={value.spam.minFillMs / 1000}
        min={0}
        max={60}
        step={0.5}
        onChange={(v) => onChange('spam', { minFillMs: Math.round((v ?? 0) * 1000) })}
      />
      <TextControl
        mono
        label={t('settings.turnstileSite')}
        value={value.spam.turnstileSiteKey}
        onChange={(turnstileSiteKey) => onChange('spam', { turnstileSiteKey })}
      />
      {replacing ? (
        <TextControl
          mono
          label={t('settings.turnstileSecret')}
          help={t('settings.turnstileSecret.help')}
          value={secret}
          onChange={(v) => {
            setSecret(v);
            onSecret(v || undefined);
          }}
        />
      ) : (
        <div className="emf-admin-field">
          <span className="emf-admin-label">{t('settings.turnstileSecret')}</span>
          <div className="emf-admin-inline">
            <code className="emf-admin-secret">{t('settings.turnstileSecret.saved', { hint: secretHint ?? '' })}</code>
            <Button variant="secondary" size="base" onClick={() => setReplacing(true)}>
              {t('settings.turnstileSecret.replace')}
            </Button>
            <Button variant="ghost" size="base" onClick={() => onSecret(null)}>
              {t('settings.turnstileSecret.clear')}
            </Button>
          </div>
          <span className="emf-admin-help">{t('settings.turnstileSecret.help')}</span>
        </div>
      )}
      <NumberControl
        label={t('settings.spamRetention')}
        value={value.spam.spamRetentionDays}
        min={1}
        max={365}
        onChange={(v) => onChange('spam', { spamRetentionDays: v ?? 30 })}
      />
      <NumberControl
        label={t('settings.spamPerDay')}
        help={t('settings.spamPerDay.help')}
        value={value.spam.spamPerDay}
        min={1}
        max={10000}
        onChange={(v) => onChange('spam', { spamPerDay: v ?? 200 })}
      />
      <NumberControl
        label={t('settings.submitsPerHour')}
        help={t('settings.submitsPerHour.help')}
        value={value.spam.submitsPerHour}
        min={1}
        max={10000}
        onChange={(v) => onChange('spam', { submitsPerHour: v ?? 30 })}
      />
    </div>
  );
}

/** Files and retention. */
export function FilesSection({ value, onChange, system }: SectionProps): ReactElement {
  return (
    <div className="emf-admin-stack">
      {system.filesDriver ? (
        <p className="emf-admin-ok-text">
          <CheckCircle size={16} weight="fill" aria-hidden="true" />
          {t('settings.files.driver', { driver: system.filesDriver })}
        </p>
      ) : (
        <Banner variant="alert" title={t('settings.files.none')} />
      )}
      <NumberControl
        label={t('settings.maxFile')}
        value={value.files.maxFileMiB}
        min={1}
        max={8}
        onChange={(v) => onChange('files', { maxFileMiB: v ?? 8 })}
      />
      <NumberControl
        label={t('settings.uploadPerDay')}
        value={value.files.uploadMiBPerDay}
        min={1}
        max={100000}
        onChange={(v) => onChange('files', { uploadMiBPerDay: v ?? 256 })}
      />
      <SwitchControl
        label={t('settings.retention.forever')}
        checked={value.files.retentionDays === null}
        onChange={(on) => onChange('files', { retentionDays: on ? null : 365 })}
      />
      {value.files.retentionDays !== null ? (
        <NumberControl
          label={t('settings.retention.days')}
          value={value.files.retentionDays}
          min={1}
          max={3650}
          onChange={(v) => onChange('files', { retentionDays: v ?? 365 })}
        />
      ) : null}
    </div>
  );
}

/** Privacy. */
export function PrivacySection({ value, onChange }: SectionProps): ReactElement {
  return (
    <div className="emf-admin-stack">
      <p className="emf-admin-muted">{t('settings.privacy.help')}</p>
      <SwitchControl
        label={t('settings.storeCountry')}
        checked={value.privacy.storeCountry}
        onChange={(storeCountry) => onChange('privacy', { storeCountry })}
      />
      <SwitchControl
        label={t('settings.storeDevice')}
        checked={value.privacy.storeDevice}
        onChange={(storeDevice) => onChange('privacy', { storeDevice })}
      />
    </div>
  );
}
