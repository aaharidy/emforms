/**
 * Settings Page
 *
 * `/settings?section=`: site-wide defaults and checks (ADMIN). Edits stay local until "Save changes" in the sticky bar.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useEffect, useState } from 'react';

/**
 * Internal Dependencies
 */
import { ErrorState, LeaveGuard, Page, PageHeader, QueryView, Section } from '@/admin/components';
import { useAddonSync, useToast } from '@/admin/hooks';
import { getSettings, saveSettings } from '@/admin/lib/api';
import { type MessageKey, t } from '@/admin/lib/i18n';
import { useSearchParams, useUpdateQuery } from '@/admin/lib/router';
import type { AdminSettings, SettingsResponse } from '@/routes/admin/types';
import { EmailSection, FilesSection, GeneralSection, PrivacySection, SpamSection } from './sections';
import { AddonsWithTools, SystemSection } from './system-sections';

/** Section ids. */
const SECTIONS = ['general', 'email', 'spam', 'files', 'privacy', 'addons', 'system'] as const;

/** One section. */
type SectionId = (typeof SECTIONS)[number];

/** The loaded settings form. */
function SettingsForm({ data, section }: { data: SettingsResponse; section: SectionId }): ReactElement {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<AdminSettings>(data.settings);
  const [secret, setSecret] = useState<string | null | undefined>(undefined);
  const [saved, setSaved] = useState('');
  const toast = useToast();
  useEffect(() => setDraft(data.settings), [data.settings]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings) || secret !== undefined;
  const save = useMutation({
    mutationFn: () => saveSettings(draft, secret),
    onSuccess: async () => {
      setSecret(undefined);
      setSaved(t('settings.saved'));
      toast({ title: t('settings.saved'), tone: 'success' });
      await qc.invalidateQueries({ queryKey: ['emforms', 'settings'] });
      await qc.invalidateQueries({ queryKey: ['emforms', 'me'] });
    },
  });
  /** Patches one group of the draft. */
  const onChange = <K extends keyof AdminSettings>(group: K, patch: Partial<AdminSettings[K]>): void => {
    setSaved('');
    setDraft((prev) => ({ ...prev, [group]: { ...prev[group], ...patch } }));
  };
  const props = { value: draft, onChange, system: data.system };
  return (
    <Section
      className="emf-admin-subnav-body"
      title={t(`settings.sec.${section}` as MessageKey)}
      headingId="emf-settings-h"
    >
      <LeaveGuard
        dirty={dirty}
        onSave={async () => {
          try {
            await save.mutateAsync();
            return true;
          } catch {
            return false;
          }
        }}
      />
      {section === 'general' ? <GeneralSection {...props} /> : null}
      {section === 'email' ? <EmailSection {...props} /> : null}
      {section === 'spam' ? (
        <SpamSection {...props} secretHint={data.turnstileSecretHint} onSecret={setSecret} />
      ) : null}
      {section === 'files' ? <FilesSection {...props} /> : null}
      {section === 'privacy' ? <PrivacySection {...props} /> : null}
      {section === 'addons' ? <AddonsWithTools /> : null}
      {section === 'system' ? <SystemSection system={data.system} /> : null}
      <p className="emf-admin-ok-text" role="status">
        {saved}
      </p>
      {save.isError ? <ErrorState error={save.error} /> : null}
      {dirty ? (
        <section className="emf-admin-savebar" aria-label={t('settings.unsavedBar')}>
          <span>{t('settings.unsavedBar')}</span>
          <Button
            variant="secondary"
            onClick={() => {
              setDraft(data.settings);
              setSecret(undefined);
            }}
            disabled={save.isPending}
          >
            {t('settings.discard')}
          </Button>
          <Button
            variant="primary"
            loading={save.isPending}
            disabled={save.isPending}
            onClick={() => save.mutate()}
            data-testid="emforms-settings-save"
          >
            {t('common.save')}
          </Button>
        </section>
      ) : null}
    </Section>
  );
}

/** The `/settings` admin page. */
export function SettingsPage(): ReactElement {
  const params = useSearchParams();
  const update = useUpdateQuery('/settings');
  const raw = params.get('section');
  const section: SectionId = (SECTIONS as readonly string[]).includes(raw ?? '') ? (raw as SectionId) : 'general';
  const query = useQuery({ queryKey: ['emforms', 'settings'], queryFn: getSettings });
  useAddonSync(query.isSuccess);
  return (
    <Page testId="emforms-settings-page">
      <PageHeader title={t('settings.title')} description={t('settings.desc')} />
      <div className="emf-admin-subnav-layout">
        <nav aria-label={t('settings.nav')} className="emf-admin-subnav">
          <ul>
            {SECTIONS.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  className="emf-admin-subnav__item"
                  aria-current={s === section ? 'true' : undefined}
                  onClick={() => update({ section: s === 'general' ? null : s })}
                >
                  {t(`settings.sec.${s}` as MessageKey)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <QueryView query={query}>{(data) => <SettingsForm data={data} section={section} />}</QueryView>
      </div>
    </Page>
  );
}

export default SettingsPage;
