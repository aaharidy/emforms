/**
 * Form Settings Tab
 *
 * Sub-nav: notifications, autoresponder, spam protection, data retention, then add-on panels (`builderPanels` slot).
 */

/**
 * External Dependencies
 */
import { Banner } from '@cloudflare/kumo';
import { Bell, Database, PaperPlaneTilt, ShieldCheck } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { useSlotItems } from '@/admin/hooks';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import { Notifications } from './notifications';
import { AutoresponderSection, RetentionSection, SpamSection } from './other-sections';

/** Core sections. */
const CORE = [
  { id: 'notify', label: 'formset.notify', icon: Bell },
  { id: 'auto', label: 'formset.auto', icon: PaperPlaneTilt },
  { id: 'spam', label: 'formset.spam', icon: ShieldCheck },
  { id: 'retention', label: 'formset.retention', icon: Database },
] as const;

/** Renders the tab. */
export function FormSettingsTab(): ReactElement {
  const { state, dispatch, readOnly, issues = [], held = false } = useBuilder();
  // add-on settings problems from the last save, with paths from `settings.ext`
  const extIssues = issues
    .filter((i) => i.path.startsWith('settings.ext.'))
    .map((i) => ({ ...i, path: i.path.slice('settings.ext.'.length) }));
  const panels = useSlotItems('builderPanels');
  const [section, setSection] = useState<string>('notify');
  const panel = panels.find((p) => p.id === section);
  return (
    <div className="emf-admin-subnav-layout">
      <nav aria-label={t('formset.nav')} className="emf-admin-subnav">
        <ul>
          {CORE.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="emf-admin-subnav__item"
                aria-current={section === s.id ? 'true' : undefined}
                onClick={() => setSection(s.id)}
              >
                <s.icon size={16} aria-hidden="true" />
                {t(s.label)}
              </button>
            </li>
          ))}
          {panels.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="emf-admin-subnav__item"
                aria-current={section === p.id ? 'true' : undefined}
                onClick={() => setSection(p.id)}
              >
                {p.icon ? <p.icon size={16} aria-hidden="true" /> : null}
                {p.label ?? p.id}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="emf-admin-subnav-body">
        {extIssues.length ? (
          <Banner
            role="alert"
            data-testid="emforms-settings-issues"
            variant={held ? 'alert' : 'error'}
            title={t('formset.issues')}
            description={
              <ul className="emf-admin-issues">
                {extIssues.map((i) => (
                  <li key={`${i.path}:${i.code}`}>{i.message}</li>
                ))}
              </ul>
            }
          />
        ) : null}
        {section === 'notify' ? <Notifications /> : null}
        {section === 'auto' ? <AutoresponderSection /> : null}
        {section === 'spam' ? <SpamSection /> : null}
        {section === 'retention' ? <RetentionSection /> : null}
        {panel ? (
          <panel.component
            formId={state.formId}
            draft={state.draft}
            settings={state.settings}
            readOnly={readOnly}
            issues={extIssues}
            onChange={(patch) =>
              dispatch({ type: 'setFormSettings', patch: { ext: { ...(state.settings.ext ?? {}), ...patch } } })
            }
          />
        ) : null}
      </div>
    </div>
  );
}

export default FormSettingsTab;
